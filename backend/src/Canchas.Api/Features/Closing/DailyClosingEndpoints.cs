using Canchas.Api.Data;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Closing;

public record PendingRow(int Id, DateOnly Date, string StartTime, string CustomerName, string CourtName, decimal Balance);
public record ClosingSummary(int WithoutBalance, int WithBalance);
public enum ClosingDecision { Fulfilled, NoShow, Leave }
public record ClosingChoice(int ReservationId, ClosingDecision Decision);
/// <param name="Decisions">Las reservas con saldo que no figuran quedan como están, igual que al cerrar la ventana del legado.</param>
public record ClosingInput(IReadOnlyList<ClosingChoice> Decisions);
public record ClosingResult(int Processed);

/// <summary>CONV-0014. Legado: PRES060, WRES061.</summary>
public static class DailyClosingEndpoints
{
    record Position(DateTime Date, int Id);

    public static void MapDailyClosing(this IEndpointRouteBuilder api)
    {
        var closing = api.MapGroup("/daily-closing").WithTags("DailyClosing");

        closing.MapGet("/pending", (CanchasDb db, string? cursor, int? limit, CancellationToken ct) => db.ReadAsync(d =>
        {
            var q = Open(d.Reservations).Where(r => r.Balance > 0);
            if (cursor is not null) { var last = Paging.Decode<Position>(cursor); q = q.Where(r => r.Date > last.Date || (r.Date == last.Date && r.Id > last.Id)); }
            return q.OrderBy(r => r.Date).ThenBy(r => r.Id).Select(r => new PendingRow(r.Id, DateOnly.FromDateTime(r.Date), r.StartTime, r.Customer.Name, r.Court.Name, r.Balance))
                .ToPageAsync(limit, r => new Position(r.Date.ToDateTime(TimeOnly.MinValue), r.Id), ct);
        }, ct)).WithName("ListClosingPending");

        closing.MapGet("/summary", (CanchasDb db, CancellationToken ct) => db.ReadAsync(async d =>
            new ClosingSummary(await Open(d.Reservations).CountAsync(r => r.Balance <= 0, ct), await Open(d.Reservations).CountAsync(r => r.Balance > 0, ct)), ct)).WithName("GetClosingSummary");

        closing.MapPost("/", (CanchasDb db, CurrentUser user, ClosingInput input, CancellationToken ct) =>
        {
            var decisions = new Dictionary<int, ClosingDecision>();
            foreach (var c in input.Decisions) decisions[c.ReservationId] = c.Decision;
            return db.WriteAsync(async d =>
            {
                var rows = await Open(d.Reservations.FromSql($"SELECT * FROM RES001 WITH (UPDLOCK)")).OrderBy(r => r.Date).ThenBy(r => r.Id).ToListAsync(ct);
                foreach (var r in rows)
                {
                    // BR-0129 y BR-0130. Ninguna rama recalcula saldo ni deuda (BR-0131).
                    var decision = r.Balance > 0 ? decisions.GetValueOrDefault(r.Id, ClosingDecision.Leave) : ClosingDecision.Fulfilled;
                    if (decision == ClosingDecision.Fulfilled) r.Status = "U";
                    if (decision == ClosingDecision.NoShow) { r.Status = "C"; r.CancelReason = "No se presento"; }
                    d.Log(user.Name, "RES060", $"Reserva {r.Id} procesada en el cierre diario");   // BR-0132
                }
                await d.SaveChangesAsync(ct);
                return new ClosingResult(rows.Count);
            }, ct);
        }).Idempotent().WithName("RunDailyClosing");
    }

    /// <summary>Reservas anteriores a hoy que siguen Reservadas, con Seña o Pagadas.</summary>
    static IQueryable<Reservation> Open(IQueryable<Reservation> reservations)
    {
        var today = DateTime.Today;
        return reservations.Where(r => r.Date < today && (r.Status == "R" || r.Status == "S" || r.Status == "P"));
    }
}
