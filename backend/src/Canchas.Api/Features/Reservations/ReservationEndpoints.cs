using System.Globalization;
using Canchas.Api.Data;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Reservations;

public record PaymentDetail(short Line, DateOnly Date, decimal Amount, short Method, string Notes, bool Voided, string CreatedBy, DateOnly? VoidedOn);
public record ReservationDetail(int Id, DateOnly Date, short CourtId, string CourtName, decimal CourtPrice, string CourtStatus, string StartTime, string EndTime,
    int CustomerId, string CustomerName, string CustomerPhone, string ContactPhone, decimal Price, decimal Paid, decimal Balance, string Status, string PaymentStatus,
    string CancelReason, string Notes, string CreatedBy, DateOnly CreatedOn, string CreatedAtTime, string Flag, IReadOnlyList<PaymentDetail> Payments, string Version);
/// <param name="Line">Null en un pago nuevo.</param>
/// <param name="Date">Null: hoy.</param>
/// <param name="Method">1 efectivo, 2 transferencia, 3 Mercado Pago, 4 otro. Null: efectivo.</param>
public record PaymentInput(short? Line, DateOnly? Date, decimal Amount, short? Method, string? Notes);
/// <param name="Price">Null: el precio por hora de la cancha.</param>
/// <param name="Payments">Pagos nuevos o modificados. Los que no se envían quedan como están.</param>
public record ReservationInput(DateOnly Date, short CourtId, string StartTime, string EndTime, int CustomerId, string? ContactPhone, decimal? Price, string Status, string? CancelReason, string? Notes, IReadOnlyList<PaymentInput>? Payments);
public record ReservationUpdate(ReservationInput Reservation, string Version);
public record ReservationSaved(ReservationDetail Reservation, IReadOnlyList<string> Warnings);
public record CancelInput(string? Reason);
public record Availability(bool Occupied, bool Blocked);

/// <summary>CONV-0003. Legado: TRES001, WRES090, PRES050, PRES051, PRES053, PBLO050.</summary>
public static partial class ReservationEndpoints
{
    const string Occupied = "El horario esta ocupado por otra reserva", Blocked = "La cancha esta bloqueada en ese horario", NoDelete = "No se borra: las reservas se cancelan y los pagos se anulan";

    public static void MapReservations(this IEndpointRouteBuilder api)
    {
        var reservations = api.MapGroup("/reservations").WithTags("Reservations");

        reservations.MapGet("/{id}", (CanchasDb db, int id, CancellationToken ct) => Detail(db, id, ct)).WithName("GetReservation");

        reservations.MapPost("/", async (CanchasDb db, CurrentUser user, ILogger<Reservation> log, ReservationInput input, CancellationToken ct) =>
        {
            ValidateShape(input);
            await db.ReadAsync(async d => { await ValidateData(d, 0, input, null, ct); return 0; }, ct);   // no gastar un número si ya se sabe que se rechaza
            var id = await db.NextNumberAsync("RES", ct: ct);                                             // BR-0094, BR-0055
            await db.WriteAsync(async d =>
            {
                await d.LockSlotsAsync(input.CourtId, Day(input.Date), ct);
                var court = await ValidateData(d, id, input, null, ct);
                var now = DateTime.Now;
                var r = new Reservation { Id = id, PaymentStatus = "N", Flag = "N", CreatedBy = user.Name, CreatedOn = now.Date, CreatedAtTime = now.ToString("HH:mm:ss") };   // BR-0096
                Apply(r, input, input.Price ?? court.Price);                                              // BR-0097
                r.CancelReason = (input.CancelReason ?? "").TrimEnd();
                d.Add(r);
                ApplyPayments(d, r, [], input, user.Name);
                return await d.SaveChangesAsync(ct);
            }, ct);
            return await Saved(db, id, log, ct);
        }).Idempotent().WithName("CreateReservation");

        reservations.MapPut("/{id}", async (CanchasDb db, CurrentUser user, ILogger<Reservation> log, int id, ReservationUpdate update, CancellationToken ct) =>
        {
            var input = update.Reservation;
            ValidateShape(input);
            await db.WriteAsync(async d =>
            {
                await d.LockSlotsAsync(input.CourtId, Day(input.Date), ct);
                var r = await d.LockedReservationAsync(id, ct);
                var payments = await d.Payments.Where(p => p.ReservationId == id).OrderBy(p => p.Line).ToListAsync(ct);
                Versioning.Check(update.Version, VersionOf(r, payments));
                await ValidateData(d, id, input, r, ct);
                var cancelling = input.Status == "C";
                Apply(r, input, input.Price ?? r.Price);
                // BR-0105: WRES090 devuelve 'Sin motivo' si queda vacío.
                r.CancelReason = cancelling && string.IsNullOrWhiteSpace(input.CancelReason) ? "Sin motivo" : (input.CancelReason ?? "").TrimEnd();
                ApplyPayments(d, r, payments, input, user.Name);
                return await d.SaveChangesAsync(ct);
            }, ct);
            return await Saved(db, id, log, ct);
        }).WithName("UpdateReservation");

        reservations.MapPost("/{id}/cancel", async (CanchasDb db, int id, CancelInput input, CancellationToken ct) =>
        {
            new Rules().MaxLength("reason", input.Reason ?? "", 100).Check();
            await db.WriteAsync(async d => { await d.CancelAsync(id, string.IsNullOrWhiteSpace(input.Reason) ? "Sin motivo" : input.Reason.TrimEnd(), ct); return 0; }, ct);
            return await Detail(db, id, ct);
        }).WithName("CancelReservation");

        MapQuick(reservations);
        MapPayments(reservations);
        MapWeekly(reservations);
        MapQueries(reservations);
        MapWizard(reservations);

        // BR-0107
        reservations.MapDelete("/{id}", (int id) => { throw new RuleException("id", NoDelete); }).WithName("DeleteReservation").WithSummary("Siempre se rechaza: las reservas se cancelan.");
        reservations.MapDelete("/{id}/payments/{line}", (int id, short line) => { throw new RuleException("line", NoDelete); }).WithName("DeletePayment").WithSummary("Siempre se rechaza: los pagos se anulan.");

        api.MapGet("/availability", (CanchasDb db, short courtId, DateOnly date, string start, string end, int? reservationId, CancellationToken ct) =>
        {
            new Rules().Error("start", "La hora no es válida", !Booking.IsTime(start)).Error("end", "La hora no es válida", !Booking.IsTime(end)).Error("date", "Falta la fecha", date.Year < 1753).Check();
            return db.ReadAsync(async d => new Availability(await d.OverlapsAsync(reservationId ?? 0, courtId, Day(date), start, end, ct), await d.IsBlockedAsync(courtId, Day(date), start, end, ct)), ct);
        }).WithTags("Reservations").WithName("GetAvailability");
    }

