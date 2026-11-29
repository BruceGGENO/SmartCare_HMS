using Microsoft.Data.SqlClient;
using SmartCare.Application.Administration;
using SmartCare.Application.Interfaces.Infrastructure;
using SmartCare.Application.Interfaces.Security;
namespace SmartCare.Infrastructure.Administration;
public sealed class AdminService(ISqlExecutor sql, IPasswordHasher passwords, ICurrentUser current): IAdminService {
 private static Dictionary<string,object?> P(params (string Key,object? Value)[] values) => values.ToDictionary(x=>x.Key,x=>x.Value);
 private async Task Write(string proc,Dictionary<string,object?> p,CancellationToken ct) {
  if (!Guid.TryParse(current.UserId,out var actor)) throw new AdminOperationException(401,"Invalid account.");
  p.Add("ActorUserId",actor);
  try { await sql.ExecuteNonQueryAsync("dbo."+proc,p,ct); }
  catch(SqlException e) when(e.Number is 51101 or 51102 or 51103 or 51104 or 51105 or 51106 or 2601 or 2627 or 547) {
   throw new AdminOperationException(e.Number switch {51102=>403,51104=>400,51105=>404,51101=>503,_=>409}, e.Number switch {51102=>"Operation forbidden.",51104=>"Invalid input.",51105=>"Record not found.",51101=>"Administration busy; retry later.",_=>"Operation conflicts with existing records or security rules."});
  }
 }
 public Task<IReadOnlyList<AdminUser>> Users(string? q, CancellationToken ct) => sql.QueryAsync("dbo.sp_AdminListUsers",r=>new AdminUser(r.GetGuid(0),r.GetString(1),r.GetString(2),r.GetBoolean(3),r.GetFieldValue<DateTimeOffset>(4)),P(("Query",q)),ct);
 public Task<IReadOnlyList<AdminRole>> Roles(CancellationToken ct) => sql.QueryAsync("dbo.sp_AdminListRoles",r=>new AdminRole(r.GetString(0)),null,ct);
 public Task<IReadOnlyList<AdminPermission>> Permissions(CancellationToken ct) => sql.QueryAsync("dbo.sp_AdminListPermissions",r=>new AdminPermission(r.GetString(0),r.IsDBNull(1)?null:r.GetString(1)),null,ct);
 public Task<IReadOnlyList<string>> RolePermissions(string roleName, CancellationToken ct) => sql.QueryAsync("dbo.sp_AdminListRolePermissions",r=>r.GetString(0),P(("RoleName",roleName)),ct);
 public Task<IReadOnlyList<string>> UserRoles(Guid id, CancellationToken ct) => sql.QueryAsync("dbo.sp_GetUserRoles",r=>r.GetString(0),P(("UserId",id)),ct);
 public Task<IReadOnlyList<string>> UserPermissions(Guid id, CancellationToken ct) => sql.QueryAsync("dbo.sp_GetUserPermissions",r=>r.GetString(0),P(("UserId",id)),ct);
 public Task<IReadOnlyList<AdminDepartment>> Departments(CancellationToken ct) => sql.QueryAsync("dbo.sp_AdminListDepartments",r=>new AdminDepartment(r.GetInt32(0),r.GetString(1),r.GetBoolean(2)),null,ct);
 public Task<IReadOnlyList<AdminStaff>> Staff(CancellationToken ct) => sql.QueryAsync("dbo.sp_AdminListStaff",r=>new AdminStaff(r.GetGuid(0),r.GetString(1),r.GetString(2),r.GetInt32(3),r.GetString(4),r.GetString(5),r.IsDBNull(6)?null:r.GetGuid(6),r.GetBoolean(7),r.GetFieldValue<DateTimeOffset>(8)),null,ct);
 public async Task CreateUser(CreateUser b, CancellationToken ct) { var (hash,salt)=passwords.Hash(b.Password); await Write("sp_AdminCreateUser",P(("UserId",Guid.NewGuid()),("UserName",b.UserName.Trim()),("DisplayName",b.DisplayName.Trim()),("PasswordHash",hash), ("PasswordSalt",salt)),ct); }
 public async Task UpdateUser(Guid id, UpdateUser b, CancellationToken ct) { await Write("sp_AdminUpdateUser",P(("UserId",id),("DisplayName",b.DisplayName.Trim())),ct); }
 public async Task SetUserStatus(Guid id, SetStatus b, CancellationToken ct) { await Write("sp_AdminSetUserStatus",P(("UserId",id),("IsActive",b.IsActive!.Value)),ct); }
 public async Task ResetPassword(Guid id, ResetPassword b, CancellationToken ct) { var (hash,salt)=passwords.Hash(b.Password); await Write("sp_AdminResetPassword",P(("UserId",id),("PasswordHash",hash),("PasswordSalt",salt)),ct); }
 public async Task CreateRole(CreateRole b, CancellationToken ct) { await Write("sp_AdminCreateRole",P(("RoleName",b.RoleName.Trim())),ct); }
 public async Task SetUserRole(Guid id, SetRole b, CancellationToken ct) { await Write("sp_AdminSetUserRole",P(("UserId",id),("RoleName",b.RoleName.Trim()),("Grant",b.Grant!.Value)),ct); }
 public async Task SetRolePermission(string roleName, SetPermission b, CancellationToken ct) { await Write("sp_AdminSetRolePermission",P(("RoleName",roleName),("PermissionCode",b.PermissionCode.Trim()),("Grant",b.Grant!.Value)),ct); }
 public async Task CreateDepartment(CreateDepartment b, CancellationToken ct) { await Write("sp_AdminCreateDepartment",P(("Name",b.Name.Trim())),ct); }
 public async Task UpdateDepartment(int id, UpdateDepartment b, CancellationToken ct) { await Write("sp_AdminUpdateDepartment",P(("DepartmentId",id),("Name",b.Name.Trim()),("IsActive",b.IsActive!.Value)),ct); }
 public async Task CreateStaff(SaveStaff b, CancellationToken ct) { await Write("sp_AdminCreateStaff",P(("StaffId",Guid.NewGuid()),("StaffNumber",b.StaffNumber.Trim()),("FullName",b.FullName.Trim()),("DepartmentId",b.DepartmentId),("JobTitle",b.JobTitle.Trim()),("UserId",b.UserId)),ct); }
 public async Task UpdateStaff(Guid id, SaveStaff b, CancellationToken ct) { await Write("sp_AdminUpdateStaff",P(("StaffId",id),("StaffNumber",b.StaffNumber.Trim()),("FullName",b.FullName.Trim()),("DepartmentId",b.DepartmentId),("JobTitle",b.JobTitle.Trim()),("UserId",b.UserId)),ct); }
 public async Task SetStaffStatus(Guid id, SetStatus b, CancellationToken ct) { await Write("sp_AdminSetStaffStatus",P(("StaffId",id),("IsActive",b.IsActive!.Value)),ct); }
}
