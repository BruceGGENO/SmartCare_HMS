using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using SmartCare.API.Data;
using SmartCare.API.Models;

namespace SmartCare.API.Helpers;

public static class ControllerHelper
{
    public static Guid? GetUserId(ClaimsPrincipal user) =>
        Guid.TryParse(user.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

    public static bool HasPermission(ClaimsPrincipal user, string permission) =>
        user.FindAll(AppPermissions.ClaimType)
            .Any(c => string.Equals(c.Value, permission, StringComparison.OrdinalIgnoreCase));

    public static async Task LogAuditAsync(
        ApiContext db,
        string action,
        string entityType,
        string? entityId,
        ClaimsPrincipal user,
        string outcome = "Success",
        CancellationToken ct = default)
    {
        db.AuditLog.Add(new AuditLog
        {
            Action = action,
            EntityType = entityType,
            EntityId = entityId,
            ActorUserId = user.FindFirstValue(ClaimTypes.NameIdentifier),
            Outcome = outcome,
            OccurredAtUtc = DateTimeOffset.UtcNow
        });
        await db.SaveChangesAsync(ct);
    }

    public static async Task<string?> ResolveScopedDepartmentAsync(
        ApiContext db,
        ClaimsPrincipal user,
        CancellationToken ct = default)
    {
        if (user.IsInRole("Super Admin") || user.IsInRole("Hospital Admin"))
            return null;

        var isNurse = user.IsInRole("Nurse");
        var isDoctor = user.IsInRole("Doctor");
        if (!isNurse && !isDoctor)
            return null;

        var userId = GetUserId(user);
        if (userId is null)
            return isNurse ? "__NONE__" : null;

        var department = await (
            from s in db.Staff
            join d in db.Department on s.DepartmentId equals d.DepartmentId
            where s.UserId == userId.Value && s.IsActive && d.IsActive
            select d.Name
        ).FirstOrDefaultAsync(ct);

        if (!string.IsNullOrWhiteSpace(department))
            return department.Trim();

        return isNurse ? "__NONE__" : null;
    }

    public static IReadOnlyList<T> ApplyPagination<T>(
        IReadOnlyList<T> items,
        HttpResponse response,
        int? page,
        int? pageSize)
    {
        if (page is null && pageSize is null)
            return items;

        var p = Math.Max(1, page ?? 1);
        var size = Math.Clamp(pageSize ?? 25, 1, 200);
        response.Headers["X-Total-Count"] = items.Count.ToString();
        return items.Skip((p - 1) * size).Take(size).ToList();
    }
}
