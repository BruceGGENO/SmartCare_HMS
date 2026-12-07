namespace SmartCare.API.Models.Responses;

public sealed class PortalHistoryResponse
{
    public IReadOnlyList<AppointmentResponse> Appointments { get; init; } = [];

    public IReadOnlyList<ReleasedNoteResponse> Notes { get; init; } = [];

    public IReadOnlyList<PrescriptionResponse> Prescriptions { get; init; } = [];
}
