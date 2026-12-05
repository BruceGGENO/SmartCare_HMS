namespace SmartCare.API.Models.Requests;

public sealed class RescheduleAppointmentRequest
{
    public DateTime ScheduledAtUtc { get; set; }
}
