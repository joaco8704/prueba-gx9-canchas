using System.Net;
using Canchas.Api.Data;
using Canchas.Api.Features.Reservations;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using static System.Net.Http.HttpMethod;

namespace Canchas.Api.Tests;

/// <summary>CONV-0003, sección 9.</summary>
public class ReservationTests(TestApp app) : ApiScenario(app)
{
    const string Url = "/api/v1/reservations";
    const int Client = 900001;
    static readonly DateOnly Day = DateOnly.FromDateTime(DateTime.Today.AddYears(2));   // sin datos de prueba cargados
    static readonly ReservationInput Valid = new(Day, 1, "18:00", "19:00", Client, "099", 1000, "R", null, "Obs", null);
    static readonly DateOnly Today = DateOnly.FromDateTime(DateTime.Today);

    static Task NewClient(decimal debt = 0, DateTime? last = null) => Insert(new Customer { Id = Client, Name = "Cliente reserva", Phone = "R-1", Debt = debt, LastReservationOn = last ?? CanchasDb.EmptyDate, CreatedOn = DateTime.Today });
    static Task<Customer> ClientRow() => Db(d => d.Customers.SingleAsync(c => c.Id == Client));
    static Payment Paid(int id, short line, decimal amount, string voided = "N") => new() { ReservationId = id, Line = line, Amount = amount, Method = 1, Date = DateTime.Today, Voided = voided, VoidedOn = CanchasDb.EmptyDate, CreatedBy = "PRUEBA" };
    static ReservationInput Input(ReservationDetail r) => new(r.Date, r.CourtId, r.StartTime, r.EndTime, r.CustomerId, r.ContactPhone, r.Price, r.Status, r.CancelReason, r.Notes, null);
    async Task<ReservationDetail> Create(ReservationInput input) => (await Ok<ReservationSaved>(Post, Url, input)).Reservation;
    async Task<ReservationDetail> Update(ReservationDetail r, ReservationInput input) => (await Ok<ReservationSaved>(Put, $"{Url}/{r.Id}", new ReservationUpdate(input, r.Version))).Reservation;
    static Task Recalculate(int id) => Db(db => db.WriteAsync(async d => { await d.RecalculateAsync(id, default); return 0; }));

    [Fact]
    public async Task TC01_TC21_Overlap_and_blocks_ignore_slots_that_only_touch()
    {
        await NewClient();
        await Insert(new Block { Id = 900001, CourtId = 2, Date = Day.ToDateTime(default), StartTime = "10:00", EndTime = "12:00", Reason = 1, CreatedBy = "PRUEBA" });
        var r = await Create(Valid);
        async Task<(bool, bool)> Check(short court, string start, string end, string extra = "") { var a = await Get<Availability>($"/api/v1/availability?courtId={court}&date={Day:yyyy-MM-dd}&start={start}&end={end}{extra}"); return (a.Occupied, a.Blocked); }
        Assert.Equal((false, true), await Check(2, "11:00", "13:00"));
        Assert.Equal((false, false), await Check(2, "12:00", "13:00"));
        Assert.Equal((true, false), await Check(1, "18:30", "19:30"));
        Assert.Equal((false, false), await Check(1, "19:00", "20:00"));
        Assert.Equal((false, false), await Check(1, "18:30", "19:30", $"&reservationId={r.Id}"));   // no se pisa a sí misma
        Assert.Equal((false, false), await Check(3, "18:30", "19:30"));
    }

    [Fact]
    public async Task TC02_TC03_Numbers_are_never_reused_even_if_the_operation_is_discarded()
    {
        Assert.Equal(1, await Db(d => d.NextNumberAsync("NUEVO")));
        Assert.Equal(2, await Db(d => d.NextNumberAsync("NUEVO")));
        await NewClient();
        await SetNumber("RES", 900100);
        Assert.Equal(900101, await Db(d => d.NextNumberAsync("RES")));   // tomado y descartado
        Assert.Equal(900102, (await Create(Valid)).Id);
    }

