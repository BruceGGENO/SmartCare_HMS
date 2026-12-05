using SmartCare.Application.Interfaces.Security;

namespace SmartCare.Application.Interfaces.Services;

public interface IUserDepartmentService
{
    Task<string?> GetDepartmentAsync(Guid userId, CancellationToken cancellationToken = default);

    Task<string?> ResolveScopedDepartmentAsync(ICurrentUser currentUser, CancellationToken cancellationToken = default);
}
