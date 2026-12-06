using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartCare.API.Data;
using SmartCare.API.Helpers;

namespace SmartCare.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class AuditController : ControllerBase
{
    private readonly ApiContext _context;

    public AuditController(ApiContext context) => _context = context;

    [HttpGet]
    [Authorize(Policy = AppPermissions.AuditRead)]
    public async Task<IActionResult> List([FromQuery] int take = 100, CancellationToken ct = default)
    {
        var limit = Math.Clamp(take, 1, 500);
        var logs = await _context.AuditLog.AsNoTracking()
            .OrderByDescending(a => a.OccurredAtUtc)
            .Take(limit)
            .ToListAsync(ct);
        return Ok(logs);
    }
}
