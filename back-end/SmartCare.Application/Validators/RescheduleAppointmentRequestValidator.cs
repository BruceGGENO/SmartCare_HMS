using FluentValidation;
using SmartCare.Application.DTOs.Requests;

namespace SmartCare.Application.Validators;

public sealed class RescheduleAppointmentRequestValidator : AbstractValidator<RescheduleAppointmentRequest>
{
    public RescheduleAppointmentRequestValidator()
    {
        RuleFor(x => x.ScheduledAtUtc)
            .NotEmpty()
            .Must(d => d >= DateTimeOffset.UtcNow.AddMinutes(-5) && d <= DateTimeOffset.UtcNow.AddMonths(6))
            .WithMessage("Rescheduled date must be in the future and within 6 months.");
    }
}
