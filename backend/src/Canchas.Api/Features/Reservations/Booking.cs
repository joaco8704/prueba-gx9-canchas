using System.Text.RegularExpressions;
using Canchas.Api.Data;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Reservations;

/// <summary>Procesos compartidos de reservas: PRES050, PBLO050, PRES051 y PRES053. Se usan dentro de ReadAsync o WriteAsync.</summary>
public static partial class Booking
{
    [GeneratedRegex(@"^(([01]\d|2[0-3]):[0-5]\d|24:00)$")]
    private static partial Regex Time();

    public static bool IsTime(string? value) => Time().IsMatch(value ?? "");

    // NOLOCK como el legado: alcanza con saber que existen, sin esperar a quien los esté editando.
    public static async Task<bool> CourtExistsAsync(this CanchasDb d, short id, CancellationToken ct) =>
        (await d.Database.SqlQuery<short>($"SELECT CanCod AS Value FROM CAN001 WITH (NOLOCK) WHERE CanCod = {id}").ToListAsync(ct)).Count > 0;

    public static async Task<bool> CustomerExistsAsync(this CanchasDb d, int id, CancellationToken ct) =>
        (await d.Database.SqlQuery<int>($"SELECT CliCod AS Value FROM CLI001 WITH (NOLOCK) WHERE CliCod = {id}").ToListAsync(ct)).Count > 0;

    /// <summary>PRES050. Otra reserva no cancelada de la misma cancha y fecha cuyo horario se cruza; que una termine cuando empieza la otra no cuenta (BR-0120).</summary>
    public static async Task<bool> OverlapsAsync(this CanchasDb d, int reservation, short court, DateTime date, string start, string end, CancellationToken ct) =>
        // NOLOCK como el legado: ve la reserva que otro está grabando y no se queda esperándolo.
        (await d.Database.SqlQuery<int>($"SELECT TOP 1 ResNro AS Value FROM RES001 WITH (NOLOCK) WHERE ResFec = {date} AND CanCod = {court} AND ResNro <> {reservation} AND ResEst <> 'C' AND ResHorIni < {end} AND ResHorFin > {start}").ToListAsync(ct)).Count > 0;

    /// <summary>PBLO050. Bloqueo de la misma cancha y fecha cuyo horario se cruza (BR-0010).</summary>
    public static async Task<bool> IsBlockedAsync(this CanchasDb d, short court, DateTime date, string start, string end, CancellationToken ct) =>
        (await d.Database.SqlQuery<int>($"SELECT TOP 1 BloNro AS Value FROM BLO001 WITH (NOLOCK) WHERE BloFec = {date} AND CanCod = {court} AND BloHorDes < {end} AND BloHorHas > {start}").ToListAsync(ct)).Count > 0;

    /// <summary>Ordena entre sí las altas web de una cancha y un día, para que dos simultáneas no tomen el mismo horario.</summary>
    public static Task LockSlotsAsync(this CanchasDb d, short court, DateTime date, CancellationToken ct) =>
        d.AppLockAsync($"canchas:turnos:{court}:{date:yyyyMMdd}", ct);

    public static async Task<Reservation> LockedReservationAsync(this CanchasDb d, int id, CancellationToken ct) =>
        await d.Reservations.FromSql($"SELECT * FROM RES001 WITH (UPDLOCK) WHERE ResNro = {id}").SingleOrDefaultAsync(ct) ?? throw new NotFoundException("La reserva no existe.");

    /// <summary>PRES051: recalcula pagado, saldo y estados, y ajusta la deuda del cliente por la diferencia contra el saldo ya grabado.</summary>
    public static async Task RecalculateAsync(this CanchasDb d, int id, CancellationToken ct)
    {
        var paid = await d.Payments.Where(p => p.ReservationId == id && p.Voided == "N").SumAsync(p => p.Amount, ct);
        var r = await d.LockedReservationAsync(id, ct);
        var previous = r.Balance;
        r.Paid = paid;
        r.Balance = r.Status == "C" ? 0 : r.Price - paid;                                     // BR-0121
        r.PaymentStatus = paid == 0 ? "N" : paid < r.Price ? "P" : "T";
        if (r.Status is not ("C" or "U")) r.Status = paid == 0 ? "R" : paid < r.Price ? "S" : "P";   // BR-0122

        var customer = await d.Customers.FromSql($"SELECT * FROM CLI001 WITH (UPDLOCK) WHERE CliCod = {r.CustomerId}").SingleAsync(ct);
        customer.Debt += r.Balance - previous;                                                // BR-0123, BR-0109
        if (customer.LastReservationOn < r.Date) customer.LastReservationOn = r.Date;
        await d.SaveChangesAsync(ct);
    }

    /// <summary>
    /// PRES054: alta con seña, sin validar nada (BR-0126). La usan la reserva rápida y el asistente. A diferencia de la pantalla
    /// de reservas, suma la deuda y la cantidad, y pisa la última reserva aunque la fecha sea anterior (BR-0128).
    /// </summary>
    public static async Task AddWithDepositAsync(this CanchasDb d, Reservation r, decimal deposit, short method, string user, CancellationToken ct)
    {
        var now = DateTime.Now;
        r.Paid = deposit; r.Balance = r.Price - deposit; r.Flag = "N"; r.CreatedBy = user; r.CreatedOn = now.Date; r.CreatedAtTime = now.ToString("HH:mm:ss");
        (r.Status, r.PaymentStatus) = deposit > 0 ? ("S", "P") : ("R", "N");   // BR-0127: aunque la seña cubra el total
        d.Add(r);
        if (deposit > 0) d.Add(new Payment { ReservationId = r.Id, Line = 1, Date = now.Date, Amount = deposit, Method = method, Notes = "Seña", Voided = "N", CreatedBy = user, VoidedOn = CanchasDb.EmptyDate });
        await d.SaveChangesAsync(ct);
        await d.Customers.Where(c => c.Id == r.CustomerId).ExecuteUpdateAsync(s => s.SetProperty(c => c.Debt, c => c.Debt + r.Balance)
            .SetProperty(c => c.ReservationCount, c => c.ReservationCount + 1).SetProperty(c => c.LastReservationOn, r.Date), ct);
    }

    /// <summary>PRES053: cancela y recalcula en la misma transacción. Los pagos se conservan (BR-0125).</summary>
    public static async Task CancelAsync(this CanchasDb d, int id, string reason, CancellationToken ct)
    {
        var r = await d.LockedReservationAsync(id, ct);
        r.Status = "C";
        r.CancelReason = reason;
        await d.SaveChangesAsync(ct);
        await d.RecalculateAsync(id, ct);
    }
}
