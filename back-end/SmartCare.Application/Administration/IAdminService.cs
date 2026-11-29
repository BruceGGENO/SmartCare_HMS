namespace SmartCare.Application.Administration;
public interface IAdminService {
 Task<IReadOnlyList<AdminUser>> Users(string? q, CancellationToken ct);
 Task<IReadOnlyList<AdminRole>> Roles(CancellationToken ct);
 Task<IReadOnlyList<AdminPermission>> Permissions(CancellationToken ct);
 Task<IReadOnlyList<string>> RolePermissions(string roleName, CancellationToken ct);
 Task<IReadOnlyList<string>> UserRoles(Guid id, CancellationToken ct);
 Task<IReadOnlyList<string>> UserPermissions(Guid id, CancellationToken ct);
 Task<IReadOnlyList<AdminDepartment>> Departments(CancellationToken ct);
 Task<IReadOnlyList<AdminStaff>> Staff(CancellationToken ct);
 Task CreateUser(CreateUser b, CancellationToken ct);
 Task UpdateUser(Guid id, UpdateUser b, CancellationToken ct);
 Task SetUserStatus(Guid id, SetStatus b, CancellationToken ct);
 Task ResetPassword(Guid id, ResetPassword b, CancellationToken ct);
 Task CreateRole(CreateRole b, CancellationToken ct);
 Task SetUserRole(Guid id, SetRole b, CancellationToken ct);
 Task SetRolePermission(string roleName, SetPermission b, CancellationToken ct);
 Task CreateDepartment(CreateDepartment b, CancellationToken ct);
 Task UpdateDepartment(int id, UpdateDepartment b, CancellationToken ct);
 Task CreateStaff(SaveStaff b, CancellationToken ct);
 Task UpdateStaff(Guid id, SaveStaff b, CancellationToken ct);
 Task SetStaffStatus(Guid id, SetStatus b, CancellationToken ct);
}
