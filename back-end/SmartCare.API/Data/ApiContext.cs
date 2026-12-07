using Microsoft.EntityFrameworkCore;
using SmartCare.API.Models;

namespace SmartCare.API.Data;

public class ApiContext : DbContext
{
    public ApiContext(DbContextOptions<ApiContext> options) : base(options) { }

    public DbSet<User> User => Set<User>();
    public DbSet<Role> Role => Set<Role>();
    public DbSet<Permission> Permission => Set<Permission>();
    public DbSet<RolePermission> RolePermission => Set<RolePermission>();
    public DbSet<UserRole> UserRole => Set<UserRole>();
    public DbSet<UserTotp> UserTotp => Set<UserTotp>();
    public DbSet<RefreshToken> RefreshToken => Set<RefreshToken>();
    public DbSet<OtpChallenge> OtpChallenge => Set<OtpChallenge>();
    public DbSet<Department> Department => Set<Department>();
    public DbSet<Staff> Staff => Set<Staff>();
    public DbSet<DoctorProfile> DoctorProfile => Set<DoctorProfile>();
    public DbSet<Patient> Patient => Set<Patient>();
    public DbSet<PatientActivation> PatientActivation => Set<PatientActivation>();
    public DbSet<PatientAllergy> PatientAllergy => Set<PatientAllergy>();
    public DbSet<IcdCode> IcdCode => Set<IcdCode>();
    public DbSet<PatientDiagnosis> PatientDiagnosis => Set<PatientDiagnosis>();
    public DbSet<ReleasedClinicalNote> ReleasedClinicalNote => Set<ReleasedClinicalNote>();
    public DbSet<Appointment> Appointment => Set<Appointment>();
    public DbSet<LabTest> LabTest => Set<LabTest>();
    public DbSet<LabOrder> LabOrder => Set<LabOrder>();
    public DbSet<Drug> Drug => Set<Drug>();
    public DbSet<Prescription> Prescription => Set<Prescription>();
    public DbSet<Ward> Ward => Set<Ward>();
    public DbSet<Bed> Bed => Set<Bed>();
    public DbSet<Admission> Admission => Set<Admission>();
    public DbSet<DischargeCase> DischargeCase => Set<DischargeCase>();
    public DbSet<DischargeStep> DischargeStep => Set<DischargeStep>();
    public DbSet<VisitAuthorization> VisitAuthorization => Set<VisitAuthorization>();
    public DbSet<VisitorPass> VisitorPass => Set<VisitorPass>();
    public DbSet<PrepaidPackage> PrepaidPackage => Set<PrepaidPackage>();
    public DbSet<PackageUsage> PackageUsage => Set<PackageUsage>();
    public DbSet<TreatmentPackage> TreatmentPackage => Set<TreatmentPackage>();
    public DbSet<Document> Document => Set<Document>();
    public DbSet<AuditLog> AuditLog => Set<AuditLog>();
    public DbSet<Outbox> Outbox => Set<Outbox>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<RolePermission>().HasKey(x => new { x.RoleName, x.PermissionCode });
        modelBuilder.Entity<UserRole>().HasKey(x => new { x.UserId, x.RoleName });

        modelBuilder.Entity<PrepaidPackage>().Property(x => x.TotalAmount).HasPrecision(18, 2);
        modelBuilder.Entity<PackageUsage>().Property(x => x.RecognizedAmount).HasPrecision(18, 2);
    }
}