    [Fact]
    public async Task TC04_Log_line_belongs_to_the_callers_transaction()
    {
        var text = Guid.NewGuid().ToString();
        await Db(db => db.WriteAsync(d => { d.Log("jperez", "PRUEBA", text); return d.SaveChangesAsync(); }));
        var line = await Db(d => d.LogEntries.SingleAsync(l => l.Text == text));
        Assert.Equal((DateTime.Today, "jperez", "PRUEBA"), (line.Date, line.User, line.Program));
        Assert.Matches(@"^\d\d:\d\d:\d\d$", line.Time);
        await Assert.ThrowsAsync<InvalidOperationException>(() => Db(db => db.WriteAsync<int>(async d => { d.Log("jperez", "PRUEBA", text + "x"); await d.SaveChangesAsync(); throw new InvalidOperationException(); })));
        Assert.False(await Db(d => d.LogEntries.AnyAsync(l => l.Text == text + "x")));
    }

    [Fact]
    public async Task TC05_TC07_TC20_New_booking_starts_unpaid_and_does_not_change_the_customers_debt()
    {
        await NewClient();
        await SetNumber("RES", 900100);
        var r = await Create(Valid);
        Assert.Equal((900101, "R", "N", 1000m, 0m, 1000m), (r.Id, r.Status, r.PaymentStatus, r.Price, r.Paid, r.Balance));
        Assert.Equal(("maximilian", Today, "N", "099", "Obs"), (r.CreatedBy, r.CreatedOn, r.Flag, r.ContactPhone, r.Notes));
        Assert.Matches(@"^\d\d:\d\d:\d\d$", r.CreatedAtTime);
        var c = await ClientRow();
        Assert.Equal((0m, 0, Day.ToDateTime(default)), (c.Debt, c.ReservationCount, c.LastReservationOn));   // BR-0109
    }

    [Fact]
    public async Task TC08_TC09_Price_defaults_to_one_hour_and_balance_follows_the_price()
    {
        await NewClient();
        var hour = (await Db(d => d.Courts.SingleAsync(c => c.Id == 1))).Price;
        var r = await Create(Valid with { EndTime = "20:00", Price = null });
        Assert.Equal(hour, r.Price);
        r = await Update(r, Input(r) with { Price = 1000, Payments = [new(null, null, 400, null, null)] });
        Assert.Equal((1000m, 400m, 600m), (r.Price, r.Paid, r.Balance));
        r = await Update(r, Input(r) with { Price = 1500 });
        Assert.Equal((1500m, 400m, 1100m), (r.Price, r.Paid, r.Balance));
    }

    [Fact]
    public async Task TC10_Inactive_court_blocks_new_bookings_but_not_changes()
    {
        await NewClient();
        var r = await Create(Valid);
        await Db(d => d.Courts.Where(c => c.Id == 1).ExecuteUpdateAsync(s => s.SetProperty(c => c.Status, "I")));
        await Rejected(Post, Url, Valid with { StartTime = "20:00", EndTime = "21:00" }, "La cancha esta inactiva");
        Assert.Equal("Otra", (await Update(r, Input(r) with { Notes = "Otra" })).Notes);
    }

    [Theory]
    [InlineData("07:59", false)] [InlineData("08:00", true)] [InlineData("23:30", true)] [InlineData("23:31", false)]
    public async Task TC11_Start_must_be_inside_opening_hours(string start, bool accepted)
    {
        await NewClient();
        if (accepted) Assert.Equal((start, "24:00"), ((await Create(Valid with { StartTime = start, EndTime = "24:00" })) is var r ? (r.StartTime, r.EndTime) : default));
        else await Rejected(Post, Url, Valid with { StartTime = start, EndTime = "24:00" }, "Hora de inicio fuera del horario del complejo");
    }