    static DateTime Day(DateOnly date) => date.ToDateTime(TimeOnly.MinValue);

    /// <summary>Reglas que no necesitan la base.</summary>
    static void ValidateShape(ReservationInput r)
    {
        var rules = new Rules();
        bool startOk = Booking.IsTime(r.StartTime), endOk = Booking.IsTime(r.EndTime);
        rules.Error("date", "Falta la fecha", r.Date.Year < 1753)
            .Error("startTime", "La hora no es válida", !startOk).Error("endTime", "La hora no es válida", !endOk)
            .Error("startTime", "Hora de inicio fuera del horario del complejo", startOk && (string.CompareOrdinal(r.StartTime, "08:00") < 0 || string.CompareOrdinal(r.StartTime, "23:30") > 0))   // BR-0100
            .Error("endTime", "La hora de fin debe ser mayor a la de inicio", startOk && endOk && string.CompareOrdinal(r.EndTime, r.StartTime) <= 0)   // BR-0101
            .Range("price", r.Price ?? 0, 0, 9999999.99m).Decimals("price", r.Price ?? 0, 2)
            .Error("status", "Estado incorrecto", r.Status is not ("R" or "S" or "P" or "C" or "U"))
            .MaxLength("contactPhone", r.ContactPhone ?? "", 20).MaxLength("cancelReason", r.CancelReason ?? "", 100).MaxLength("notes", r.Notes ?? "", 200);
        foreach (var (p, i) in (r.Payments ?? []).Select((p, i) => (p, i)))
            rules.Error($"payments[{i}].amount", "El importe del pago debe ser mayor a cero", p.Amount <= 0)   // BR-0106
                .Error($"payments[{i}].amount", "El importe es demasiado alto", p.Amount > 9999999.99m).Decimals($"payments[{i}].amount", p.Amount, 2)
                .Error($"payments[{i}].method", "Medio de pago incorrecto", p.Method is < 1 or > 4)
                .Error($"payments[{i}].date", "La fecha no es válida", p.Date is { Year: < 1753 })
                .MaxLength($"payments[{i}].notes", p.Notes ?? "", 100);
        rules.Check();
    }

    /// <summary>Reglas que dependen de la base. BR-0104: no se controla que la fecha sea futura.</summary>
    static async Task<Court> ValidateData(CanchasDb d, int id, ReservationInput input, Reservation? current, CancellationToken ct)
    {
        if (current?.Status == "C") throw new RuleException("status", "No se puede modificar una reserva cancelada");   // BR-0102
        // NOLOCK como el legado: alcanza con saber que existen, sin esperar a quien los esté editando.
        var court = (await d.Courts.FromSql($"SELECT * FROM CAN001 WITH (NOLOCK) WHERE CanCod = {input.CourtId}").AsNoTracking().ToListAsync(ct)).SingleOrDefault();
        var rules = new Rules().Error("courtId", "La cancha no existe", court is null).Error("customerId", "El cliente no existe", !await d.CustomerExistsAsync(input.CustomerId, ct))
            .Error("courtId", "La cancha esta inactiva", court?.Status == "I" && current is null);   // BR-0099
        if (court is not null && input.Status != "C")   // BR-0103
            rules.Error("startTime", Occupied, await d.OverlapsAsync(id, court.Id, Day(input.Date), input.StartTime, input.EndTime, ct))
                .Error("startTime", Blocked, await d.IsBlockedAsync(court.Id, Day(input.Date), input.StartTime, input.EndTime, ct));
        rules.Check();
        return court!;
    }

