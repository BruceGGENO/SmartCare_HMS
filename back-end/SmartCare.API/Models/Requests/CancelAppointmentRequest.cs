namespace SmartCare.API.Models.Requests;

public sealed class CancelAppointmentRequest
{
    public string Reason { get; set; } = string.Empty;
}
