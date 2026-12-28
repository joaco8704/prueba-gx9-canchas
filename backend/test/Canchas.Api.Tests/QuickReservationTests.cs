using Canchas.Api.Data;
using Canchas.Api.Features.Customers;
using Canchas.Api.Features.Reservations;
using Microsoft.EntityFrameworkCore;
using static System.Net.Http.HttpMethod;

namespace Canchas.Api.Tests;

/// <summary>CONV-0006, sección 9. TC-04 (aviso de deuda) es de la pantalla.</summary>
public class QuickReservationTests(TestApp app) : ApiScenario(app)
{
    const string Url = "/api/v1/reservations/quick";
    const int Client = 900001;
    static readonly DateTime Day = DateTime.Today.AddYears(2);
    static readonly QuickInput Valid = new(DateOnly.FromDateTime(Day), 1, "18:00", "19:00", Client, "099", 1000, 0, null, "Obs");
    static Task NewClient(DateTime? last = null) => Insert(new Customer { Id = Client, Name = "Cliente rápido", Phone = "Q-1", LastReservationOn = last ?? CanchasDb.EmptyDate, CreatedOn = DateTime.Today });
    static Task<Customer> ClientRow() => Db(d => d.Customers.SingleAsync(c => c.Id == Client));

    [Fact]
    public async Task TC01_Rejections()
    {
        await NewClient();
        await SetNumber("RES", 900100);
        await Insert(new Block { Id = 900001, CourtId = 2, Date = Day, StartTime = "10:00", EndTime = "12:00", Reason = 1, CreatedBy = "PRUEBA" });
        await Ok<ReservationDetail>(Post, Url, Valid);
        await Rejected(Post, Url, Valid with { CustomerId = 0 }, "Falta el cliente");
        await Rejected(Post, Url, Valid with { EndTime = "17:00" }, "La hora hasta debe ser mayor");
        await Rejected(Post, Url, Valid with { StartTime = "18:30", EndTime = "19:30" }, "El horario esta ocupado");
        await Rejected(Post, Url, Valid with { CourtId = 2, StartTime = "11:00", EndTime = "13:00" }, "La cancha esta bloqueada en ese horario");
        Assert.Equal(900101, (await Db(d => d.Numerators.SingleAsync(n => n.Code == "RES"))).LastNumber);
    }

    [Fact]
    public async Task TC02_TC03_Inactive_court_past_date_early_hour_and_default_price()
    {
        await NewClient();
        await Db(d => d.Courts.Where(c => c.Id == 1).ExecuteUpdateAsync(s => s.SetProperty(c => c.Status, "I").SetProperty(c => c.Price, 1000)));
        var past = DateOnly.FromDateTime(DateTime.Today.AddYears(-3));
        var r = await Ok<ReservationDetail>(Post, Url, Valid with { Date = past, StartTime = "07:00", EndTime = "08:00", Price = 0 });
        Assert.Equal((past, "07:00", 1000m, "099", "maximilian"), (r.Date, r.StartTime, r.Price, r.ContactPhone, r.CreatedBy));
    }

    [Fact]
    public async Task TC06_TC07_TC08_Deposit_payment_status_and_debt()
    {
        await NewClient(last: Day.AddDays(5));
        var r = await Ok<ReservationDetail>(Post, Url, Valid with { Deposit = 300, Method = 2 });
        var p = Assert.Single(r.Payments);
        Assert.Equal((1, 300m, 2, "Seña", false), (p.Line, p.Amount, p.Method, p.Notes, p.Voided));
        Assert.Equal(("S", "P", 300m, 700m), (r.Status, r.PaymentStatus, r.Paid, r.Balance));
        var c = await ClientRow();
        Assert.Equal((700m, 1, Day), (c.Debt, c.ReservationCount, c.LastReservationOn));   // pisa una fecha posterior

        var none = await Ok<ReservationDetail>(Post, Url, Valid with { StartTime = "19:00", EndTime = "20:00" });
        Assert.Equal(("R", "N", 1000m, 0), (none.Status, none.PaymentStatus, none.Balance, none.Payments.Count));

        var full = await Ok<ReservationDetail>(Post, Url, Valid with { StartTime = "20:00", EndTime = "21:00", Deposit = 1000 });
        Assert.Equal(("S", "P", 0m), (full.Status, full.PaymentStatus, full.Balance));
        Assert.Equal((1700m, 3), ((await ClientRow()).Debt, (await ClientRow()).ReservationCount));
    }

    [Fact]
    public async Task TC05_Last_customer_is_the_one_with_the_highest_code()
    {
        await NewClient();
        Assert.Equal(Client, (await Get<CustomerDetail>("/api/v1/customers/last")).Id);
    }
}
