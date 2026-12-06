using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartCare.API.Data;
using SmartCare.API.Helpers;
using SmartCare.API.Models;

namespace SmartCare.API.Controllers;

[ApiController]
[Authorize]
[Route("api/dashboard")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class DashboardController(ApiContext db, IAuthorizationService authorization, ILogger<DashboardController> logger) : ControllerBase
{
    [HttpGet("overview")]
    public async Task<IActionResult> Overview(CancellationToken ct)
    {
        var sections = new Dictionary<string, object>();
        var now = DateTime.UtcNow;
        var today = now.AddHours(2).Date;
        var dayStart = today.AddHours(-2);
        var active = new[] { "Booked", "CheckedIn", "InQueue", "Called" };
        var queue = new[] { "CheckedIn", "InQueue", "Called" };
        string? department = null;
        bool resolved = false;

        async Task<string?> Department()
        {
            if (!resolved)
            {
                department = await ControllerHelper.ResolveScopedDepartmentAsync(db, User, ct);
                resolved = true;
            }
            return department;
        }

        async Task Section(string key, string policy, Func<Task<object>> query)
        {
            if (!(await authorization.AuthorizeAsync(User, policy)).Succeeded) return;
            try { sections[key] = new { status = "success", data = await query() }; }
            catch (Exception ex) when (!ct.IsCancellationRequested && ex is not OperationCanceledException)
            {
                logger.LogError(ex, "Dashboard section {Section} failed", key);
                sections[key] = new { status = "error", error = "Unable to load this section." };
            }
        }

        // Sequential: a scoped EF Core context cannot execute parallel queries.
        await Section("patients", AppPermissions.PatientsRead, async () =>
        {
            var dept = await Department();
            var patients = db.Patient.AsNoTracking();
            if (!string.IsNullOrWhiteSpace(dept))
                patients = patients.Where(p => db.Appointment.Any(a => a.PatientId == p.PatientId && a.Department == dept && active.Contains(a.Status)));
            return new { total = await patients.CountAsync(ct) };
        });

        var appointments = db.Appointment.AsNoTracking();
        await Section("appointments", AppPermissions.AppointmentsRead, async () =>
        {
            var nurseOnly = User.IsInRole("Nurse") && !User.IsInRole("Super Admin") && !User.IsInRole("Hospital Admin") && !User.IsInRole("Doctor");
            var doctorId = !nurseOnly && !ControllerHelper.HasPermission(User, AppPermissions.AppointmentsBook)
                ? ControllerHelper.GetUserId(User) : null;
            var dept = nurseOnly ? await Department() : null;
            var scoped = appointments.Where(a => (doctorId == null || a.DoctorUserId == doctorId.Value) && (dept == null || a.Department == dept));
            var counts = await Counts(scoped.Select(a => a.Status), ct);
            var days = await scoped.Where(a => a.ScheduledAtUtc >= dayStart.AddDays(-6) && a.ScheduledAtUtc < dayStart.AddDays(1))
                .GroupBy(a => a.ScheduledAtUtc.AddHours(2).Date)
                .Select(g => new { Date = g.Key, Count = g.Count() }).ToListAsync(ct);
            var dailyCounts = days.ToDictionary(x => x.Date.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture), x => x.Count);
            var todayActive = await scoped.CountAsync(a => a.ScheduledAtUtc >= dayStart && a.ScheduledAtUtc < dayStart.AddDays(1) && active.Contains(a.Status), ct);
            var total = counts.Values.Sum();
            int booked = Get(counts, "Booked"), checkedIn = Get(counts, "CheckedIn"), cancelled = Get(counts, "Cancelled"),
                completed = Get(counts, "Completed"), noShow = Get(counts, "NoShow"), inQueue = Get(counts, "InQueue"), called = Get(counts, "Called");
            return new { total, today = dailyCounts.GetValueOrDefault(today.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture)), todayActive,
                booked, checkedIn, cancelled, completed, noShow, inQueue, called,
                other = total - booked - checkedIn - cancelled - completed - noShow - inQueue - called, dailyCounts };
        });

        Dictionary<string, int>? bedCounts = null;
        async Task<Dictionary<string, int>> Beds() => bedCounts ??= await Counts(db.Bed.Select(b => b.Status), ct);
        await Section("beds", AppPermissions.BedsRead, async () =>
        {
            var counts = await Beds();
            var total = counts.Values.Sum();
            var occupied = Get(counts, "Occupied");
            var available = Get(counts, "Available");
            return new { total, occupied, available, other = total - occupied - available, occupancyRate = total == 0 ? (double?)null : occupied * 100d / total };
        });
        await Section("revenue", AppPermissions.RevenueRead, async () =>
        {
            // Preserve the existing per-package .NET decimal rounding (including ties).
            decimal cashCollected = 0, earnedRevenue = 0;
            int activePackages = 0, remainingSessions = 0;
            await foreach (var p in db.PrepaidPackage.AsNoTracking().Select(p => new { p.TotalAmount, p.TotalSessions, p.UsedSessions }).AsAsyncEnumerable().WithCancellation(ct))
            {
                cashCollected += p.TotalAmount;
                earnedRevenue += p.TotalSessions > 0 ? Math.Round(p.TotalAmount / p.TotalSessions * p.UsedSessions, 2) : 0m;
                if (p.UsedSessions < p.TotalSessions) activePackages++;
                remainingSessions += p.TotalSessions - p.UsedSessions;
            }
            return new { cashCollected, earnedRevenue, deferredRevenue = cashCollected - earnedRevenue, activePackages, remainingSessions,
                earnedPercentage = cashCollected > 0 ? (int)Math.Round(earnedRevenue / cashCollected * 100) : 0 };
        });
        await Section("lab", AppPermissions.LabRead, async () =>
        {
            var counts = await Counts(db.LabOrder.Select(o => o.Status), ct);
            var total = counts.Values.Sum(); var pending = Get(counts, "Ordered"); var completed = Get(counts, "Completed");
            return new { total, pending, completed, other = total - pending - completed };
        });
        await Section("pharmacy", AppPermissions.PharmacyRead, async () =>
        {
            var counts = await Counts(db.Prescription.Select(p => p.Status), ct);
            var total = counts.Values.Sum(); var activeCount = Get(counts, "Active"); var dispensed = Get(counts, "Dispensed");
            return new { total, active = activeCount, dispensed, other = total - activeCount - dispensed };
        });
        await Section("waiting", AppPermissions.WaitingRead, async () =>
        {
            var dept = await Department();
            var counts = await Counts(appointments.Where(a => queue.Contains(a.Status) && (dept == null || a.Department == dept)).Select(a => a.Status), ct);
            var total = counts.Values.Sum(); var checkedIn = Get(counts, "CheckedIn"); var inQueue = Get(counts, "InQueue"); var called = Get(counts, "Called");
            return new { total, checkedIn, inQueue, called, waiting = checkedIn + inQueue, other = total - checkedIn - inQueue - called };
        });
        await Section("forecast", AppPermissions.ForecastRead, async () =>
        {
            var counts = await Beds();
            var totalBeds = counts.Values.Sum(); var currentOccupiedBeds = Get(counts, "Occupied");
            var start = now.Date; var end = start.AddDays(7);
            var bookings = await appointments.Where(a => a.Status != "Cancelled" && a.ScheduledAtUtc >= start && a.ScheduledAtUtc < end)
                .GroupBy(a => a.ScheduledAtUtc.Date).Select(g => new { Date = g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Date, x => x.Count, ct);
            return Enumerable.Range(0, 7).Select(i =>
            {
                var date = start.AddDays(i);
                var predictedOccupiedBeds = Math.Min(totalBeds, currentOccupiedBeds + bookings.GetValueOrDefault(date) / 3);
                return new { date = DateOnly.FromDateTime(date), totalBeds, currentOccupiedBeds, predictedOccupiedBeds,
                    predictedOccupancyPercent = totalBeds == 0 ? 0m : Math.Round((decimal)predictedOccupiedBeds / totalBeds * 100m, 1), method = "Heuristic" };
            }).ToList();
        });
        await Section("audit", AppPermissions.AuditRead, async () =>
            await db.AuditLog.AsNoTracking().OrderByDescending(a => a.OccurredAtUtc).Take(5)
                .Select(a => new { id = a.AuditLogId, a.Action, a.EntityType, a.Outcome, a.OccurredAtUtc }).ToListAsync(ct));

        return Ok(new { sections });
    }

    private static async Task<Dictionary<string, int>> Counts(IQueryable<string> statuses, CancellationToken ct)
    {
        var rows = await statuses.GroupBy(s => s).Select(g => new { Status = g.Key, Count = g.Count() }).ToListAsync(ct);
        return rows.GroupBy(r => r.Status.Trim(), StringComparer.OrdinalIgnoreCase)
            .ToDictionary(g => g.Key, g => g.Sum(r => r.Count), StringComparer.OrdinalIgnoreCase);
    }

    private static int Get(Dictionary<string, int> counts, string status) => counts.GetValueOrDefault(status);
}