    [Fact]
    public async Task TC12_TC14_TC15_Invalid_slots_are_rejected_and_past_dates_are_allowed()
    {
        await NewClient();
        await SetNumber("RES", 900100);
        await Insert(new Block { Id = 900001, CourtId = 2, Date = Day.ToDateTime(default), StartTime = "10:00", EndTime = "12:00", Reason = 1, CreatedBy = "PRUEBA" });
        await Create(Valid);
        await Rejected(Post, Url, Valid with { EndTime = "18:00" }, "La hora de fin debe ser mayor a la de inicio");
        await Rejected(Post, Url, Valid with { StartTime = "18:30", EndTime = "19:30" }, "El horario esta ocupado por otra reserva");
        await Rejected(Post, Url, Valid with { CourtId = 2, StartTime = "11:00", EndTime = "13:00" }, "La cancha esta bloqueada en ese horario");
        await Rejected(Post, Url, Valid with { StartTime = "8:00" }, "La hora no es válida");
        await Rejected(Post, Url, Valid with { CourtId = 999, CustomerId = 999999 }, "El cliente no existe");
        Assert.Equal(900101, (await Db(d => d.Numerators.SingleAsync(n => n.Code == "RES"))).LastNumber);   // los rechazos no gastan números
        var past = Today.AddYears(-3);
        Assert.Equal(past, (await Create(Valid with { Date = past })).Date);
    }

    [Fact]
    public async Task TC13_TC16_TC25_Cancelling_asks_a_reason_keeps_payments_and_lowers_the_debt()
    {
        await NewClient(debt: 600);
        await Insert(Booking(900001, 1, Client, 1000, 730, "S", "P", 400), Booking(900002, 2, Client, 1000, 730));
        await Insert(Paid(900001, 1, 400));
        var r = await Get<ReservationDetail>(Url + "/900001");
        r = await Update(r, Input(r) with { Status = "C" });
        Assert.Equal(("C", "Sin motivo", 0m, 400m), (r.Status, r.CancelReason, r.Balance, r.Paid));
        Assert.Single(r.Payments);
        Assert.Equal(0, (await ClientRow()).Debt);
        await Rejected(Put, $"{Url}/900001", new ReservationUpdate(Input(r) with { Notes = "x" }, r.Version), "No se puede modificar una reserva cancelada");

        await Db(d => d.Customers.Where(c => c.Id == Client).ExecuteUpdateAsync(s => s.SetProperty(c => c.Debt, 1000)));
        var direct = await Ok<ReservationDetail>(Post, $"{Url}/900002/cancel", new CancelInput("Lluvia"));
        Assert.Equal(("C", "Lluvia", 0m), (direct.Status, direct.CancelReason, direct.Balance));
        Assert.Equal(0, (await ClientRow()).Debt);

        // El horario de una cancelada queda libre.
        await Create(Valid with { Date = r.Date, StartTime = r.StartTime, EndTime = r.EndTime });
    }

    [Fact]
    public async Task TC17_TC18_Payments_need_an_amount_default_to_today_in_cash_and_are_not_deleted()
    {
        await NewClient();
        var r = await Create(Valid);
        await Rejected(Put, $"{Url}/{r.Id}", new ReservationUpdate(Input(r) with { Payments = [new(null, null, 0, null, null)] }, r.Version), "El importe del pago debe ser mayor a cero");
        r = await Update(r, Input(r) with { Payments = [new(null, null, 300, null, null)] });
        var p = Assert.Single(r.Payments);
        Assert.Equal(((short)1, Today, (short)1, 300m, false, "maximilian", (DateOnly?)null), (p.Line, p.Date, p.Method, p.Amount, p.Voided, p.CreatedBy, p.VoidedOn));
        Assert.Equal(("S", "P", 700m), (r.Status, r.PaymentStatus, r.Balance));
        r = await Update(r, Input(r) with { Payments = [new(1, null, 500, 2, "Corregido"), new(null, null, 500, 3, null)] });
        Assert.Equal([(1, 500), (2, 500)], r.Payments.Select(x => ((int)x.Line, (int)x.Amount)));
        Assert.Equal(("P", "T", 0m), (r.Status, r.PaymentStatus, r.Balance));
        await Rejected(Delete, $"{Url}/{r.Id}", null, "No se borra: las reservas se cancelan y los pagos se anulan");
        await Rejected(Delete, $"{Url}/{r.Id}/payments/1", null, "No se borra: las reservas se cancelan y los pagos se anulan");
    }

