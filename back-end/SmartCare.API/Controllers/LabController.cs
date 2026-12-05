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
public class LabController : ControllerBase
{
    private readonly ApiContext _context;

    public LabController(ApiContext context) => _context = context;

    [HttpGet("tests")]
    [Authorize(Policy = AppPermissions.LabRead)]
    public async Task<IActionResult> Tests(CancellationToken ct)
    {
        var list = await _context.LabTest
            .OrderBy(t => t.Name)
            .Select(t => new LabTestResponse
            {
                LabTestId = t.LabTestId,
                Code = t.Code,
                Name = t.Name,
                Specimen = t.Specimen
            }).ToListAsync(ct);
        return Ok(list);
    }

    [HttpGet("orders")]
    [Authorize(Policy = AppPermissions.LabRead)]
    public async Task<IActionResult> Orders([FromQuery] int? patientId, CancellationToken ct)
    {
        var list = await (
            from o in _context.LabOrder
            join p in _context.Patient on o.PatientId equals p.PatientId
            join t in _context.LabTest on o.LabTestId equals t.LabTestId
            where patientId == null || o.PatientId == patientId.Value
            orderby o.OrderedAtUtc descending
            select new LabOrderResponse
            {
                LabOrderId = o.LabOrderId,
                PatientId = o.PatientId,
                PatientName = p.FullName,
                PatientMrn = p.Mrn,
                LabTestId = o.LabTestId,
                TestCode = t.Code,
                TestName = t.Name,
                OrderedByUserId = o.OrderedByUserId,
                Status = o.Status,
                ResultValue = o.ResultValue,
                ResultNotes = o.ResultNotes,
                ResultedByUserId = o.ResultedByUserId,
                OrderedAtUtc = o.OrderedAtUtc,
                ResultedAtUtc = o.ResultedAtUtc
            }).ToListAsync(ct);
        return Ok(list);
    }

    [HttpGet("orders/{id:int}")]
    [Authorize(Policy = AppPermissions.LabRead)]
    public async Task<IActionResult> GetOrder(int id, CancellationToken ct)
    {
        var item = await GetOrderByIdAsync(id, ct);
        return item == null ? NotFound() : Ok(item);
    }

    [HttpPost("orders")]
    [Authorize(Policy = AppPermissions.LabOrder)]
    public async Task<IActionResult> Order([FromBody] CreateLabOrderRequest request, CancellationToken ct)
    {
        if (request.PatientId <= 0 || request.LabTestId <= 0)
            return BadRequest(new ApiMessageResponse { Message = "Patient and Lab Test are required." });

        if (!await _context.Patient.AnyAsync(p => p.PatientId == request.PatientId, ct))
            return BadRequest(new ApiMessageResponse { Message = "Patient not found." });

        if (!await _context.LabTest.AnyAsync(t => t.LabTestId == request.LabTestId, ct))
            return BadRequest(new ApiMessageResponse { Message = "Lab test not found." });

        var order = new LabOrder
        {
            PatientId = request.PatientId,
            LabTestId = request.LabTestId,
            OrderedByUserId = ControllerHelper.GetUserId(User),
            Status = "Ordered",
            OrderedAtUtc = DateTimeOffset.UtcNow
        };
        _context.LabOrder.Add(order);
        await _context.SaveChangesAsync(ct);

        var created = await GetOrderByIdAsync(order.LabOrderId, ct);
        await ControllerHelper.LogAuditAsync(_context, "Lab.Order", "LabOrder", order.LabOrderId.ToString(), User, "Success", ct);
        return CreatedAtAction(nameof(GetOrder), new { id = order.LabOrderId }, created);
    }

    [HttpPost("orders/{id:int}/result")]
    [Authorize(Policy = AppPermissions.LabResult)]
    public async Task<IActionResult> RecordResult(int id, [FromBody] FileLabResultRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.ResultValue))
            return BadRequest(new ApiMessageResponse { Message = "Result value is required." });

        var order = await _context.LabOrder.FindAsync([id], ct);
        if (order == null) return Conflict(new ApiMessageResponse { Message = "Lab order not found." });
        if (order.Status == "Completed") return Conflict(new ApiMessageResponse { Message = "Result already recorded." });

        order.Status = "Completed";
        order.ResultValue = request.ResultValue.Trim();
        order.ResultNotes = string.IsNullOrWhiteSpace(request.ResultNotes) ? null : request.ResultNotes.Trim();
        order.ResultedByUserId = ControllerHelper.GetUserId(User);
        order.ResultedAtUtc = DateTimeOffset.UtcNow;
        await _context.SaveChangesAsync(ct);

        var item = await GetOrderByIdAsync(id, ct);
        await ControllerHelper.LogAuditAsync(_context, "Lab.Result", "LabOrder", id.ToString(), User, "Success", ct);
        return Ok(item);
    }

    private async Task<LabOrderResponse?> GetOrderByIdAsync(int id, CancellationToken ct) =>
        await (
            from o in _context.LabOrder
            join p in _context.Patient on o.PatientId equals p.PatientId
            join t in _context.LabTest on o.LabTestId equals t.LabTestId
            where o.LabOrderId == id
            select new LabOrderResponse
            {
                LabOrderId = o.LabOrderId,
                PatientId = o.PatientId,
                PatientName = p.FullName,
                PatientMrn = p.Mrn,
                LabTestId = o.LabTestId,
                TestCode = t.Code,
                TestName = t.Name,
                OrderedByUserId = o.OrderedByUserId,
                Status = o.Status,
                ResultValue = o.ResultValue,
                ResultNotes = o.ResultNotes,
                ResultedByUserId = o.ResultedByUserId,
                OrderedAtUtc = o.OrderedAtUtc,
                ResultedAtUtc = o.ResultedAtUtc
            }).FirstOrDefaultAsync(ct);
}
