using System.ComponentModel.DataAnnotations;

namespace SmartCare.API.Models;

public class User
{
    [Key]
    public Guid UserId { get; set; }
    public string UserName { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string PasswordSalt { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public int FailedLoginCount { get; set; }
    public DateTimeOffset? LockoutEndUtc { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public long SessionVersion { get; set; } = 1;
}

public class Role
{
    [Key]
    public string RoleName { get; set; } = string.Empty;
}

public class Permission
{
    [Key]
    public string PermissionCode { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
}

public class RolePermission
{
    public string RoleName { get; set; } = string.Empty;
    public string PermissionCode { get; set; } = string.Empty;
}

public class UserRole
{
    public Guid UserId { get; set; }
    public string RoleName { get; set; } = string.Empty;
}

public class UserTotp
{
    [Key]
    public Guid UserId { get; set; }
    public string EncryptedSecret { get; set; } = string.Empty;
    public bool IsConfirmed { get; set; }
    public DateTime CreatedAtUtc { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
}

public class RefreshToken
{
    [Key]
    public Guid RefreshTokenId { get; set; }
    public Guid UserId { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public DateTimeOffset ExpiresAtUtc { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? RevokedAtUtc { get; set; }
    public Guid? ReplacedByTokenId { get; set; }
}

public class OtpChallenge
{
    [Key]
    public Guid OtpId { get; set; }
    public Guid UserId { get; set; }
    public string CodeHash { get; set; } = string.Empty;
    public string CodeSalt { get; set; } = string.Empty;
    public string Purpose { get; set; } = string.Empty;
    public DateTimeOffset ExpiresAtUtc { get; set; }
    public DateTimeOffset? ConsumedAtUtc { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public class Department
{
    [Key]
    public int DepartmentId { get; set; }
    public string Name { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
}

public class Staff
{
    [Key]
    public Guid StaffId { get; set; }
    public string StaffNumber { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public int DepartmentId { get; set; }
    public string JobTitle { get; set; } = string.Empty;
    public Guid? UserId { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public class DoctorProfile
{
    [Key]
    public Guid UserId { get; set; }
    public string Specialty { get; set; } = string.Empty;
    public int StartHour { get; set; } = 8;
    public int EndHour { get; set; } = 17;
}

public class Patient
{
    [Key]
    public int PatientId { get; set; }
    public Guid? UserId { get; set; }
    public string Mrn { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public DateOnly? DateOfBirth { get; set; }
    public string? Phone { get; set; }
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public string? Sex { get; set; }
}

public class PatientActivation
{
    [Key]
    public string CodeHash { get; set; } = string.Empty;
    public int PatientId { get; set; }
    public DateTime Expires { get; set; }
    public bool Used { get; set; }
}

public class PatientAllergy
{
    [Key]
    public int AllergyId { get; set; }
    public int PatientId { get; set; }
    public string Substance { get; set; } = string.Empty;
    public string? Reaction { get; set; }
    public string? Severity { get; set; }
    public DateTimeOffset NotedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public class IcdCode
{
    [Key]
    public string Code { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
}

public class PatientDiagnosis
{
    [Key]
    public int DiagnosisId { get; set; }
    public int PatientId { get; set; }
    public string IcdCode { get; set; } = string.Empty;
    public string? Notes { get; set; }
    public Guid? DiagnosedByUserId { get; set; }
    public DateTimeOffset DiagnosedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public class ReleasedClinicalNote
{
    [Key]
    public int NoteId { get; set; }
    public int PatientId { get; set; }
    public string AuthorName { get; set; } = string.Empty;
    public string Body { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public class Appointment
{
    [Key]
    public int AppointmentId { get; set; }
    public Guid PublicId { get; set; } = Guid.NewGuid();
    public int PatientId { get; set; }
    public Guid DoctorUserId { get; set; }
    public string Department { get; set; } = string.Empty;
    public DateTime ScheduledAtUtc { get; set; }
    public string Status { get; set; } = "Booked";
    public string? CancelReason { get; set; }
    public string CheckInCode { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public string? QueueStation { get; set; }
    public DateTime? QueueEnteredAtUtc { get; set; }
    public DateTime? CalledAtUtc { get; set; }
    public DateTime? CompletedAtUtc { get; set; }
}

public class LabTest
{
    [Key]
    public int LabTestId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Specimen { get; set; }
}

public class LabOrder
{
    [Key]
    public int LabOrderId { get; set; }
    public int PatientId { get; set; }
    public int LabTestId { get; set; }
    public Guid? OrderedByUserId { get; set; }
    public string Status { get; set; } = "Ordered";
    public string? ResultValue { get; set; }
    public string? ResultNotes { get; set; }
    public Guid? ResultedByUserId { get; set; }
    public DateTimeOffset OrderedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? ResultedAtUtc { get; set; }
}

public class Drug
{
    [Key]
    public int DrugId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Strength { get; set; }
    public int StockQty { get; set; }
}

public class Prescription
{
    [Key]
    public int PrescriptionId { get; set; }
    public int PatientId { get; set; }
    public int DrugId { get; set; }
    public string Dose { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public Guid? PrescribedByUserId { get; set; }
    public string Status { get; set; } = "Active";
    public DateTimeOffset PrescribedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? DispensedAtUtc { get; set; }
    public Guid? DispensedByUserId { get; set; }
}

public class Ward
{
    [Key]
    public int WardId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Code { get; set; } = string.Empty;
}

public class Bed
{
    [Key]
    public int BedId { get; set; }
    public int WardId { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Status { get; set; } = "Available";
}

public class Admission
{
    [Key]
    public int AdmissionId { get; set; }
    public int PatientId { get; set; }
    public int BedId { get; set; }
    public string Status { get; set; } = "Admitted";
    public DateTimeOffset AdmittedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? DischargedAtUtc { get; set; }
}

public class DischargeCase
{
    [Key]
    public int DischargeId { get; set; }
    public int AdmissionId { get; set; }
    public int PatientId { get; set; }
    public string Status { get; set; } = "InProgress";
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? CompletedAtUtc { get; set; }
}

public class DischargeStep
{
    [Key]
    public int DischargeStepId { get; set; }
    public int DischargeId { get; set; }
    public string StepName { get; set; } = string.Empty;
    public int SortOrder { get; set; }
    public bool IsComplete { get; set; }
    public DateTimeOffset? CompletedAtUtc { get; set; }
}

public class VisitAuthorization
{
    [Key]
    public string CodeHash { get; set; } = string.Empty;
    public int AdmissionId { get; set; }
    public DateTime Expires { get; set; }
    public bool Used { get; set; }
}

public class VisitorPass
{
    [Key]
    public Guid PassCode { get; set; }
    public int AdmissionId { get; set; }
    public string VisitorName { get; set; } = string.Empty;
    public DateTime VisitAt { get; set; }
    public bool Used { get; set; }
}

public class PrepaidPackage
{
    [Key]
    public int PackageId { get; set; }
    public int PatientId { get; set; }
    public string PatientName { get; set; } = string.Empty;
    public string PatientMrn { get; set; } = string.Empty;
    public string PackageName { get; set; } = string.Empty;
    public int TotalSessions { get; set; }
    public int UsedSessions { get; set; }
    public decimal TotalAmount { get; set; }
    public DateTimeOffset PurchasedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public class PackageUsage
{
    [Key]
    public int UsageId { get; set; }
    public int PackageId { get; set; }
    public int SessionNumber { get; set; }
    public decimal RecognizedAmount { get; set; }
    public string? Notes { get; set; }
    public DateTimeOffset ConsumedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public class TreatmentPackage
{
    [Key]
    public int PackagePurchaseId { get; set; }
    public int PatientId { get; set; }
    public string Name { get; set; } = string.Empty;
    public int SessionsPurchased { get; set; }
    public int SessionsConsumed { get; set; }
}

public class Document
{
    [Key]
    public Guid DocumentId { get; set; }
    public string OriginalFileName { get; set; } = string.Empty;
    public string ContentType { get; set; } = string.Empty;
    public int SizeBytes { get; set; }
    public string StoredFileName { get; set; } = string.Empty;
    public string? EntityType { get; set; }
    public string? EntityId { get; set; }
    public string? UploadedByUserId { get; set; }
    public DateTimeOffset UploadedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public class AuditLog
{
    [Key]
    public long AuditLogId { get; set; }
    public string Action { get; set; } = string.Empty;
    public string EntityType { get; set; } = string.Empty;
    public string? EntityId { get; set; }
    public string? ActorUserId { get; set; }
    public string Outcome { get; set; } = string.Empty;
    public DateTimeOffset OccurredAtUtc { get; set; } = DateTimeOffset.UtcNow;
    public string? CorrelationId { get; set; }
}

public class Outbox
{
    [Key]
    public long OutboxId { get; set; }
    public string Channel { get; set; } = string.Empty;
    public string Recipient { get; set; } = string.Empty;
    public string Subject { get; set; } = string.Empty;
    public string Body { get; set; } = string.Empty;
    public string Status { get; set; } = "Queued";
    public DateTimeOffset CreatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
