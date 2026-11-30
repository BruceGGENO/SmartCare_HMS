using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Data.SqlClient;
using SmartCare.Application.Interfaces.Infrastructure;
using SmartCare.Application.Interfaces.Security;
using System.Globalization;

namespace SmartCare.API.Controllers;

[ApiController, Route("api/public-services"), EnableRateLimiting("public-services")]
[Authorize(Policy = "portal.appointments.read")]
public sealed class PublicAvailabilityController(ISqlExecutor sql, ICurrentUser current) : ControllerBase
{
    [HttpGet("available-slots")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> AvailableSlots([FromQuery] Guid doctorId, [FromQuery] string date, CancellationToken ct)
    {
        if (!Guid.TryParse(current.UserId, out var userId)) return Unauthorized();
        var today = DateTime.UtcNow.AddHours(2).Date;
        if (doctorId == Guid.Empty || !DateTime.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var day) || day < today || day > today.AddDays(60))
            return BadRequest(new { message = "Select a doctor and a date within the next 60 days (Kigali time)." });
        try
        {
            var slots = await sql.QueryAsync("dbo.sp_PublicAvailableSlots", r => new { time = r.GetString(0), available = r.GetBoolean(1) }, new Dictionary<string, object?> { ["UserId"] = userId, ["DoctorId"] = doctorId, ["LocalDate"] = day }, ct);
            return Ok(slots);
        }
        catch (SqlException e) when (e.Number == 51300)
        {
            return Conflict(new { message = "The doctor or patient account is not eligible for booking." });
        }
    }
}