    static void Apply(Reservation r, ReservationInput input, decimal price)
    {
        r.Date = Day(input.Date); r.CourtId = input.CourtId; r.StartTime = input.StartTime; r.EndTime = input.EndTime; r.CustomerId = input.CustomerId;
        r.ContactPhone = (input.ContactPhone ?? "").TrimEnd(); r.Status = input.Status; r.Notes = (input.Notes ?? "").TrimEnd();
        r.Price = price; r.Balance = price - r.Paid;   // BR-0098
    }

    static void ApplyPayments(CanchasDb d, Reservation r, List<Payment> current, ReservationInput input, string user)
    {
        var next = current.Count == 0 ? 0 : current.Max(p => p.Line);
        foreach (var (p, i) in (input.Payments ?? []).Select((p, i) => (p, i)))
        {
            var row = p.Line is null ? null : current.SingleOrDefault(c => c.Line == p.Line) ?? throw new RuleException($"payments[{i}].line", "El pago no existe");
            if (row is null)
            {
                row = new Payment { ReservationId = r.Id, Line = checked((short)++next), Voided = "N", CreatedBy = user, VoidedOn = CanchasDb.EmptyDate, Date = DateTime.Today, Method = 1 };
                d.Add(row);
            }
            row.Amount = p.Amount; row.Notes = (p.Notes ?? "").TrimEnd();
            if (p.Date is { } date) row.Date = Day(date);
            if (p.Method is { } method) row.Method = method;
        }
    }

    /// <summary>
    /// BR-0108: el recálculo va en una transacción aparte, después de confirmar la reserva. Si falla, la reserva ya está grabada:
    /// se avisa en vez de responder con un error, que llevaría a cargarla otra vez.
    /// </summary>
    static async Task<ReservationSaved> Saved(CanchasDb db, int id, ILogger log, CancellationToken ct)
    {
        string[] warnings = [];
        try { await db.WriteAsync(async d => { await d.RecalculateAsync(id, ct); return 0; }, CancellationToken.None); }
        catch (Exception e)
        {
            log.LogError(e, "La reserva {Id} se grabó pero no se recalculó", id);
            warnings = ["La reserva se grabó, pero no se pudieron actualizar los saldos y la deuda del cliente."];
        }
        return new(await Detail(db, id, CancellationToken.None), warnings);
    }

    static async Task<ReservationDetail> Detail(CanchasDb db, int id, CancellationToken ct)
    {
        var r = await db.ReadAsync(d => d.Reservations.Include(r => r.Court).Include(r => r.Customer).Include(r => r.Payments.OrderBy(p => p.Line)).SingleOrDefaultAsync(r => r.Id == id, ct), ct)
            ?? throw new NotFoundException("La reserva no existe.");
        return new(r.Id, DateOnly.FromDateTime(r.Date), r.CourtId, r.Court.Name, r.Court.Price, r.Court.Status, r.StartTime, r.EndTime, r.CustomerId, r.Customer.Name, r.Customer.Phone, r.ContactPhone,
            r.Price, r.Paid, r.Balance, r.Status, r.PaymentStatus, r.CancelReason, r.Notes, r.CreatedBy, DateOnly.FromDateTime(r.CreatedOn), r.CreatedAtTime, r.Flag,
            [.. r.Payments.Select(p => new PaymentDetail(p.Line, DateOnly.FromDateTime(p.Date), p.Amount, p.Method, p.Notes, p.Voided == "S", p.CreatedBy, p.VoidedOn == CanchasDb.EmptyDate ? null : DateOnly.FromDateTime(p.VoidedOn)))],
            VersionOf(r, r.Payments));
    }

    // Incluye los pagos: si otro cobró mientras tanto, grabar con el pagado viejo descuadraría el saldo.
    static string VersionOf(Reservation r, IEnumerable<Payment> payments)
    {
        static string N(decimal v) => v.ToString("0.0000", CultureInfo.InvariantCulture);
        return Versioning.Of([r.Date, r.CourtId, r.StartTime, r.EndTime, r.CustomerId, r.ContactPhone, N(r.Price), N(r.Paid), N(r.Balance), r.Status, r.PaymentStatus, r.CancelReason, r.Notes,
            .. payments.OrderBy(p => p.Line).SelectMany(p => new object[] { p.Line, p.Date, N(p.Amount), p.Method, p.Notes, p.Voided })]);
    }
}
