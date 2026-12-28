using System.Net;
using Canchas.Api.Data;
using Canchas.Api.Features.Reservations;
using Microsoft.EntityFrameworkCore;
using static System.Net.Http.HttpMethod;

namespace Canchas.Api.Tests;

/// <summary>CONV-0011, sección 9. El aviso de TC-01 y las preguntas de TC-02 son de la pantalla.</summary>
public class PaymentTests(TestApp app) : ApiScenario(app)
{
    const int Client = 900001, Id = 900001;
    static readonly string Url = $"/api/v1/reservations/{Id}/payments";
    static Payment Old(short line, decimal amount) => new() { ReservationId = Id, Line = line, Amount = amount, Method = 1, Date = DateTime.Today.AddDays(-3), Voided = "N", VoidedOn = CanchasDb.EmptyDate, CreatedBy = "PRUEBA" };
    static async Task Scenario(decimal debt, string status = "R", params Payment[] payments)
    {
        await Insert(new Customer { Id = Client, Name = "Cliente pagos", Phone = "P-1", Debt = debt, LastReservationOn = CanchasDb.EmptyDate, CreatedOn = DateTime.Today });
        var paid = payments.Sum(p => p.Amount);
        await Insert(Booking(Id, 1, Client, 1000, 730, status, paid == 0 ? "N" : "P", paid, status == "C" ? 0 : null));
        if (payments.Length > 0) await Insert(payments);
    }
    static PaymentBatch Batch(params decimal[] amounts) => new([.. amounts.Select(a => new NewPayment(a, 1, null))]);
    static Task<decimal> Debt() => Db(d => d.Customers.Where(c => c.Id == Client).Select(c => c.Debt).SingleAsync());
    async Task<(string, string)> Status() { var r = await Get<ReservationDetail>($"/api/v1/reservations/{Id}"); return (r.Status, r.PaymentStatus); }

    [Fact]
    public async Task TC01_TC06_Amount_must_be_positive_but_may_exceed_the_balance()
    {
        await Scenario(debt: 1000);
        await Rejected(Post, Url, Batch(0), "El importe debe ser mayor a cero");
        await Rejected(Post, Url, Batch(100, -1), "El importe debe ser mayor a cero");
        Assert.Empty((await Get<ReservationPayments>(Url)).Payments);   // o todos o ninguno
        var p = await Ok<ReservationPayments>(Post, Url, Batch(1200));
        Assert.Equal((1200m, -200m), (p.Paid, p.Balance));
        Assert.Equal(-200, await Debt());
    }

    [Fact]
    public async Task TC04_TC05_Numbers_follow_the_last_payment_and_status_depends_on_the_balance()
    {
        await Scenario(700, "S", Old(1, 100), Old(2, 200));
        var p = await Ok<ReservationPayments>(Post, Url, Batch(400));
        var last = p.Payments[^1];
        Assert.Equal((3, DateOnly.FromDateTime(DateTime.Today), "maximilian", false), (last.Line, last.Date, last.CreatedBy, last.Voided));
        Assert.Equal((700m, 300m), (p.Paid, p.Balance));
        Assert.Equal(("S", "P"), await Status());
        p = await Ok<ReservationPayments>(Post, Url, Batch(100, 200));
        Assert.Equal((1000m, 0m, 5), (p.Paid, p.Balance, p.Payments.Count));
        Assert.Equal(("P", "T"), await Status());
        Assert.Equal(0, await Debt());
    }

    [Theory]
    [InlineData("C")] [InlineData("U")]
    public async Task TC03_TC05_Cancelled_and_fulfilled_reservations_can_be_paid_and_change_status(string status)
    {
        await Scenario(0, status);
        var p = await Ok<ReservationPayments>(Post, Url, Batch(400));
        Assert.Equal(600, p.Balance);
        Assert.Equal(("S", "P"), await Status());
        await Ok<ReservationPayments>(Post, Url, Batch(600));
        Assert.Equal(("P", "T"), await Status());
    }

    [Fact]
    public async Task TC07_Voiding_marks_logs_and_recalculates()
    {
        await Scenario(600, "S", Old(1, 400));
        var p = await Ok<ReservationPayments>(Post, $"{Url}/1/void", new VoidInput([], 1));
        Assert.Equal((true, DateOnly.FromDateTime(DateTime.Today)), (p.Payments[0].Voided, p.Payments[0].VoidedOn));
        Assert.Equal((0m, 1000m), (p.Paid, p.Balance));
        Assert.Equal(("R", "N"), await Status());
        Assert.Equal(1000, await Debt());
        Assert.True(await Db(d => d.LogEntries.AnyAsync(l => l.Program == "PAG051" && l.Text == $"Anulado el pago 1 de la reserva {Id} por 400.00" && l.User == "maximilian")));
        await Rejected(Post, $"{Url}/9/void", new VoidInput([], 1), "El pago no existe", HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task TC08_Voiding_also_saves_the_pending_payments()
    {
        await Scenario(600, "S", Old(1, 400));
        var p = await Ok<ReservationPayments>(Post, $"{Url}/1/void", new VoidInput([new(250, 3, "Nuevo")], 1));
        Assert.Equal((2, 250m, 750m), (p.Payments.Count, p.Paid, p.Balance));
        Assert.Equal((true, false), (p.Payments[0].Voided, p.Payments[1].Voided));
        Assert.Equal(750, await Debt());
    }

    [Fact]
    public async Task Voiding_a_pending_payment_never_hits_a_payment_from_another_user()
    {
        await Scenario(600, "S", Old(1, 400));
        var p = await Ok<ReservationPayments>(Post, $"{Url}/2/void", new VoidInput([new(250, 1, null)], 1));   // el pendiente era el 2
        Assert.Equal((true, 400m), (p.Payments[1].Voided, p.Paid));
        await Rejected(Post, $"{Url}/2/void", new VoidInput([new(250, 1, null)], 1), "Otro usuario cargó un pago", HttpStatusCode.Conflict);
        Assert.Equal(2, (await Get<ReservationPayments>(Url)).Payments.Count);
    }

    [Fact]
    public async Task Simultaneous_payments_are_all_counted_and_a_retry_is_not_paid_twice()
    {
        await Scenario(1000);
        await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => Ok<ReservationPayments>(Post, Url, Batch(100))));
        await Ok<ReservationPayments>(Post, Url, Batch(50), "clave-repetida");
        await Ok<ReservationPayments>(Post, Url, Batch(50), "clave-repetida");
        var p = await Get<ReservationPayments>(Url);
        Assert.Equal((6, 550m, 450m), (p.Payments.Count, p.Paid, p.Balance));
        Assert.Equal(450, await Debt());
    }
}
