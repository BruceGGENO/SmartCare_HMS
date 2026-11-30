using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using SmartCare.Application.Interfaces.Infrastructure;
using SmartCare.Application.Interfaces.Security;
using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using System.Text;
using Microsoft.Data.SqlClient;
namespace SmartCare.API.Controllers;
[ApiController, Route("api/public-services"), EnableRateLimiting("public-services")]
public sealed class PublicServicesController(ISqlExecutor sql, IPasswordHasher passwords, ICurrentUser current) : ControllerBase
{
    static Dictionary<string,object?> P(params (string,object?)[] args) => args.ToDictionary(x=>x.Item1,x=>x.Item2);
    static string Hash(string code)=>Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(code.Trim())));
    static string Code()=>Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
    async Task<IActionResult> Run(Func<Task<object?>> work)
    {
        try
        {
            return Ok(await work());
        }
        catch (SqlException e) when (
            e.Number is 51300 or 2601 or 2627 or 547)
        {
#if DEBUG
            Console.WriteLine("========================================");
            Console.WriteLine("PUBLIC SERVICES SQL ERROR");
            Console.WriteLine($"Error Number: {e.Number}");
            Console.WriteLine($"Error Message: {e.Message}");
            Console.WriteLine($"Procedure: {e.Procedure}");
            Console.WriteLine($"Line Number: {e.LineNumber}");
            Console.WriteLine("========================================");
#endif

            return Conflict(new
            {
                message = "Request unavailable or conflicts with an existing record. Contact reception if needed."
            });
        }
    }
    [HttpGet("doctors"),AllowAnonymous]
    public async Task<IActionResult> Doctors(CancellationToken ct)=>Ok(await sql.QueryAsync("dbo.sp_PublicDoctors",r=>new {userId=r.GetGuid(0),name=r.GetString(1),department=r.GetString(2),specialty=r.GetString(3),startHour=r.GetInt32(4),endHour=r.GetInt32(5)},null,ct));
    public record DoctorInput(Guid UserId,[Required,StringLength(100)] string Specialty,[Range(0,23)] int StartHour,[Range(1,24)] int EndHour);
    [HttpPost("doctors"),Authorize(Policy="staff.update")]
    public Task<IActionResult> SaveDoctor(DoctorInput x,CancellationToken ct)=>Run(async()=>{await sql.ExecuteNonQueryAsync("dbo.sp_PublicDoctorSave",P(("UserId",x.UserId),("Specialty",x.Specialty),("StartHour",x.StartHour),("EndHour",x.EndHour)),ct);return new {saved=true};});
    public record Registration([Required,StringLength(100,MinimumLength=3)] string UserName,[Required,StringLength(128,MinimumLength=12)] string Password,[StringLength(200)] string? FullName,[StringLength(30)] string? Phone,DateTime? Birth,[StringLength(20)] string? Sex,[StringLength(48)] string? ActivationCode);
    [HttpPost("register"),AllowAnonymous]
    public Task<IActionResult> Register(Registration x,CancellationToken ct){if(string.IsNullOrWhiteSpace(x.ActivationCode)&&(string.IsNullOrWhiteSpace(x.FullName)||!System.Text.RegularExpressions.Regex.IsMatch(x.Phone??"",@"^(?:\+250|0)7[0-9]{8}$")||x.Birth is null||x.Birth.Value.Date>=DateTime.UtcNow.Date||x.Sex is not ("Male" or "Female" or "Other")))return Task.FromResult<IActionResult>(BadRequest(new {message="Enter valid patient details."}));return Run(async()=>{var (h,s)=passwords.Hash(x.Password);var mrn=await sql.ExecuteScalarAsync<string>("dbo.sp_PublicRegister",P(("UserName",x.UserName.Trim()),("FullName",x.FullName??""),("Phone",x.Phone),("Birth",x.Birth),("Sex",x.Sex),("Hash",h),("Salt",s),("CodeHash",string.IsNullOrWhiteSpace(x.ActivationCode)?null:Hash(x.ActivationCode))),ct);return new {mrn};});}
    [HttpPost("activation/{id:int}"),Authorize(Policy="patients.register")]
    public Task<IActionResult> Activation(int id,CancellationToken ct)=>Run(async()=>{var code=Code();await sql.ExecuteNonQueryAsync("dbo.sp_PublicIssueActivation",P(("PatientId",id),("CodeHash",Hash(code))),ct);return new {code};});
    public record Booking(Guid DoctorId,DateTimeOffset At);
    [HttpPost("book"),Authorize(Policy="portal.appointments.read")]
    public Task<IActionResult> Book(Booking x,CancellationToken ct)=>Run(async()=>new {code=await sql.ExecuteScalarAsync<string>("dbo.sp_PublicBook",P(("UserId",Guid.Parse(current.UserId!)),("DoctorId",x.DoctorId),("At",x.At.UtcDateTime),("Code",Convert.ToHexString(RandomNumberGenerator.GetBytes(4)))),ct)});
    [HttpPost("visit-code/{id:int}"),Authorize(Policy="beds.assign")]
    public Task<IActionResult> VisitCode(int id,CancellationToken ct)=>Run(async()=>{var code=Code();await sql.ExecuteNonQueryAsync("dbo.sp_PublicIssueVisit",P(("AdmissionId",id),("CodeHash",Hash(code))),ct);return new {code};});
    public record Visit([Required,StringLength(48,MinimumLength=48)] string Code,[Required,StringLength(200)] string VisitorName,DateTimeOffset At);
    [HttpPost("visit"),AllowAnonymous]
    public Task<IActionResult> VisitBook(Visit x,CancellationToken ct)=>Run(async()=>new {pass=await sql.ExecuteScalarAsync<string>("dbo.sp_PublicVisit",P(("CodeHash",Hash(x.Code)),("VisitorName",x.VisitorName),("At",x.At.UtcDateTime)),ct)});
    [HttpPost("verify-pass/{id:guid}"),Authorize(Policy="beds.assign")]
    public Task<IActionResult> Verify(Guid id,CancellationToken ct)=>Run(async()=>new {accepted=await sql.ExecuteScalarAsync<int>("dbo.sp_PublicVerifyPass",P(("Pass",id)),ct)==1});
}
