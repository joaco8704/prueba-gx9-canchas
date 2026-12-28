using System.Net;
using Canchas.Api.Data;
using Canchas.Api.Features.Closing;
using Microsoft.EntityFrameworkCore;
using static System.Net.Http.HttpMethod;

namespace Canchas.Api.Tests;

/// <summary>CONV-0013, sección 9.</summary>
public class CashClosingTests(TestApp app) : ApiScenario(app)
{
    const string Url = "/api/v1/cash-closing";

    [Fact]
    public async Task TC01_TC02_TC03_Totals_difference_and_repeated_closings()
    {
        var before = await Get<CashPreview>(Url + "/preview?counted=0");   // puede haber pagos de hoy en los datos de prueba
        await Insert(new Customer { Id = 900001, Name = "Cliente caja", Phone = "X-1", LastReservationOn = CanchasDb.EmptyDate, CreatedOn = DateTime.Today });
        await Insert(Booking(900001, 1, 900001, 5000, 730));
        Payment Pay(short line, decimal amount, short method, string voided = "N", int days = 0) => new() { ReservationId = 900001, Line = line, Amount = amount, Method = method, Date = DateTime.Today.AddDays(days), Voided = voided, VoidedOn = CanchasDb.EmptyDate };
        await Insert(Pay(1, 500, 1), Pay(2, 300, 2), Pay(3, 200, 1, "S"), Pay(4, 999, 1, days: -1));

        var counted = before.Cash + 450;
        var p = await Get<CashPreview>($"{Url}/preview?counted={counted.ToString(System.Globalization.CultureInfo.InvariantCulture)}");
        Assert.Equal((before.Cash + 500, before.Other + 300, -50m), (p.Cash, p.Other, p.Difference));

        static Task<List<string>> Lines() => Db(d => d.LogEntries.Where(l => l.Program == "CIE050" && l.User == "maximilian").Select(l => l.Text).ToListAsync());
        await Rejected(Post, Url, new CashClosingInput(counted, null), "Hay una diferencia de -50.00 en el efectivo", HttpStatusCode.Conflict);
        await Rejected(Post, Url, new CashClosingInput(counted, -40), "Hay una diferencia de -50.00 en el efectivo", HttpStatusCode.Conflict);
        Assert.Empty(await Lines());

        var expected = FormattableString.Invariant($"Cierre {DateTime.Today:MM'/'dd'/'yy} efectivo {p.Cash:0.00} otros {p.Other:0.00} dif -50.00");
        Assert.Equal(expected, (await Ok<CashClosingResult>(Post, Url, new CashClosingInput(counted, -50))).Text);
        await Ok<CashClosingResult>(Post, Url, new CashClosingInput(counted, -50));
        Assert.Equal([expected, expected], await Lines());
        Assert.EndsWith("dif 0.00", (await Ok<CashClosingResult>(Post, Url, new CashClosingInput(p.Cash, null))).Text);
    }
}
