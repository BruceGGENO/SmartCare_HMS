namespace SmartCare.API.Models.Responses;

public sealed class DoctorListItemResponse
{
    public Guid UserId { get; set; }

    public string DisplayName { get; set; } = string.Empty;
}
