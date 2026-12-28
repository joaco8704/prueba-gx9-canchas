using Canchas.Api.Data;
using Canchas.Api.Features.Calendar;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Reservations;

public record WizardSlot(string Time, bool Free);
/// <param name="Deposit">Seña sugerida.</param>
public record WizardPrice(decimal Price, decimal Deposit);
/// <param name="DurationMinutes">La hora de fin sale de acá y puede pasar de las 24:00.</param>
/// <param name="Method">Medio de pago de la seña.</param>
public record WizardInput(DateOnly Date, short CourtId, string StartTime, int DurationMinutes, int CustomerId, decimal Price, decimal Deposit, short Method);
/// <param name="Id">Número ya tomado para la reserva. Si no se confirma, queda sin usar.</param>
public record WizardSummary(int Id, DateOnly Date, string StartTime, string EndTime, string CourtName, string CustomerName, decimal Balance);
public record WizardConfirmation(int Id, WizardInput Reservation);

/// <summary>CONV-0007. Legado: WRES101 a WRES104.</summary>
public static partial class ReservationEndpoints
{
    static void MapWizard(RouteGroupBuilder reservations)
    {
        var wizard = reservations.MapGroup("/wizard");

        wizard.MapGet("/slots", (CanchasDb db, short courtId, DateOnly date, CancellationToken ct) =>
        {
            CheckFirstStep(courtId, date);
            return db.ReadAsync(async d =>
            {
                var agenda = await Agenda.LoadAsync(d, date, date, courtId, ct);
                return CalendarEndpoints.Times.Select(t => new WizardSlot(t, agenda.At(courtId, date, t).State is "L" or "C")).ToList();
            }, ct);
        }).WithName("GetWizardSlots");

        wizard.MapGet("/price", (CanchasDb db, short courtId, CancellationToken ct) => db.ReadAsync(async d =>
        {
            var price = await d.Courts.Where(c => c.Id == courtId).Select(c => (decimal?)c.Price).SingleOrDefaultAsync(ct) ?? throw new NotFoundException("La cancha no existe.");
            var percent = await d.Parameters.Where(p => p.Id == 1).Select(p => (decimal?)p.DepositPercent).SingleOrDefaultAsync(ct) ?? 0;
            return new WizardPrice(price, Math.Round(price * percent / 100, 0, MidpointRounding.AwayFromZero));   // BR-0142
        }, ct)).WithName("GetWizardPrice");

        // Paso 3. BR-0143: no vuelve a mirar si el turno sigue libre.
        wizard.MapPost("/prepare", async (CanchasDb db, WizardInput input, CancellationToken ct) =>
        {
            CheckFirstStep(input.CourtId, input.Date);
            var (court, customer) = await db.ReadAsync(d => CheckWizard(d, input, ct), ct);
            var id = await db.NextNumberAsync("RES", ct: ct);
            return new WizardSummary(id, input.Date, input.StartTime, EndTime(input), court, customer, input.Price - input.Deposit);
        }).Idempotent().WithName("PrepareWizardReservation").WithSummary("Toma el número de la reserva, sin grabarla.");

        // Paso 4. BR-0141 y BR-0143: no controla superposición ni bloqueos.
        wizard.MapPost("/confirm", async (CanchasDb db, CurrentUser user, WizardConfirmation confirmation, CancellationToken ct) =>
        {
            var (id, input) = confirmation;
            await db.WriteAsync(async d =>
            {
                await CheckWizard(d, input, ct);
                await d.AppLockAsync($"canchas:reserva:{id}", ct);
                var last = await d.Numerators.AsNoTracking().Where(n => n.Code == "RES").Select(n => n.LastNumber).SingleOrDefaultAsync(ct);
                if (id < 1 || id > last) throw new RuleException("id", "El número de reserva no fue asignado");
                if (await d.Reservations.AnyAsync(r => r.Id == id, ct)) throw new ConflictException("reservation_exists", $"La reserva {id} ya está grabada.");
                await d.AddWithDepositAsync(new Reservation
                {
                    Id = id, Date = Day(input.Date), CourtId = input.CourtId, StartTime = input.StartTime, EndTime = EndTime(input), CustomerId = input.CustomerId, Price = input.Price, Notes = "Asistente",
                }, input.Deposit, input.Method, user.Name, ct);
                return 0;
            }, ct);
            return await Detail(db, id, ct);
        }).Idempotent().WithName("ConfirmWizardReservation");
    }

    /// <summary>BR-0139</summary>
    static void CheckFirstStep(short courtId, DateOnly date) => new Rules().Error("date", "Elija una cancha y una fecha valida", courtId == 0 || Day(date) < DateTime.Today).Check();

    static async Task<(string Court, string Customer)> CheckWizard(CanchasDb d, WizardInput input, CancellationToken ct)
    {
        new Rules().Error("customerId", "Elija un turno libre y un cliente", input.CustomerId == 0 || !Booking.IsTime(input.StartTime))   // BR-0140
            .Error("date", "Falta la fecha", input.Date.Year < 1753)
            .Error("durationMinutes", "La duración debe estar entre 0 y 4500 minutos", input.DurationMinutes is < 0 or > 4500)   // hasta 99:00, para que entre en HH:MM
            .Range("price", input.Price, 0, 9999999.99m).Decimals("price", input.Price, 2).Range("deposit", input.Deposit, 0, 9999999.99m).Decimals("deposit", input.Deposit, 2)
            .Error("method", "Medio de pago incorrecto", input.Method is < 1 or > 4).Check();
        // NOLOCK como el legado: alcanza con saber que existen, sin esperar a quien los esté editando.
        var court = await d.Database.SqlQuery<string>($"SELECT RTRIM(CanNom) AS Value FROM CAN001 WITH (NOLOCK) WHERE CanCod = {input.CourtId}").ToListAsync(ct);
        var customer = await d.Database.SqlQuery<string>($"SELECT RTRIM(CliNom) AS Value FROM CLI001 WITH (NOLOCK) WHERE CliCod = {input.CustomerId}").ToListAsync(ct);
        new Rules().Error("courtId", "La cancha no existe", court.Count == 0).Error("customerId", "El cliente no existe", customer.Count == 0).Check();
        return (court[0], customer[0]);
    }

    /// <summary>PCOM052 y PCOM053: una reserva de las 23:00 con 120 minutos termina a las 25:00 (BR-0141).</summary>
    static string EndTime(WizardInput input)
    {
        var minutes = int.Parse(input.StartTime[..2]) * 60 + int.Parse(input.StartTime[3..]) + input.DurationMinutes;
        return $"{minutes / 60:00}:{minutes % 60:00}";
    }
}
