using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartCare.Application.Administration;
using SmartCare.Domain.Constants;
namespace SmartCare.API.Controllers;
[ApiController, Authorize, Route("api/admin")]
public sealed class AdministrationController(IAdminService admin): ControllerBase {
 [HttpGet("users"), Authorize(Policy=AppPermissions.UsersRead)]
 public async Task<IActionResult> Users([FromQuery] string? q, CancellationToken ct) {
  return Ok(await admin.Users(q, ct));
 }
 [HttpGet("roles"), Authorize(Policy=AppPermissions.RolesRead)]
 public async Task<IActionResult> Roles(CancellationToken ct) {
  return Ok(await admin.Roles(ct));
 }
 [HttpGet("permissions"), Authorize(Policy=AppPermissions.PermissionsRead)]
 public async Task<IActionResult> Permissions(CancellationToken ct) {
  return Ok(await admin.Permissions(ct));
 }
 [HttpGet("roles/permissions"), Authorize(Policy=AppPermissions.RolesRead)]
 public async Task<IActionResult> RolePermissions([FromQuery, Required, StringLength(50)] string roleName, CancellationToken ct) {
  return Ok(await admin.RolePermissions(roleName, ct));
 }
 [HttpGet("users/{id:guid}/roles"), Authorize(Policy=AppPermissions.UsersRead)]
 public async Task<IActionResult> UserRoles(Guid id, CancellationToken ct) {
  return Ok(await admin.UserRoles(id, ct));
 }
 [HttpGet("users/{id:guid}/permissions"), Authorize(Policy=AppPermissions.UsersRead)]
 public async Task<IActionResult> UserPermissions(Guid id, CancellationToken ct) {
  return Ok(await admin.UserPermissions(id, ct));
 }
 [HttpGet("departments"), Authorize(Policy=AppPermissions.DepartmentsRead)]
 public async Task<IActionResult> Departments(CancellationToken ct) {
  return Ok(await admin.Departments(ct));
 }
 [HttpGet("staff"), Authorize(Policy=AppPermissions.StaffRead)]
 public async Task<IActionResult> Staff(CancellationToken ct) {
  return Ok(await admin.Staff(ct));
 }
 [HttpPost("users"), Authorize(Policy=AppPermissions.UsersCreate)]
 public async Task<IActionResult> CreateUser(CreateUser b, CancellationToken ct) {
  try { await admin.CreateUser(b, ct); return NoContent(); } catch(AdminOperationException e) { return Problem(statusCode:e.Status,title:e.Message); }
 }
 [HttpPut("users/{id:guid}"), Authorize(Policy=AppPermissions.UsersUpdate)]
 public async Task<IActionResult> UpdateUser(Guid id, UpdateUser b, CancellationToken ct) {
  try { await admin.UpdateUser(id, b, ct); return NoContent(); } catch(AdminOperationException e) { return Problem(statusCode:e.Status,title:e.Message); }
 }
 [HttpPatch("users/{id:guid}/status"), Authorize(Policy=AppPermissions.UsersStatusManage)]
 public async Task<IActionResult> SetUserStatus(Guid id, SetStatus b, CancellationToken ct) {
  try { await admin.SetUserStatus(id, b, ct); return NoContent(); } catch(AdminOperationException e) { return Problem(statusCode:e.Status,title:e.Message); }
 }
 [HttpPost("users/{id:guid}/password-reset"), Authorize(Policy=AppPermissions.UsersPasswordReset)]
 public async Task<IActionResult> ResetPassword(Guid id, ResetPassword b, CancellationToken ct) {
  try { await admin.ResetPassword(id, b, ct); return NoContent(); } catch(AdminOperationException e) { return Problem(statusCode:e.Status,title:e.Message); }
 }
 [HttpPost("roles"), Authorize(Policy=AppPermissions.RolesCreate)]
 public async Task<IActionResult> CreateRole(CreateRole b, CancellationToken ct) {
  try { await admin.CreateRole(b, ct); return NoContent(); } catch(AdminOperationException e) { return Problem(statusCode:e.Status,title:e.Message); }
 }
 [HttpPut("users/{id:guid}/roles"), Authorize(Policy=AppPermissions.UsersRolesManage)]
 public async Task<IActionResult> SetUserRole(Guid id, SetRole b, CancellationToken ct) {
  try { await admin.SetUserRole(id, b, ct); return NoContent(); } catch(AdminOperationException e) { return Problem(statusCode:e.Status,title:e.Message); }
 }
 [HttpPut("roles/permissions"), Authorize(Policy=AppPermissions.RolesPermissionsManage)]
 public async Task<IActionResult> SetRolePermission([FromQuery, Required, StringLength(50)] string roleName, SetPermission b, CancellationToken ct) {
  try { await admin.SetRolePermission(roleName, b, ct); return NoContent(); } catch(AdminOperationException e) { return Problem(statusCode:e.Status,title:e.Message); }
 }
 [HttpPost("departments"), Authorize(Policy=AppPermissions.DepartmentsManage)]
 public async Task<IActionResult> CreateDepartment(CreateDepartment b, CancellationToken ct) {
  try { await admin.CreateDepartment(b, ct); return NoContent(); } catch(AdminOperationException e) { return Problem(statusCode:e.Status,title:e.Message); }
 }
 [HttpPut("departments/{id:int}"), Authorize(Policy=AppPermissions.DepartmentsManage)]
 public async Task<IActionResult> UpdateDepartment(int id, UpdateDepartment b, CancellationToken ct) {
  try { await admin.UpdateDepartment(id, b, ct); return NoContent(); } catch(AdminOperationException e) { return Problem(statusCode:e.Status,title:e.Message); }
 }
 [HttpPost("staff"), Authorize(Policy=AppPermissions.StaffCreate)]
 public async Task<IActionResult> CreateStaff(SaveStaff b, CancellationToken ct) {
  try { await admin.CreateStaff(b, ct); return NoContent(); } catch(AdminOperationException e) { return Problem(statusCode:e.Status,title:e.Message); }
 }
 [HttpPut("staff/{id:guid}"), Authorize(Policy=AppPermissions.StaffUpdate)]
 public async Task<IActionResult> UpdateStaff(Guid id, SaveStaff b, CancellationToken ct) {
  try { await admin.UpdateStaff(id, b, ct); return NoContent(); } catch(AdminOperationException e) { return Problem(statusCode:e.Status,title:e.Message); }
 }
 [HttpPatch("staff/{id:guid}/status"), Authorize(Policy=AppPermissions.StaffStatusManage)]
 public async Task<IActionResult> SetStaffStatus(Guid id, SetStatus b, CancellationToken ct) {
  try { await admin.SetStaffStatus(id, b, ct); return NoContent(); } catch(AdminOperationException e) { return Problem(statusCode:e.Status,title:e.Message); }
 }
}
