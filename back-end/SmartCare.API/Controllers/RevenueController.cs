using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartCare.API.Data;
using SmartCare.API.Helpers;
using SmartCare.API.Models;
using SmartCare.API.Models.Requests;
using SmartCare.API.Models.Responses;

namespace SmartCare.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class RevenueController : ControllerBase
{
    private readonly ApiContext _context;

    public RevenueController(ApiContext context) => _context = context;

    [HttpGet("summary")]
    [Authorize(Policy = AppPermissions.RevenueRead)]
    public async Task<IActionResult> Summary(CancellationToken ct)
    {
        var packages = await _context.PrepaidPackage.ToListAsync(ct);
        var totalCash = packages.Sum(p => p.TotalAmount);
        var earned = packages.Sum(p => p.TotalSessions > 0 ? Math.Round((p.TotalAmount / p.TotalSessions) * p.UsedSessions, 2) : 0m);
        var deferred = totalCash - earned;

        return Ok(new RevenueSummaryResponse
        {
            TotalCashCollected = totalCash,
            TotalEarnedRevenue = earned,
            TotalDeferredRevenue = deferred,
            TotalPackagesCount = packages.Count,
            ActivePackagesCount = packages.Count(p => p.UsedSessions < p.TotalSessions),
            TotalSessionsSold = packages.Sum(p => p.TotalSessions),
            TotalSessionsConsumed = packages.Sum(p => p.UsedSessions)
        });
    }

    [HttpGet("packages")]
    [Authorize(Policy = AppPermissions.RevenueRead)]
    public async Task<IActionResult> Packages([FromQuery] int? patientId, CancellationToken ct)
    {
        var list = await _context.PrepaidPackage
            .Where(p => patientId == null || p.PatientId == patientId.Value)
            .OrderByDescending(p => p.PurchasedAtUtc)
            .Select(p => MapPackage(p))
            .ToListAsync(ct);
        return Ok(list);
    }

    [HttpGet("packages/{id:int}")]
    [Authorize(Policy = AppPermissions.RevenueRead)]
    public async Task<IActionResult> GetPackage(int id, CancellationToken ct)
    {
        var pkg = await _context.PrepaidPackage.FindAsync([id], ct);
        return pkg == null ? NotFound() : Ok(MapPackage(pkg));
    }

    [HttpGet("usages")]
    [Authorize(Policy = AppPermissions.RevenueRead)]
    public async Task<IActionResult> Usages([FromQuery] int? packageId, CancellationToken ct)
    {
        var list = await (
            from u in _context.PackageUsage
            join p in _context.PrepaidPackage on u.PackageId equals p.PackageId
            where packageId == null || u.PackageId == packageId.Value
            orderby u.ConsumedAtUtc descending
            select new PackageUsageResponse
            {
                UsageId = u.UsageId,
                PackageId = u.PackageId,
                PackageName = p.PackageName,
                SessionNumber = u.SessionNumber,
                RecognizedAmount = u.RecognizedAmount,
                Notes = u.Notes,
                ConsumedAtUtc = u.ConsumedAtUtc
            }).ToListAsync(ct);
        return Ok(list);
    }

