namespace SmartCare.API.Models.Requests;

public sealed class EnterWaitingQueueRequest
{
    public string Station { get; set; } = "Triage";
}
