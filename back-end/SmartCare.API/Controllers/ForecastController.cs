using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartCare.API.Data;
using SmartCare.API.Helpers;
using SmartCare.API.Models.Responses;

namespace SmartCare.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class ForecastController : ControllerBase
{
    private readonly ApiContext _context;

    public ForecastController(ApiContext context) => _context = context;

    [HttpGet("occupancy")]
    [Authorize(Policy = AppPermissions.ForecastRead)]
    public async Task<IActionResult> Occupancy([FromQuery] int days = 7, CancellationToken ct = default)
    {
        days = Math.Clamp(days, 1, 30);

        var totalBeds = await _context.Bed.CountAsync(ct);
        var currentOccupied = await _context.Bed.CountAsync(b => b.Status == "Occupied", ct);
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var endDate = today.AddDays(days);

        var upcomingBookings = await _context.Appointment
            .Where(a => a.Status != "Cancelled" && a.ScheduledAtUtc >= DateTime.UtcNow.Date && a.ScheduledAtUtc < endDate.ToDateTime(TimeOnly.MinValue))
            .GroupBy(a => a.ScheduledAtUtc.Date)
            .Select(g => new { Date = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => DateOnly.FromDateTime(x.Date), x => x.Count, ct);

        var result = new List<OccupancyForecastPointResponse>();
        for (int i = 0; i < days; i++)
        {
            var date = today.AddDays(i);
            var scheduled = upcomingBookings.GetValueOrDefault(date, 0);
            var projected = totalBeds == 0 ? 0 : Math.Min(totalBeds, currentOccupied + (scheduled / 3));
            var pct = totalBeds == 0 ? 0m : Math.Round((decimal)projected / totalBeds * 100m, 1);

            result.Add(new OccupancyForecastPointResponse
            {
                ForecastDate = date,
                TotalBeds = totalBeds,
                CurrentOccupiedBeds = currentOccupied,
                PredictedOccupiedBeds = projected,
                PredictedOccupancyPercent = pct,
                Method = "Heuristic"
            });
        }

        return Ok(result);
    }
}