    [HttpGet("export")]
    [Authorize(Policy = AppPermissions.RevenueRead)]
    public async Task<IActionResult> Export(CancellationToken ct)
    {
        var packages = await _context.PrepaidPackage
            .OrderByDescending(p => p.PurchasedAtUtc)
            .ToListAsync(ct);

        var sb = new StringBuilder();
        sb.AppendLine("PackageId,PatientName,PatientMrn,PackageName,TotalSessions,UsedSessions,TotalAmount,PurchasedAtUtc");
        foreach (var p in packages)
            sb.AppendLine($"{p.PackageId},\"{p.PatientName.Replace("\"", "\"\"")}\",{p.PatientMrn},\"{p.PackageName.Replace("\"", "\"\"")}\",{p.TotalSessions},{p.UsedSessions},{p.TotalAmount},{p.PurchasedAtUtc:O}");

        return File(Encoding.UTF8.GetBytes(sb.ToString()), "text/csv", "smartcare-revenue-export.csv");
    }

    [HttpPost("packages")]
    [Authorize(Policy = AppPermissions.RevenueManage)]
    public async Task<IActionResult> Purchase([FromBody] PurchasePackageRequest request, CancellationToken ct)
    {
        if (request.PatientId <= 0 || string.IsNullOrWhiteSpace(request.PackageName) || request.TotalSessions <= 0 || request.TotalAmount <= 0)
            return BadRequest(new ApiMessageResponse { Message = "Patient, package name, positive sessions, and positive amount are required." });

        var patient = await _context.Patient.FindAsync([request.PatientId], ct);
        if (patient == null) return BadRequest(new ApiMessageResponse { Message = "Patient not found." });

        var pkg = new PrepaidPackage
        {
            PatientId = patient.PatientId,
            PatientName = patient.FullName,
            PatientMrn = patient.Mrn,
            PackageName = request.PackageName.Trim(),
            TotalSessions = request.TotalSessions,
            UsedSessions = 0,
            TotalAmount = request.TotalAmount,
            PurchasedAtUtc = DateTimeOffset.UtcNow
        };
        _context.PrepaidPackage.Add(pkg);
        await _context.SaveChangesAsync(ct);

        await ControllerHelper.LogAuditAsync(_context, "Revenue.PurchasePackage", "PrepaidPackage", pkg.PackageId.ToString(), User, "Success", ct);
        return CreatedAtAction(nameof(GetPackage), new { id = pkg.PackageId }, MapPackage(pkg));
    }

    [HttpPost("packages/{id:int}/consume")]
    [Authorize(Policy = AppPermissions.RevenueManage)]
    public async Task<IActionResult> Consume(int id, [FromBody] ConsumePackageSessionRequest request, CancellationToken ct)
    {
        await using var tx = await _context.Database.BeginTransactionAsync(ct);

        var pkg = await _context.PrepaidPackage.FindAsync([id], ct);
        if (pkg == null) return Conflict(new ApiMessageResponse { Message = "Package not found." });
        if (pkg.UsedSessions >= pkg.TotalSessions)
            return Conflict(new ApiMessageResponse { Message = "All sessions in this package have already been consumed." });

        pkg.UsedSessions++;
        var recognized = Math.Round(pkg.TotalAmount / pkg.TotalSessions, 2);
        var usage = new PackageUsage
        {
            PackageId = pkg.PackageId,
            SessionNumber = pkg.UsedSessions,
            RecognizedAmount = recognized,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            ConsumedAtUtc = DateTimeOffset.UtcNow
        };
        _context.PackageUsage.Add(usage);
        await _context.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        await ControllerHelper.LogAuditAsync(_context, "Revenue.ConsumeSession", "PrepaidPackage", id.ToString(), User, "Success", ct);
        return Ok(new PackageUsageResponse
        {
            UsageId = usage.UsageId,
            PackageId = pkg.PackageId,
            PackageName = pkg.PackageName,
            SessionNumber = usage.SessionNumber,
            RecognizedAmount = usage.RecognizedAmount,
            Notes = usage.Notes,
            ConsumedAtUtc = usage.ConsumedAtUtc
        });
    }

    private static PrepaidPackageResponse MapPackage(PrepaidPackage p) => new()
    {
        PackageId = p.PackageId,
        PatientId = p.PatientId,
        PatientName = p.PatientName,
        PatientMrn = p.PatientMrn,
        PackageName = p.PackageName,
        TotalSessions = p.TotalSessions,
        UsedSessions = p.UsedSessions,
        TotalAmount = p.TotalAmount,
        PurchasedAtUtc = p.PurchasedAtUtc
    };
}
