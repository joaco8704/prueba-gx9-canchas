using Canchas.Api.Data;
using Canchas.Api.Features.Closing;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;
using static System.Net.Http.HttpMethod;

namespace Canchas.Api.Tests;

/// <summary>CONV-0014, sección 9.</summary>
public class DailyClosingTests(TestApp app) : ApiScenario(app)
{
    const string Url = "/api/v1/daily-closing";
    const int Client = 900001;
    static Task<Dictionary<int, Reservation>> Rows() => Db(d => d.Reservations.AsNoTracking().Where(r => r.Id > 900000).ToDictionaryAsync(r => r.Id));

    [Fact]
    public async Task TC01_TC02_TC03_TC04_Closing_applies_each_decision_once()
    {
        await Insert(new Customer { Id = Client, Name = "Cliente cierre", Phone = "C-1", Debt = 600, LastReservationOn = CanchasDb.EmptyDate, CreatedOn = DateTime.Today });
        await Insert(
            Booking(900001, 1, Client, 1000, -1, "R", balance: 0), Booking(900002, 1, Client, 1000, -1, "U", balance: 0), Booking(900003, 1, Client, 1000, 0, "R", balance: 0),
            Booking(900004, 1, Client, 1000, -1), Booking(900005, 1, Client, 1000, -1, "S", "P", 400), Booking(900006, 1, Client, 1000, -1),
            Booking(900007, 1, Client, 1000, -1), Booking(900008, 1, Client, 1000, -1, "P", "T", 1200));
        var summary = await Get<ClosingSummary>(Url + "/summary");

        var pending = new List<PendingRow>();
        for (string? cursor = ""; cursor is not null;)
        {
            var page = await Get<Page<PendingRow>>($"{Url}/pending?limit=200{(cursor == "" ? "" : $"&cursor={cursor}")}");
            pending.AddRange(page.Items);
            cursor = page.NextCursor;
        }
        Assert.Equal((summary.WithBalance, pending.Count), (pending.Count, pending.DistinctBy(p => p.Id).Count()));
        Assert.Equal([900004, 900005, 900006, 900007], pending.Where(p => p.Id > 900000).Select(p => p.Id));

        var input = new ClosingInput([new(900004, ClosingDecision.Fulfilled), new(900005, ClosingDecision.NoShow), new(900006, ClosingDecision.Leave), new(900003, ClosingDecision.NoShow)]);
        var result = await Ok<ClosingResult>(Post, Url, input);
        Assert.Equal(summary.WithBalance + summary.WithoutBalance, result.Processed);

        var r = await Rows();
        Assert.Equal(["U", "U", "R", "U", "C", "R", "R", "U"], r.OrderBy(x => x.Key).Select(x => x.Value.Status));   // la 900003 es de hoy; la 900007 no tenía decisión
        Assert.Equal(("No se presento", 600m), (r[900005].CancelReason, r[900005].Balance));
        Assert.Equal(600, (await Db(d => d.Customers.SingleAsync(c => c.Id == Client))).Debt);

        var log = await Db(d => d.LogEntries.Where(l => l.Program == "RES060" && l.User == "maximilian").Select(l => l.Text).ToListAsync());
        Assert.Equal(result.Processed, log.Count);
        Assert.Contains("Reserva 900006 procesada en el cierre diario", log);
        Assert.DoesNotContain("Reserva 900003 procesada en el cierre diario", log);
    }
}
