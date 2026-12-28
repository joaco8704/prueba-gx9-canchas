using Canchas.Api.Data;
using Canchas.Api.Features.Reservations;
using Microsoft.EntityFrameworkCore;
using static System.Net.Http.HttpMethod;

namespace Canchas.Api.Tests;

/// <summary>CONV-0008, sección 9. TC-01 es de la pantalla.</summary>
public class WeeklyTests(TestApp app) : ApiScenario(app)
{
    const int Client = 900001, Id = 900001;
    static readonly string Url = $"/api/v1/reservations/{Id}";
    static readonly DateTime Day = DateTime.Today.AddYears(2);
    static Reservation Res(int id, int weeks, string start = "18:00", string end = "19:00") { var r = Booking(id, 1, Client, 1000, 0, "S", "P", 400); r.Date = Day.AddDays(7 * weeks); r.StartTime = start; r.EndTime = end; r.ContactPhone = "099"; return r; }
    static async Task Scenario(params object[] rows)
    {
        await Insert(new Customer { Id = Client, Name = "Cliente fijo", Phone = "W-1", LastReservationOn = CanchasDb.EmptyDate, CreatedOn = DateTime.Today });
        await Insert([Res(Id, 0), .. rows]);
        await SetNumber("RES", 900100);
    }

    [Fact]
    public async Task TC02_Copies_the_next_four_weeks_without_payments()
    {
        await Scenario();
        var w = await Ok<WeeklyResult>(Post, Url + "/weekly");
        Assert.True(w.Generated.Select(g => (g.Id, g.Date)).SequenceEqual(Enumerable.Range(1, 4).Select(i => (900100 + i, DateOnly.FromDateTime(Day.AddDays(7 * i))))));
        Assert.Empty(w.Occupied);
        var r = await Get<ReservationDetail>("/api/v1/reservations/900101");
        Assert.Equal(("18:00", "19:00", 1000m, 0m, 1000m, "R", "N", "F"), (r.StartTime, r.EndTime, r.Price, r.Paid, r.Balance, r.Status, r.PaymentStatus, r.Flag));
        Assert.Equal(("099", $"Turno fijo generado desde la reserva {Id}", "maximilian", 0), (r.ContactPhone, r.Notes, r.CreatedBy, r.Payments.Count));
    }

    [Fact]
    public async Task TC03_TC04_Skips_occupied_weeks_but_not_blocks_and_leaves_the_customer_alone()
    {
        await Scenario(Res(900002, 2, "18:30", "19:30"), Res(900003, 3, "19:00", "20:00"), new Block { Id = 900001, CourtId = 1, Date = Day.AddDays(7), StartTime = "08:00", EndTime = "24:00", Reason = 1, CreatedBy = "PRUEBA" });
        await Db(d => d.Courts.Where(c => c.Id == 1).ExecuteUpdateAsync(s => s.SetProperty(c => c.Status, "I")));
        var w = await Ok<WeeklyResult>(Post, Url + "/weekly");
        Assert.True(w.Generated.Select(g => g.Date).SequenceEqual(new[] { 1, 3, 4 }.Select(i => DateOnly.FromDateTime(Day.AddDays(7 * i)))));
        Assert.Equal(DateOnly.FromDateTime(Day.AddDays(14)), Assert.Single(w.Occupied));
        Assert.Equal(900103, (await Db(d => d.Numerators.SingleAsync(n => n.Code == "RES"))).LastNumber);
        var c = await Db(d => d.Customers.SingleAsync(c => c.Id == Client));
        Assert.Equal((0m, 0), (c.Debt, c.ReservationCount));

        var again = await Ok<WeeklyResult>(Post, Url + "/weekly");   // todo ocupado: no genera ni gasta números
        Assert.Equal((0, 4), (again.Generated.Count, again.Occupied.Count));
        Assert.Equal(900103, (await Db(d => d.Numerators.SingleAsync(n => n.Code == "RES"))).LastNumber);
    }

    [Fact]
    public async Task TC05_Receipt_includes_voided_payments()
    {
        await Scenario();
        await Insert(new Payment { ReservationId = Id, Line = 1, Amount = 400, Method = 1, Date = DateTime.Today, Voided = "N", VoidedOn = CanchasDb.EmptyDate },
            new Payment { ReservationId = Id, Line = 2, Amount = 100, Method = 2, Date = DateTime.Today, Voided = "S", VoidedOn = DateTime.Today });
        var r = await Get<Receipt>(Url + "/receipt");
        Assert.Equal((Id, "Cliente fijo", "099", 1000m, 400m, 600m), (r.Id, r.CustomerName, r.ContactPhone, r.Price, r.Paid, r.Balance));
        Assert.True(r.Payments.Select(p => (p.Amount, p.Voided)).SequenceEqual([(400m, false), (100m, true)]));
    }
}
