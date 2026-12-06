using Microsoft.EntityFrameworkCore;
using SmartCare.API.Data;
using SmartCare.API.Models;
using System.Security.Cryptography;

namespace SmartCare.API.Helpers;

public static class DemoAccounts
{
    public static async Task SeedAsync(ApiContext db)
    {
        var expected = Environment.GetEnvironmentVariable("SMARTCARE_DEMO_DATABASE");
        var actual = db.Database.GetDbConnection().Database;
        if (string.IsNullOrWhiteSpace(expected) || !expected.Equals(actual, StringComparison.OrdinalIgnoreCase)
            || !(actual.EndsWith("_Test", StringComparison.OrdinalIgnoreCase) || actual.EndsWith("_Dev", StringComparison.OrdinalIgnoreCase)))
            throw new InvalidOperationException("Explicitly confirm a matching _Test or _Dev database via SMARTCARE_DEMO_DATABASE.");
        await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        var entries = new (string Name, string Role, string Department, string Permissions)[]
        {
            ("demo_admin", "Hospital Admin", "Administration & Reception", "users.read users.create users.update users.status.manage users.password.reset users.roles.manage roles.read permissions.read departments.read departments.manage staff.read staff.create staff.update staff.status.manage patients.read appointments.read appointments.book appointments.patients.read appointments.doctors.read beds.read waiting.read lab.read pharmacy.read discharge.read forecast.read audit.read documents.read revenue.read"),
            ("demo_receptionist", "Receptionist", "Administration & Reception", "patients.read patients.register appointments.read appointments.book appointments.cancel appointments.reschedule appointments.checkin appointments.patients.read appointments.doctors.read waiting.read waiting.manage"),
            ("demo_doctor", "Doctor", "General Medicine", "patients.read patients.clinical.read patients.clinical.write patients.icd.read appointments.read waiting.read waiting.manage lab.read lab.order pharmacy.read pharmacy.prescribe beds.read beds.assign discharge.read discharge.write"),
            ("demo_nurse", "Nurse", "General Medicine", "patients.read patients.clinical.read appointments.read waiting.read waiting.manage beds.read beds.assign discharge.read discharge.write"),
            ("demo_lab", "Lab Technician", "Laboratory & Diagnostics", "lab.read lab.result patients.read"),
            ("demo_pharmacist", "Pharmacist", "Pharmacy", "pharmacy.read pharmacy.dispense patients.read"),
            ("demo_billing", "Billing Staff", "Administration & Reception", "revenue.read"),
            ("demo_patient", "Patient", "", "portal.appointments.read portal.history.read portal.packages.read"),
            ("demo_patient2", "Patient", "", "portal.appointments.read portal.history.read portal.packages.read"),
            ("demo_receptionist2", "Receptionist", "Administration & Reception", "patients.read patients.register appointments.read appointments.book appointments.cancel appointments.reschedule appointments.checkin appointments.patients.read appointments.doctors.read waiting.read waiting.manage")
        };
        var credentials = new List<(string Name, string Password, string Role)>();
        var existing = await db.User.Select(u => u.UserName).ToListAsync();
        foreach (var e in entries)
        {
            if (existing.Contains(e.Name, StringComparer.OrdinalIgnoreCase))
            {
                Console.WriteLine($"Skipped existing account: {e.Name}");
                continue;
            }
            if (!await db.Role.AnyAsync(r => r.RoleName == e.Role))
            {
                db.Role.Add(new Role { RoleName = e.Role });
                await db.SaveChangesAsync();
            }
            // Preserve configured role permissions; initialize only empty roles.
            if (!await db.RolePermission.AnyAsync(r => r.RoleName == e.Role))
            {
                foreach (var code in e.Permissions.Split(' ', StringSplitOptions.RemoveEmptyEntries))
                {
                    if (!AppPermissions.All.Contains(code)) throw new InvalidOperationException($"Unknown permission: {code}");
                    if (!await db.Permission.AnyAsync(p => p.PermissionCode == code))
                    {
                        db.Permission.Add(new Permission { PermissionCode = code, Description = code });
                        await db.SaveChangesAsync();
                    }
                    db.RolePermission.Add(new RolePermission { RoleName = e.Role, PermissionCode = code });
                }
                await db.SaveChangesAsync();
            }
            var password = "Demo!" + Convert.ToHexString(RandomNumberGenerator.GetBytes(12)) + "a7";
            var (hash, salt) = SecurityHelper.HashPassword(password);
            var id = Guid.NewGuid();
            var display = "Demo " + e.Role + (e.Name.EndsWith("2") ? " 2" : "");
            db.User.Add(new User { UserId = id, UserName = e.Name, DisplayName = display, PasswordHash = hash, PasswordSalt = salt });
            await db.SaveChangesAsync();
            db.UserRole.Add(new UserRole { UserId = id, RoleName = e.Role });
            if (e.Role == "Patient")
                db.Patient.Add(new Patient { UserId = id, Mrn = "QA-" + id.ToString("N")[..12], FullName = display, DateOfBirth = new DateOnly(1990, 1, 1), Sex = "Other" });
            else
            {
                var dept = await db.Department.SingleOrDefaultAsync(d => d.Name == e.Department);
                if (dept == null)
                {
                    dept = new Department { Name = e.Department };
                    db.Department.Add(dept);
                    await db.SaveChangesAsync();
                }
                if (!dept.IsActive) throw new InvalidOperationException($"Inactive department: {e.Department}");
                db.Staff.Add(new Staff { StaffId = Guid.NewGuid(), StaffNumber = "QA-" + id.ToString("N"), FullName = display, DepartmentId = dept.DepartmentId, JobTitle = e.Role, UserId = id });
                if (e.Role == "Doctor") db.DoctorProfile.Add(new DoctorProfile { UserId = id, Specialty = "General Medicine", StartHour = 8, EndHour = 17 });
            }
            await db.SaveChangesAsync();
            credentials.Add((e.Name, password, e.Role));
        }
        await tx.CommitAsync();
        foreach (var item in credentials)
            Console.WriteLine($"{item.Name} | {item.Role} | {item.Password}");
        Console.WriteLine($"Created {credentials.Count} demo accounts in {actual}.");
    }
}
