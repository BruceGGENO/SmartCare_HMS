using SmartCare.Application.Interfaces.Infrastructure;
using SmartCare.Application.Interfaces.Security;
using SmartCare.Application.Interfaces.Services;
using SmartCare.Infrastructure.Data;

namespace SmartCare.Infrastructure.Services;

public sealed class UserDepartmentService : IUserDepartmentService
{
    private const string UnassignedSentinel = "__NONE__";
    private readonly ISqlExecutor _sql;

    public UserDepartmentService(ISqlExecutor sql) => _sql = sql;

    public async Task<string?> GetDepartmentAsync(Guid userId, CancellationToken cancellationToken = default)
    {
        var rows = await _sql.QueryAsync(
            "dbo.sp_GetUserDepartment",
            r => r.GetStringOrNull("DepartmentName"),
            new Dictionary<string, object?> { ["UserId"] = userId },
            cancellationToken);

        return rows.FirstOrDefault(d => !string.IsNullOrWhiteSpace(d))?.Trim();
    }

    public async Task<string?> ResolveScopedDepartmentAsync(ICurrentUser currentUser, CancellationToken cancellationToken = default)
    {
        if (currentUser.IsInRole("Super Admin") || currentUser.IsInRole("Hospital Admin"))
            return null;

        var isNurse = currentUser.IsInRole("Nurse");
        var isDoctor = currentUser.IsInRole("Doctor");
        if (!isNurse && !isDoctor)
            return null;

        if (!Guid.TryParse(currentUser.UserId, out var userId))
            return isNurse ? UnassignedSentinel : null;

        var department = await GetDepartmentAsync(userId, cancellationToken);
        if (!string.IsNullOrWhiteSpace(department))
            return department;

        return isNurse ? UnassignedSentinel : null;
    }
}
