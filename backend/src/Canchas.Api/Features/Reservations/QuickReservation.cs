using Canchas.Api.Data;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Reservations;

/// <param name="Price">Null o 0: el precio por hora de la cancha.</param>
/// <param name="Method">Medio de pago de la seña. Null: efectivo.</param>
public record QuickInput(DateOnly Date, short CourtId, string StartTime, string EndTime, int CustomerId, string? ContactPhone, decimal? Price, decimal? Deposit, short? Method, string? Notes);

/// <summary>CONV-0006. Legado: WRES010.</summary>
public static partial class ReservationEndpoints
{
    static void MapQuick(RouteGroupBuilder reservations) =>
        reservations.MapPost("/quick", async (CanchasDb db, CurrentUser user, QuickInput input, CancellationToken ct) =>
        {
            bool startOk = Booking.IsTime(input.StartTime), endOk = Booking.IsTime(input.EndTime);
            // BR-0111: no se controla cancha inactiva, fecha pasada ni horario del complejo.
            new Rules().Error("customerId", "Falta el cliente", input.CustomerId == 0)
                .Error("date", "Falta la fecha", input.Date.Year < 1753)
                .Error("startTime", "La hora no es válida", !startOk).Error("endTime", "La hora no es válida", !endOk)
                .Error("endTime", "La hora hasta debe ser mayor", startOk && endOk && string.CompareOrdinal(input.EndTime, input.StartTime) <= 0)
                .Range("price", input.Price ?? 0, 0, 9999999.99m).Decimals("price", input.Price ?? 0, 2)
                .Range("deposit", input.Deposit ?? 0, 0, 9999999.99m).Decimals("deposit", input.Deposit ?? 0, 2)
                .Error("method", "Medio de pago incorrecto", input.Method is < 1 or > 4)
                .MaxLength("contactPhone", input.ContactPhone ?? "", 20).MaxLength("notes", input.Notes ?? "", 200)
                .Check();
            await db.ReadAsync(async d => { await CheckQuick(d, input, ct); return 0; }, ct);   // no gastar un número si ya se sabe que se rechaza
            var id = await db.NextNumberAsync("RES", ct: ct);
            await db.WriteAsync(async d =>
            {
                await d.LockSlotsAsync(input.CourtId, Day(input.Date), ct);
                await CheckQuick(d, input, ct);
                var price = input.Price is > 0 and var p ? p : (await d.Courts.AsNoTracking().SingleAsync(c => c.Id == input.CourtId, ct)).Price;   // BR-0112
                await d.AddWithDepositAsync(new Reservation
                {
                    Id = id, Date = Day(input.Date), CourtId = input.CourtId, StartTime = input.StartTime, EndTime = input.EndTime, CustomerId = input.CustomerId,
                    ContactPhone = (input.ContactPhone ?? "").TrimEnd(), Price = price, Notes = (input.Notes ?? "").TrimEnd(),
                }, input.Deposit ?? 0, input.Method ?? 1, user.Name, ct);
                return 0;
            }, ct);
            return await Detail(db, id, ct);
        }).Idempotent().WithName("CreateQuickReservation");

    /// <summary>BR-0110, con los mensajes de la pantalla rápida.</summary>
    static async Task CheckQuick(CanchasDb d, QuickInput input, CancellationToken ct) =>
        new Rules().Error("courtId", "La cancha no existe", !await d.CourtExistsAsync(input.CourtId, ct))
            .Error("customerId", "El cliente no existe", !await d.CustomerExistsAsync(input.CustomerId, ct))
            .Error("startTime", "El horario esta ocupado", await d.OverlapsAsync(0, input.CourtId, Day(input.Date), input.StartTime, input.EndTime, ct))
            .Error("startTime", Blocked, await d.IsBlockedAsync(input.CourtId, Day(input.Date), input.StartTime, input.EndTime, ct))
            .Check();
}
