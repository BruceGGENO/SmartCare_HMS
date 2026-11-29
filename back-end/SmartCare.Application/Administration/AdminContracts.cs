using System.ComponentModel.DataAnnotations;
namespace SmartCare.Application.Administration;
public record AdminUser(Guid UserId,string UserName,string DisplayName,bool IsActive,DateTimeOffset CreatedAtUtc);
public record AdminRole(string RoleName);
public record AdminPermission(string PermissionCode,string? Description);
public record AdminDepartment(int DepartmentId,string Name,bool IsActive);
public record AdminStaff(Guid StaffId,string StaffNumber,string FullName,int DepartmentId,string DepartmentName,string JobTitle,Guid? UserId,bool IsActive,DateTimeOffset CreatedAtUtc);
public record CreateUser([Required,StringLength(100)] string UserName,[Required,StringLength(200)] string DisplayName,[Required,StringLength(128,MinimumLength=12)] string Password);
public record UpdateUser([Required,StringLength(200)] string DisplayName);
public record SetStatus([Required] bool? IsActive);
public record ResetPassword([Required,StringLength(128,MinimumLength=12)] string Password);
public record CreateRole([Required,StringLength(50)] string RoleName);
public record SetRole([Required,StringLength(50)] string RoleName,[Required] bool? Grant);
public record SetPermission([Required,StringLength(100)] string PermissionCode,[Required] bool? Grant);
public record CreateDepartment([Required,StringLength(100)] string Name);
public record UpdateDepartment([Required,StringLength(100)] string Name,[Required] bool? IsActive);
public record SaveStaff([Required,StringLength(50)] string StaffNumber,[Required,StringLength(200)] string FullName,[Range(1,int.MaxValue)] int DepartmentId,[Required,StringLength(100)] string JobTitle,Guid? UserId);
public sealed class AdminOperationException(int status,string message): Exception(message) { public int Status {get;}=status; }
