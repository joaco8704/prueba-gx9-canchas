using System.Linq.Expressions;
using Canchas.Api.Data;
using Canchas.Api.Features.Reports;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Reservations;

/// <param name="ContactPhone">Teléfono cargado en la reserva.</param>
/// <param name="CustomerPhone">Teléfono de la ficha del cliente.</param>
public record ReservationRow(int Id, DateOnly Date, string StartTime, string EndTime, string CourtName, string CustomerName, string ContactPhone, string CustomerPhone,
    decimal Price, decimal Paid, decimal Balance, string Status, string PaymentStatus);
public record ReportLine(int Id, DateOnly Date, string StartTime, string EndTime, string CourtName, string CustomerName, decimal Price, decimal Balance);
public record ReservationReport(IReadOnlyList<ReportLine> Rows, decimal Price, decimal Balance);
public record CompleteInput(IReadOnlyList<int> Ids);
public record CompleteResult(int Completed);
public record PendingSummary(int Reservations, decimal Balance);

/// <summary>Listas de reservas. CONV-0009 (WRES030, RRES095), CONV-0010 (WRES031, PRES055), CONV-0012 (WPAG020) y la lista del tablero, CONV-0018 (WMEN000).</summary>
public static partial class ReservationEndpoints
{
    record Position(DateTime Date, int Id);
    record TimePosition(string Time, int Id);

    static readonly Expression<Func<Reservation, ReservationRow>> Row = r => new ReservationRow(r.Id, DateOnly.FromDateTime(r.Date), r.StartTime, r.EndTime, r.Court.Name, r.Customer.Name,
        r.ContactPhone, r.Customer.Phone, r.Price, r.Paid, r.Balance, r.Status, r.PaymentStatus);

    static void MapQueries(RouteGroupBuilder reservations)
    {
        reservations.MapGet("/", (CanchasDb db, DateOnly? from, DateOnly? to, short? courtId, int? customerId, string? status, string? cursor, int? limit, CancellationToken ct) =>
        {
            UserReport.CheckPeriod(from, to);
            new Rules().Error("status", "Estado incorrecto", !string.IsNullOrEmpty(status) && status is not ("R" or "S" or "P" or "C" or "U")).Check();
            return db.ReadAsync(d =>
            {
                var q = InPeriod(d.Reservations, from, to);   // BR-0116: todos los filtros son opcionales
                if (courtId is > 0) q = q.Where(r => r.CourtId == courtId);
                if (customerId is > 0) q = q.Where(r => r.CustomerId == customerId);
                if (!string.IsNullOrEmpty(status)) q = q.Where(r => r.Status == status);
                return ByDate(q, cursor, limit, ct);
            }, ct);
        }).WithName("ListReservations");

        reservations.MapGet("/day", (CanchasDb db, DateOnly date, string? cursor, int? limit, CancellationToken ct) =>
        {
            UserReport.CheckPeriod(date, null);
            return db.ReadAsync(d =>
            {
                var day = Day(date);
                var q = d.Reservations.Where(r => r.Date == day && r.Status != "C");
                if (cursor is not null) { var last = Paging.Decode<TimePosition>(cursor); q = q.Where(r => string.Compare(r.StartTime, last.Time) > 0 || (r.StartTime == last.Time && r.Id > last.Id)); }
                return q.OrderBy(r => r.StartTime).ThenBy(r => r.Id).Select(Row).ToPageAsync(limit, r => new TimePosition(r.StartTime, r.Id), ct);
            }, ct);
        }).WithName("ListDayReservations");

        reservations.MapGet("/pending-payment", (CanchasDb db, string? cursor, int? limit, CancellationToken ct) => db.ReadAsync(d => ByDate(Pending(d), cursor, limit, ct), ct)).WithName("ListPendingPayment");

        reservations.MapGet("/pending-payment/summary", (CanchasDb db, CancellationToken ct) => db.ReadAsync(async d =>
            await Pending(d).GroupBy(_ => 1).Select(g => new PendingSummary(g.Count(), g.Sum(r => r.Balance))).SingleOrDefaultAsync(ct) ?? new(0, 0), ct)).WithName("GetPendingPaymentSummary");

        reservations.MapGet("/upcoming", (CanchasDb db, string? cursor, int? limit, CancellationToken ct) => db.ReadAsync(d =>
        {
            var today = DateTime.Today;
            return ByDate(d.Reservations.Where(r => r.Date >= today && r.Status != "C"), cursor, limit, ct);   // BR-0067
        }, ct)).WithName("ListUpcomingReservations");

        // BR-0119: no controla saldo, estado ni que exista; informa cuántas se eligieron, como el legado.
        reservations.MapPost("/complete", (CanchasDb db, CompleteInput input, CancellationToken ct) =>
        {
            new Rules().Error("ids", "Se pueden marcar hasta 1000 reservas por vez", input.Ids.Count > 1000).Check();
            int[] ids = [.. input.Ids.Distinct()];
            return db.WriteAsync(async d =>
            {
                await d.Reservations.Where(r => ids.Contains(r.Id)).ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, "U"), ct);
                return new CompleteResult(ids.Length);
            }, ct);
        }).WithName("CompleteReservations");

        // BR-0138: incluye las canceladas, también en los totales. No se pagina porque es para imprimir.
        reservations.MapGet("/report", (CanchasDb db, DateOnly? from, DateOnly? to, CancellationToken ct) =>
        {
            UserReport.CheckPeriod(from, to);
            return db.ReadAsync(async d =>
            {
                var rows = await InPeriod(d.Reservations, from, to).OrderBy(r => r.Date).ThenBy(r => r.Id)
                    .Select(r => new ReportLine(r.Id, DateOnly.FromDateTime(r.Date), r.StartTime, r.EndTime, r.Court.Name, r.Customer.Name, r.Price, r.Balance)).ToListAsync(ct);
                return new ReservationReport(rows, rows.Sum(r => r.Price), rows.Sum(r => r.Balance));
            }, ct);
        }).WithName("GetReservationReport");
    }

    /// <summary>BR-0084</summary>
    static IQueryable<Reservation> Pending(CanchasDb d) => d.Reservations.Where(r => r.Balance > 0 && r.Status != "C");

    static IQueryable<Reservation> InPeriod(IQueryable<Reservation> q, DateOnly? from, DateOnly? to)
    {
        if (from is { } f) { var day = Day(f); q = q.Where(r => r.Date >= day); }
        if (to is { } t && Day(t) != CanchasDb.EmptyDate) { var day = Day(t); q = q.Where(r => r.Date <= day); }
        return q;
    }

    /// <summary>Por fecha, como el legado, con el número como desempate.</summary>
    static Task<Page<ReservationRow>> ByDate(IQueryable<Reservation> q, string? cursor, int? limit, CancellationToken ct)
    {
        if (cursor is not null) { var last = Paging.Decode<Position>(cursor); q = q.Where(r => r.Date > last.Date || (r.Date == last.Date && r.Id > last.Id)); }
        return q.OrderBy(r => r.Date).ThenBy(r => r.Id).Select(Row).ToPageAsync(limit, r => new Position(Day(r.Date), r.Id), ct);
    }
}
