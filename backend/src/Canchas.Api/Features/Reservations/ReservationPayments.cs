using Canchas.Api.Data;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Reservations;

public record ReservationPayments(int ReservationId, decimal Price, decimal Paid, decimal Balance, IReadOnlyList<PaymentDetail> Payments);
public record NewPayment(decimal Amount, short? Method, string? Notes);
public record PaymentBatch(IReadOnlyList<NewPayment> Payments);
/// <param name="Pending">Pagos agregados en la pantalla y sin confirmar: se graban junto con la anulación (BR-0083).</param>
/// <param name="LastLine">Último pago grabado que mostraba la pantalla. Permite anular un pago pendiente, que todavía no tiene un número seguro.</param>
public record VoidInput(IReadOnlyList<NewPayment> Pending, short LastLine);

/// <summary>CONV-0011. Legado: WPAG010, PPAG050, PPAG051. BR-0078: no se controla el estado de la reserva.</summary>
public static partial class ReservationEndpoints
{
    static void MapPayments(RouteGroupBuilder reservations)
    {
        reservations.MapGet("/{id}/payments", (CanchasDb db, int id, CancellationToken ct) => PaymentsOf(db, id, ct)).WithName("GetReservationPayments");

        reservations.MapPost("/{id}/payments", async (CanchasDb db, CurrentUser user, int id, PaymentBatch input, CancellationToken ct) =>
        {
            new Rules().Error("payments", "No hay pagos para confirmar", input.Payments.Count == 0).Check();
            ValidatePayments("payments", input.Payments);
            await db.WriteAsync(async d => { await AddPayments(d, id, input.Payments, user.Name, ct); return 0; }, ct);
            return await PaymentsOf(db, id, ct);
        }).Idempotent().WithName("AddPayments").WithSummary("Confirma juntos los pagos agregados.");

        reservations.MapPost("/{id}/payments/{line}/void", async (CanchasDb db, CurrentUser user, int id, short line, VoidInput input, CancellationToken ct) =>
        {
            ValidatePayments("pending", input.Pending);
            await db.WriteAsync(async d =>
            {
                var last = await AddPayments(d, id, input.Pending, user.Name, ct);
                if (line > input.LastLine && last != input.LastLine)
                    throw new ConflictException("record_changed", "Otro usuario cargó un pago en esta reserva. Vuelva a abrir los pagos.");
                var payment = await d.Payments.SingleOrDefaultAsync(p => p.ReservationId == id && p.Line == line, ct) ?? throw new NotFoundException("El pago no existe.");
                payment.Voided = "S";                                                                                                       // BR-0082
                payment.VoidedOn = DateTime.Today;
                d.Log(user.Name, "PAG051", FormattableString.Invariant($"Anulado el pago {line} de la reserva {id} por {payment.Amount:0.00}"));
                await d.SaveChangesAsync(ct);
                await d.RecalculateAsync(id, ct);
                return 0;
            }, ct);
            return await PaymentsOf(db, id, ct);
        }).Idempotent().WithName("VoidPayment");
    }

    static void ValidatePayments(string list, IReadOnlyList<NewPayment> payments)
    {
        var rules = new Rules();
        foreach (var (p, i) in payments.Select((p, i) => (p, i)))
            rules.Error($"{list}[{i}].amount", "El importe debe ser mayor a cero", p.Amount <= 0)   // BR-0076
                .Error($"{list}[{i}].amount", "El importe es demasiado alto", p.Amount > 9999999.99m).Decimals($"{list}[{i}].amount", p.Amount, 2)
                .Error($"{list}[{i}].method", "Medio de pago incorrecto", p.Method is < 1 or > 4)
                .MaxLength($"{list}[{i}].notes", p.Notes ?? "", 100);
        rules.Check();
    }

    /// <summary>PPAG050 por cada pago, en orden. Devuelve el último número que había antes de agregarlos.</summary>
    static async Task<short> AddPayments(CanchasDb d, int id, IReadOnlyList<NewPayment> payments, string user, CancellationToken ct)
    {
        var r = await d.LockedReservationAsync(id, ct);
        var last = await d.Payments.Where(p => p.ReservationId == id).MaxAsync(p => (short?)p.Line, ct) ?? 0;
        if (payments.Count == 0) return last;
        var line = last;
        foreach (var p in payments)
        {
            d.Add(new Payment { ReservationId = id, Line = checked(++line), Date = DateTime.Today, Amount = p.Amount, Method = p.Method ?? 1, Notes = (p.Notes ?? "").TrimEnd(), Voided = "N", CreatedBy = user, VoidedOn = CanchasDb.EmptyDate });   // BR-0079
            r.Paid += p.Amount;                                                       // BR-0080
        }
        r.Balance = r.Price - r.Paid;
        (r.PaymentStatus, r.Status) = r.Balance <= 0 ? ("T", "P") : ("P", "S");       // también si estaba Cancelada o Cumplida
        await d.SaveChangesAsync(ct);
        var total = payments.Sum(p => p.Amount);
        await d.Customers.Where(c => c.Id == r.CustomerId).ExecuteUpdateAsync(s => s.SetProperty(c => c.Debt, c => c.Debt - total), ct);   // BR-0081
        return last;
    }

    static async Task<ReservationPayments> PaymentsOf(CanchasDb db, int id, CancellationToken ct)
    {
        var r = await Detail(db, id, ct);
        return new(r.Id, r.Price, r.Paid, r.Balance, r.Payments);
    }
}
