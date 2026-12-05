using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartCare.API.Data;

namespace SmartCare.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class HealthController : ControllerBase
{
    private readonly ApiContext _context;

    public HealthController(ApiContext context) => _context = context;

    [HttpGet]
    [AllowAnonymous]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var canConnect = await _context.Database.CanConnectAsync(ct);
        return Ok(new { status = canConnect ? "Healthy" : "Unhealthy", database = canConnect });
    }
}
