using System.Net;
using Canchas.Api.Data;
using Canchas.Api.Features.Reservations;
using Microsoft.EntityFrameworkCore;
using static System.Net.Http.HttpMethod;

namespace Canchas.Api.Tests;

/// <summary>CONV-0007, sección 9.</summary>
public class WizardTests(TestApp app) : ApiScenario(app)
{
    const string Url = "/api/v1/reservations/wizard";
    const int Client = 900001;
    static readonly DateTime Day = DateTime.Today.AddYears(2);
    static readonly WizardInput Valid = new(DateOnly.FromDateTime(Day), 1, "18:00", 60, Client, 1000, 300, 1);
    static async Task Scenario()
    {
        await Insert(new Customer { Id = Client, Name = "Cliente asistente", Phone = "W-1", LastReservationOn = CanchasDb.EmptyDate, CreatedOn = DateTime.Today });
        await SetNumber("RES", 900100);
    }
    static Reservation Other(int id, string start, string end, string status = "R") { var r = Booking(id, 1, Client, 1000, 0, status); r.Date = Day; r.StartTime = start; r.EndTime = end; return r; }
    async Task<ReservationDetail> Confirm(WizardInput input) => await Ok<ReservationDetail>(Post, $"{Url}/confirm", new WizardConfirmation((await Ok<WizardSummary>(Post, $"{Url}/prepare", input)).Id, input));

    [Fact]
    public async Task TC01_First_step_needs_a_court_and_a_date_from_today()
    {
        string Slots(int court, int days) => $"{Url}/slots?courtId={court}&date={DateTime.Today.AddDays(days):yyyy-MM-dd}";
        await Rejected(HttpMethod.Get, Slots(0, 0), null, "Elija una cancha y una fecha valida");
        await Rejected(HttpMethod.Get, Slots(1, -1), null, "Elija una cancha y una fecha valida");
        Assert.Equal(16, (await Get<List<WizardSlot>>(Slots(1, 0))).Count);
    }

    [Fact]
    public async Task TC02_Free_slots_customer_and_end_time()
    {
        await Scenario();
        await Insert(Other(900001, "10:00", "11:00"), Other(900002, "11:00", "12:00", "C"));
        await Insert(new Block { Id = 900001, CourtId = 1, Date = Day, StartTime = "13:00", EndTime = "14:00", Reason = 1, CreatedBy = "PRUEBA" });
        var slots = await Get<List<WizardSlot>>($"{Url}/slots?courtId=1&date={Day:yyyy-MM-dd}");
        Assert.Equal(("08:00", "23:00"), (slots[0].Time, slots[^1].Time));
        Assert.Equal("10:00 13:00", string.Join(' ', slots.Where(s => !s.Free).Select(s => s.Time)));   // un turno cancelado está libre
        await Rejected(Post, $"{Url}/prepare", Valid with { CustomerId = 0 }, "Elija un turno libre y un cliente");
        await Rejected(Post, $"{Url}/prepare", Valid with { StartTime = "" }, "Elija un turno libre y un cliente");
        var s = await Ok<WizardSummary>(Post, $"{Url}/prepare", Valid);
        Assert.Equal((900101, "18:00", "19:00", "Cliente asistente", 700m), (s.Id, s.StartTime, s.EndTime, s.CustomerName, s.Balance));   // los rechazos no gastaron números
    }

    [Fact]
    public async Task TC03_Only_the_start_time_is_checked()
    {
        await Scenario();
        await Insert(Other(900001, "19:00", "20:00"));
        await Insert(new Block { Id = 900001, CourtId = 1, Date = Day, StartTime = "19:00", EndTime = "20:00", Reason = 1, CreatedBy = "PRUEBA" });
        Assert.Equal("20:00", (await Confirm(Valid with { DurationMinutes = 120 })).EndTime);
        Assert.Equal("25:00", (await Confirm(Valid with { StartTime = "23:00", DurationMinutes = 120 })).EndTime);
    }

    [Fact]
    public async Task TC04_Suggested_deposit_has_no_decimals()
    {
        await Db(d => d.Courts.Where(c => c.Id == 1).ExecuteUpdateAsync(s => s.SetProperty(c => c.Price, 1005)));
        await Db(d => d.Parameters.Where(p => p.Id == 1).ExecuteUpdateAsync(s => s.SetProperty(p => p.DepositPercent, (short)30)));
        Assert.Equal(new WizardPrice(1005, 302), await Get<WizardPrice>($"{Url}/price?courtId=1"));
    }

    [Fact]
    public async Task TC05_A_slot_taken_meanwhile_is_saved_anyway()
    {
        await Scenario();
        var s = await Ok<WizardSummary>(Post, $"{Url}/prepare", Valid);
        await Insert(Other(900050, "18:00", "19:00"));
        await Ok<ReservationDetail>(Post, $"{Url}/confirm", new WizardConfirmation(s.Id, Valid));
        Assert.Equal(2, await Db(d => d.Reservations.CountAsync(r => r.Date == Day && r.CourtId == 1 && r.StartTime == "18:00" && r.Status != "C")));
    }

    [Fact]
    public async Task TC06_Nothing_is_saved_until_it_is_confirmed()
    {
        await Scenario();
        var lost = await Ok<WizardSummary>(Post, $"{Url}/prepare", Valid);
        Assert.Equal(0, await Db(d => d.Reservations.CountAsync(r => r.Id == lost.Id)));
        Assert.Equal(0, (await Db(d => d.Customers.SingleAsync(c => c.Id == Client))).Debt);

        var r = await Confirm(Valid);
        Assert.Equal((lost.Id + 1, "S", "P", 700m, "Asistente", ""), (r.Id, r.Status, r.PaymentStatus, r.Balance, r.Notes, r.ContactPhone));
        Assert.Equal("Seña", Assert.Single(r.Payments).Notes);
        Assert.Equal((700m, 1), await Db(async d => { var c = await d.Customers.SingleAsync(c => c.Id == Client); return (c.Debt, c.ReservationCount); }));
        await Rejected(Post, $"{Url}/confirm", new WizardConfirmation(r.Id, Valid), "ya está grabada", HttpStatusCode.Conflict);
        await Rejected(Post, $"{Url}/confirm", new WizardConfirmation(999999, Valid), "El número de reserva no fue asignado");
    }
}
