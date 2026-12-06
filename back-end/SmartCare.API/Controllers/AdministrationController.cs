using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartCare.API.Data;
using SmartCare.API.Helpers;
using SmartCare.API.Models;

namespace SmartCare.API.Controllers;

[ApiController]
[Authorize]
[Route("api/admin")]
public class AdministrationController : ControllerBase
{
    private readonly ApiContext _context;

    public AdministrationController(ApiContext context) => _context = context;

    public record CreateUserRequest([Required] string UserName, [Required] string DisplayName, [Required] string Password, string? RoleName);
    public record UpdateUserRequest([Required] string DisplayName);
    public record SetStatusRequest(bool IsActive);
    public record ResetPasswordRequest([Required] string NewPassword);
    public record CreateRoleRequest([Required] string RoleName);
    public record SetRoleRequest([Required] string RoleName);
    public record SetPermissionRequest([Required] string PermissionCode, bool Granted);
    public record CreateDepartmentRequest([Required] string Name);
    public record UpdateDepartmentRequest([Required] string Name, bool IsActive);
    public record SaveStaffRequest([Required] string StaffNumber, [Required] string FullName, int DepartmentId, [Required] string JobTitle, Guid? UserId);

    [HttpGet("users"), Authorize(Policy = AppPermissions.UsersRead)]
    public async Task<IActionResult> Users([FromQuery] string? q, CancellationToken ct)
    {
        var query = _context.User.AsQueryable();
        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim();
            query = query.Where(u => u.UserName.Contains(term) || u.DisplayName.Contains(term));
        }
        var list = await query.OrderBy(u => u.UserName).Take(200)
            .Select(u => new { u.UserId, u.UserName, u.DisplayName, u.IsActive, u.CreatedAtUtc })
            .ToListAsync(ct);
        return Ok(list);
    }

    [HttpGet("roles"), Authorize(Policy = AppPermissions.RolesRead)]
    public async Task<IActionResult> Roles(CancellationToken ct) =>
        Ok(await _context.Role.OrderBy(r => r.RoleName).Select(r => r.RoleName).ToListAsync(ct));

    [HttpGet("permissions"), Authorize(Policy = AppPermissions.PermissionsRead)]
    public async Task<IActionResult> Permissions(CancellationToken ct) =>
        Ok(await _context.Permission.OrderBy(p => p.PermissionCode).Select(p => new { p.PermissionCode, p.Description }).ToListAsync(ct));

    [HttpGet("roles/permissions"), Authorize(Policy = AppPermissions.RolesRead)]
    public async Task<IActionResult> RolePermissions([FromQuery, Required] string roleName, CancellationToken ct) =>
        Ok(await _context.RolePermission.Where(rp => rp.RoleName == roleName).OrderBy(rp => rp.PermissionCode).Select(rp => rp.PermissionCode).ToListAsync(ct));

    [HttpGet("users/{id:guid}/roles"), Authorize(Policy = AppPermissions.UsersRead)]
    public async Task<IActionResult> UserRoles(Guid id, CancellationToken ct) =>
        Ok(await _context.UserRole.Where(ur => ur.UserId == id).OrderBy(ur => ur.RoleName).Select(ur => ur.RoleName).ToListAsync(ct));

    [HttpGet("users/{id:guid}/permissions"), Authorize(Policy = AppPermissions.UsersRead)]
    public async Task<IActionResult> UserPermissions(Guid id, CancellationToken ct)
    {
        var list = await (
            from ur in _context.UserRole
            join rp in _context.RolePermission on ur.RoleName equals rp.RoleName
            where ur.UserId == id
            select rp.PermissionCode
        ).Distinct().OrderBy(p => p).ToListAsync(ct);
        return Ok(list);
    }

    [HttpGet("departments"), Authorize(Policy = AppPermissions.DepartmentsRead)]
    public async Task<IActionResult> Departments(CancellationToken ct) =>
        Ok(await _context.Department.OrderBy(d => d.Name).Select(d => new { d.DepartmentId, d.Name, d.IsActive }).ToListAsync(ct));

    [HttpGet("staff"), Authorize(Policy = AppPermissions.StaffRead)]
    public async Task<IActionResult> Staff(CancellationToken ct)
    {
        var list = await (
            from s in _context.Staff
            join d in _context.Department on s.DepartmentId equals d.DepartmentId
            orderby s.FullName
            select new
            {
                s.StaffId,
                s.StaffNumber,
                s.FullName,
                s.DepartmentId,
                DepartmentName = d.Name,
                s.JobTitle,
                s.UserId,
                s.IsActive,
                s.CreatedAtUtc
            }).ToListAsync(ct);
        return Ok(list);
    }

    [HttpPost("users"), Authorize(Policy = AppPermissions.UsersCreate)]
    public async Task<IActionResult> CreateUser(CreateUserRequest b, CancellationToken ct)
    {
        var userName = b.UserName.Trim();
        if (await _context.User.AnyAsync(u => u.UserName == userName, ct))
            return Problem(statusCode: 409, title: "Username already exists.");

        var (hash, salt) = SecurityHelper.HashPassword(b.Password);
        var user = new User
        {
            UserId = Guid.NewGuid(),
            UserName = userName,
            DisplayName = b.DisplayName.Trim(),
            PasswordHash = hash,
            PasswordSalt = salt,
            IsActive = true,
            SessionVersion = 1,
            CreatedAtUtc = DateTimeOffset.UtcNow
        };
        _context.User.Add(user);

        if (!string.IsNullOrWhiteSpace(b.RoleName))
            _context.UserRole.Add(new UserRole { UserId = user.UserId, RoleName = b.RoleName.Trim() });

        await _context.SaveChangesAsync(ct);
        await ControllerHelper.LogAuditAsync(_context, "Admin.CreateUser", "User", user.UserId.ToString(), User, "Success", ct);
        return NoContent();
    }

    [HttpPut("users/{id:guid}"), Authorize(Policy = AppPermissions.UsersUpdate)]
    public async Task<IActionResult> UpdateUser(Guid id, UpdateUserRequest b, CancellationToken ct)
    {
        var user = await _context.User.FindAsync([id], ct);
        if (user == null) return Problem(statusCode: 404, title: "User not found.");
        user.DisplayName = b.DisplayName.Trim();
        await _context.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpPatch("users/{id:guid}/status"), Authorize(Policy = AppPermissions.UsersStatusManage)]
    public async Task<IActionResult> SetUserStatus(Guid id, SetStatusRequest b, CancellationToken ct)
    {
        var user = await _context.User.FindAsync([id], ct);
        if (user == null) return Problem(statusCode: 404, title: "User not found.");
        user.IsActive = b.IsActive;
        user.SessionVersion++;
        await _context.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpPost("users/{id:guid}/password-reset"), Authorize(Policy = AppPermissions.UsersPasswordReset)]
    public async Task<IActionResult> ResetPassword(Guid id, ResetPasswordRequest b, CancellationToken ct)
    {
        var user = await _context.User.FindAsync([id], ct);
        if (user == null) return Problem(statusCode: 404, title: "User not found.");
        var (hash, salt) = SecurityHelper.HashPassword(b.NewPassword);
        user.PasswordHash = hash;
        user.PasswordSalt = salt;
        user.FailedLoginCount = 0;
        user.LockoutEndUtc = null;
        user.SessionVersion++;
        await _context.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpPost("roles"), Authorize(Policy = AppPermissions.RolesCreate)]
    public async Task<IActionResult> CreateRole(CreateRoleRequest b, CancellationToken ct)
    {
        var name = b.RoleName.Trim();
        if (await _context.Role.AnyAsync(r => r.RoleName == name, ct))
            return Problem(statusCode: 409, title: "Role already exists.");
        _context.Role.Add(new Role { RoleName = name });
        await _context.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpPut("users/{id:guid}/roles"), Authorize(Policy = AppPermissions.UsersRolesManage)]
    public async Task<IActionResult> SetUserRole(Guid id, SetRoleRequest b, CancellationToken ct)
    {
        var existing = await _context.UserRole.Where(ur => ur.UserId == id).ToListAsync(ct);
        _context.UserRole.RemoveRange(existing);
        _context.UserRole.Add(new UserRole { UserId = id, RoleName = b.RoleName.Trim() });
        await _context.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpPut("roles/permissions"), Authorize(Policy = AppPermissions.RolesPermissionsManage)]
    public async Task<IActionResult> SetRolePermission([FromQuery, Required] string roleName, SetPermissionRequest b, CancellationToken ct)
    {
        var existing = await _context.RolePermission.FindAsync([roleName, b.PermissionCode], ct);
        if (b.Granted && existing == null)
            _context.RolePermission.Add(new RolePermission { RoleName = roleName, PermissionCode = b.PermissionCode });
        else if (!b.Granted && existing != null)
            _context.RolePermission.Remove(existing);

        await _context.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpPost("departments"), Authorize(Policy = AppPermissions.DepartmentsManage)]
    public async Task<IActionResult> CreateDepartment(CreateDepartmentRequest b, CancellationToken ct)
    {
        var name = b.Name.Trim();
        if (await _context.Department.AnyAsync(d => d.Name == name, ct))
            return Problem(statusCode: 409, title: "Department already exists.");
        _context.Department.Add(new Department { Name = name, IsActive = true });
        await _context.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpPut("departments/{id:int}"), Authorize(Policy = AppPermissions.DepartmentsManage)]
    public async Task<IActionResult> UpdateDepartment(int id, UpdateDepartmentRequest b, CancellationToken ct)
    {
        var dept = await _context.Department.FindAsync([id], ct);
        if (dept == null) return Problem(statusCode: 404, title: "Department not found.");
        dept.Name = b.Name.Trim();
        dept.IsActive = b.IsActive;
        await _context.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpPost("staff"), Authorize(Policy = AppPermissions.StaffCreate)]
    public async Task<IActionResult> CreateStaff(SaveStaffRequest b, CancellationToken ct)
    {
        var num = b.StaffNumber.Trim();
        if (await _context.Staff.AnyAsync(s => s.StaffNumber == num, ct))
            return Problem(statusCode: 409, title: "Staff number already exists.");

        _context.Staff.Add(new Staff
        {
            StaffId = Guid.NewGuid(),
            StaffNumber = num,
            FullName = b.FullName.Trim(),
            DepartmentId = b.DepartmentId,
            JobTitle = b.JobTitle.Trim(),
            UserId = b.UserId,
            IsActive = true,
            CreatedAtUtc = DateTimeOffset.UtcNow
        });
        await _context.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpPut("staff/{id:guid}"), Authorize(Policy = AppPermissions.StaffUpdate)]
    public async Task<IActionResult> UpdateStaff(Guid id, SaveStaffRequest b, CancellationToken ct)
    {
        var staff = await _context.Staff.FindAsync([id], ct);
        if (staff == null) return Problem(statusCode: 404, title: "Staff record not found.");
        staff.StaffNumber = b.StaffNumber.Trim();
        staff.FullName = b.FullName.Trim();
        staff.DepartmentId = b.DepartmentId;
        staff.JobTitle = b.JobTitle.Trim();
        staff.UserId = b.UserId;
        await _context.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpPatch("staff/{id:guid}/status"), Authorize(Policy = AppPermissions.StaffStatusManage)]
    public async Task<IActionResult> SetStaffStatus(Guid id, SetStatusRequest b, CancellationToken ct)
    {
        var staff = await _context.Staff.FindAsync([id], ct);
        if (staff == null) return Problem(statusCode: 404, title: "Staff record not found.");
        staff.IsActive = b.IsActive;
        await _context.SaveChangesAsync(ct);
        return NoContent();
    }
}
