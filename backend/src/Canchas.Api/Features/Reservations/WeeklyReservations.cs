using Canchas.Api.Data;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Reservations;

public record GeneratedReservation(int Id, DateOnly Date);
/// <param name="Generated">En orden de fecha: la pantalla abre la última.</param>
/// <param name="Occupied">Semanas que no se generaron porque el horario ya estaba tomado.</param>
public record WeeklyResult(IReadOnlyList<GeneratedReservation> Generated, IReadOnlyList<DateOnly> Occupied);
public record Receipt(int Id, DateOnly Date, string StartTime, string EndTime, string CourtName, string CustomerName, string ContactPhone, decimal Price, decimal Paid, decimal Balance, IReadOnlyList<PaymentDetail> Payments);

/// <summary>CONV-0008. Legado: WRES020, PRES070, RRES091.</summary>
public static partial class ReservationEndpoints
{
    static void MapWeekly(RouteGroupBuilder reservations)
    {
        reservations.MapPost("/{id}/weekly", async (CanchasDb db, CurrentUser user, int id, CancellationToken ct) =>
        {
            var source = await db.ReadAsync(d => d.Reservations.SingleOrDefaultAsync(r => r.Id == id, ct), ct) ?? throw new NotFoundException("La reserva no existe.");
            DateTime[] weeks = [.. Enumerable.Range(1, 4).Select(i => source.Date.AddDays(7 * i))];
            // BR-0135: no controla bloqueos ni cancha inactiva, y no toca al cliente.
            Task<bool> Taken(CanchasDb d, DateTime date) => d.OverlapsAsync(0, source.CourtId, date, source.StartTime, source.EndTime, ct);

            var free = await db.ReadAsync(async d => { var n = 0; foreach (var w in weeks) if (!await Taken(d, w)) n++; return n; }, ct);
            var number = free == 0 ? 0 : await db.NextNumberAsync("RES", free, ct);
            var last = number + free - 1;
            return await db.WriteAsync(async d =>
            {
                List<GeneratedReservation> generated = [];
                List<DateOnly> occupied = [];
                foreach (var date in weeks)
                {
                    await d.LockSlotsAsync(source.CourtId, date, ct);
                    // Si justo se liberó un turno no hay número tomado para él: queda como ocupado.
                    if (number > last || free == 0 || await Taken(d, date)) { occupied.Add(DateOnly.FromDateTime(date)); continue; }   // BR-0134
                    var now = DateTime.Now;
                    d.Add(new Reservation   // BR-0133
                    {
                        Id = number, Date = date, CourtId = source.CourtId, CustomerId = source.CustomerId, StartTime = source.StartTime, EndTime = source.EndTime, ContactPhone = source.ContactPhone,
                        Price = source.Price, Balance = source.Price, Status = "R", PaymentStatus = "N", Notes = $"Turno fijo generado desde la reserva {id}", Flag = "F",
                        CreatedBy = user.Name, CreatedOn = now.Date, CreatedAtTime = now.ToString("HH:mm:ss"),
                    });
                    generated.Add(new(number++, DateOnly.FromDateTime(date)));
                }
                await d.SaveChangesAsync(ct);
                return new WeeklyResult(generated, occupied);
            }, ct);
        }).Idempotent().WithName("CreateWeeklyReservations");

        reservations.MapGet("/{id}/receipt", async (CanchasDb db, int id, CancellationToken ct) =>
        {
            var r = await Detail(db, id, ct);
            return new Receipt(r.Id, r.Date, r.StartTime, r.EndTime, r.CourtName, r.CustomerName, r.ContactPhone, r.Price, r.Paid, r.Balance, r.Payments);   // BR-0137: incluye los anulados
        }).WithName("GetReceipt");
    }
}
