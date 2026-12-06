using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartCare.API.Data;
using SmartCare.API.Helpers;
using SmartCare.API.Models;

namespace SmartCare.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class DocumentsController : ControllerBase
{
    private readonly ApiContext _context;
    private readonly IWebHostEnvironment _env;
    private readonly IConfiguration _config;

    public DocumentsController(ApiContext context, IWebHostEnvironment env, IConfiguration config)
    {
        _context = context;
        _env = env;
        _config = config;
    }

    [HttpGet("report")]
    [Authorize(Policy = AppPermissions.DocumentsRead)]
    public async Task<IActionResult> Report([FromQuery] string? scope, [FromQuery] string? q, CancellationToken ct)
    {
        var userId = ControllerHelper.GetUserId(User);
        var userIdStr = userId?.ToString();
        var isAdmin = User.IsInRole("Super Admin") || User.IsInRole("Hospital Admin");
        var showAll = isAdmin && !string.Equals(scope, "mine", StringComparison.OrdinalIgnoreCase);

        var summary = new
        {
            totalPatients = await _context.Patient.CountAsync(ct),
            appointmentsBooked = await _context.Appointment.CountAsync(a => a.Status == "Booked", ct),
            appointmentsWaiting = await _context.Appointment.CountAsync(a => a.Status == "CheckedIn" || a.Status == "InQueue", ct),
            appointmentsCalled = await _context.Appointment.CountAsync(a => a.Status == "Called", ct),
            appointmentsCompleted = await _context.Appointment.CountAsync(a => a.Status == "Completed", ct),
            appointmentsCancelled = await _context.Appointment.CountAsync(a => a.Status == "Cancelled", ct),
            labOrdersPending = await _context.LabOrder.CountAsync(l => l.Status == "Ordered", ct),
            labOrdersCompleted = await _context.LabOrder.CountAsync(l => l.Status == "Completed", ct),
            prescriptionsActive = await _context.Prescription.CountAsync(p => p.Status == "Active", ct),
            prescriptionsDispensed = await _context.Prescription.CountAsync(p => p.Status == "Dispensed", ct),
            admissionsActive = await _context.Admission.CountAsync(a => a.Status == "Admitted", ct),
            dischargesCompleted = await _context.DischargeCase.CountAsync(d => d.Status == "Completed", ct),
        };

        var userNames = await _context.User
            .ToDictionaryAsync(u => u.UserId.ToString(), u => u.DisplayName, StringComparer.OrdinalIgnoreCase, ct);

        var logsQuery = _context.AuditLog.AsQueryable();
        if (!showAll && userIdStr != null)
            logsQuery = logsQuery.Where(a => a.ActorUserId == userIdStr);

        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim();
            logsQuery = logsQuery.Where(a =>
                a.Action.Contains(term) ||
                a.EntityType.Contains(term) ||
                (a.EntityId != null && a.EntityId.Contains(term)) ||
                a.Outcome.Contains(term));
        }

        var rawLogs = await logsQuery
            .OrderByDescending(a => a.OccurredAtUtc)
            .Take(100)
            .ToListAsync(ct);

        var activities = rawLogs.Select(a => new
        {
            a.AuditLogId,
            a.Action,
            a.EntityType,
            a.EntityId,
            a.ActorUserId,
            ActorName = a.ActorUserId != null && userNames.TryGetValue(a.ActorUserId, out var name)
                ? name
                : (a.ActorUserId ?? "System"),
            a.Outcome,
            a.OccurredAtUtc
        });

        return Ok(new
        {
            scope = showAll ? "all" : "mine",
            isAdmin,
            summary,
            activities
        });
    }

    [HttpPost]
    [Authorize(Policy = AppPermissions.DocumentsUpload)]
    public async Task<IActionResult> Upload(
        IFormFile file,
        [FromForm] string? entityType,
        [FromForm] string? entityId,
        CancellationToken ct)
    {
        if (file == null || file.Length == 0)
            return BadRequest(new { message = "File is required." });

        var maxBytes = _config.GetValue("FileStorage:MaxFileBytes", 5 * 1024 * 1024);
        if (file.Length > maxBytes)
            return BadRequest(new { message = $"File exceeds max allowed size ({maxBytes} bytes)." });

        var root = Path.Combine(_env.ContentRootPath, _config.GetValue("FileStorage:RootPath", "App_Data/uploads")!);
        Directory.CreateDirectory(root);

        var docId = Guid.NewGuid();
        var storedName = $"{docId:N}.bin";
        var fullPath = Path.Combine(root, storedName);

        await using (var input = file.OpenReadStream())
        await using (var output = System.IO.File.Create(fullPath))
        {
            await input.CopyToAsync(output, ct);
        }

        var doc = new Document
        {
            DocumentId = docId,
            OriginalFileName = Path.GetFileName(file.FileName),
            ContentType = string.IsNullOrWhiteSpace(file.ContentType) ? "application/octet-stream" : file.ContentType,
            SizeBytes = (int)file.Length,
            StoredFileName = storedName,
            EntityType = string.IsNullOrWhiteSpace(entityType) ? null : entityType.Trim(),
            EntityId = string.IsNullOrWhiteSpace(entityId) ? null : entityId.Trim(),
            UploadedByUserId = ControllerHelper.GetUserId(User)?.ToString(),
            UploadedAtUtc = DateTimeOffset.UtcNow
        };
        _context.Document.Add(doc);
        await _context.SaveChangesAsync(ct);

        await ControllerHelper.LogAuditAsync(_context, "Documents.Upload", "Document", doc.DocumentId.ToString(), User, "Success", ct);
        return CreatedAtAction(nameof(Metadata), new { id = doc.DocumentId }, doc);
    }

    [HttpGet("{id:guid}")]
    [Authorize(Policy = AppPermissions.DocumentsRead)]
    public async Task<IActionResult> Metadata(Guid id, CancellationToken ct)
    {
        var doc = await _context.Document.FindAsync([id], ct);
        return doc == null ? NotFound() : Ok(doc);
    }

    [HttpGet("{id:guid}/download")]
    [Authorize(Policy = AppPermissions.DocumentsRead)]
    public async Task<IActionResult> Download(Guid id, CancellationToken ct)
    {
        var doc = await _context.Document.FindAsync([id], ct);
        if (doc == null) return NotFound();

        var root = Path.Combine(_env.ContentRootPath, _config.GetValue("FileStorage:RootPath", "App_Data/uploads")!);
        var fullPath = Path.Combine(root, doc.StoredFileName);
        if (!System.IO.File.Exists(fullPath)) return NotFound();

        var bytes = await System.IO.File.ReadAllBytesAsync(fullPath, ct);
        return File(bytes, doc.ContentType, doc.OriginalFileName);
    }
}