    [Fact]
    public async Task TC19_If_the_recalculation_fails_the_booking_stays_saved_and_the_user_is_told()
    {
        await NewClient(debt: 50);
        await using var legacy = new SqlConnection(TestApp.ConnectionString);
        await legacy.OpenAsync();
        await using var open = (SqlTransaction)await legacy.BeginTransactionAsync();   // GeneXus tiene tomado al cliente
        await using (var c = new SqlCommand($"SELECT CliCod FROM CLI001 WITH (UPDLOCK) WHERE CliCod = {Client}", legacy, open)) await c.ExecuteScalarAsync();
        var saved = await Ok<ReservationSaved>(Post, Url, Valid with { Payments = [new(null, null, 400, null, null)] });
        await open.RollbackAsync();
        Assert.Contains("La reserva se grabó", Assert.Single(saved.Warnings));
        Assert.Equal((1000m, 0m, "R"), (saved.Reservation.Balance, saved.Reservation.Paid, saved.Reservation.Status));
        Assert.Single(saved.Reservation.Payments);
        Assert.Equal(50, (await ClientRow()).Debt);
    }

    [Fact]
    public async Task TC22_TC24_Recalculation_ignores_voided_payments_and_adjusts_debt_by_the_difference()
    {
        await NewClient(debt: 1000, last: DateTime.Today.AddYears(-1));
        await Insert(Booking(900001, 1, Client, 1000, 730));   // saldo guardado 1000
        await Insert(Paid(900001, 1, 400), Paid(900001, 2, 100, "S"));
        await Recalculate(900001);
        var r = await Get<ReservationDetail>(Url + "/900001");
        Assert.Equal((400m, 600m, "S", "P"), (r.Paid, r.Balance, r.Status, r.PaymentStatus));
        Assert.Equal((600m, DateTime.Today.AddDays(730)), (await ClientRow()) is var c ? (c.Debt, c.LastReservationOn) : default);
        await Recalculate(900001);
        Assert.Equal(600, (await ClientRow()).Debt);   // repetirlo no cambia nada
    }

    [Theory]
    [InlineData("R", 0, "R", "N")] [InlineData("R", 400, "S", "P")] [InlineData("S", 1000, "P", "T")] [InlineData("U", 400, "U", "P")] [InlineData("P", 0, "R", "N")]
    public async Task TC23_Status_follows_the_payments_except_fulfilled(string status, int paid, string expected, string payment)
    {
        await NewClient();
        await Insert(Booking(900001, 1, Client, 1000, 730, status));
        if (paid > 0) await Insert(Paid(900001, 1, paid));
        await Recalculate(900001);
        var r = await Get<ReservationDetail>(Url + "/900001");
        Assert.Equal((expected, payment, 1000m - paid), (r.Status, r.PaymentStatus, r.Balance));
    }

    [Fact]
    public async Task Simultaneous_bookings_for_the_same_slot_save_only_one()
    {
        await NewClient();
        var results = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => Send(Post, Url, Valid)));
        Assert.Single(results, r => r.IsSuccessStatusCode);
        Assert.All(results.Where(r => !r.IsSuccessStatusCode), r => Assert.Equal(HttpStatusCode.UnprocessableEntity, r.StatusCode));
        Assert.Equal(1, await Db(d => d.Reservations.CountAsync(r => r.CustomerId == Client)));
    }

    [Fact]
    public async Task A_payment_taken_meanwhile_prevents_overwriting_the_booking()
    {
        await NewClient();
        var r = await Create(Valid);
        await Insert(Paid(r.Id, 1, 400));
        await Recalculate(r.Id);   // cobro hecho desde GeneXus
        await Rejected(Put, $"{Url}/{r.Id}", new ReservationUpdate(Input(r) with { Notes = "x" }, r.Version), "Otro usuario modificó este dato", HttpStatusCode.Conflict);
    }
}
