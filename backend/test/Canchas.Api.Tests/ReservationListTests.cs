using Canchas.Api.Data;
using Canchas.Api.Features.Dashboard;
using Canchas.Api.Features.Reports;
using Canchas.Api.Features.Reservations;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;
using static System.Net.Http.HttpMethod;

namespace Canchas.Api.Tests;

/// <summary>Sección 9 de CONV-0009, 0010, 0012 y 0018. CONV-0009 TC-03 y CONV-0018 TC-01 y TC-08 son de la pantalla.</summary>
public class ReservationListTests(TestApp app) : ApiScenario(app)
{
    const string Url = "/api/v1/reservations";
    const int Client = 900001;
    static readonly DateTime Day = DateTime.Today.AddYears(2);
    static readonly string Iso = $"{Day:yyyy-MM-dd}";
    static Task NewClient(decimal debt = 0) => Insert(new Customer { Id = Client, Name = "Cliente listas", Phone = "L-1", Debt = debt, LastReservationOn = CanchasDb.EmptyDate, CreatedOn = DateTime.Today });
    static Reservation Res(int id, short court = 1, string status = "R", decimal price = 1000, decimal? balance = null, string start = "10:00", DateTime? date = null)
    {
        var r = Booking(id, court, Client, price, 0, status, balance: balance);
        r.Date = date ?? Day; r.StartTime = start; r.ContactPhone = "099";
        return r;
    }
    /// <summary>Recorre todas las páginas, de a dos filas.</summary>
    async Task<string> Ids(string url) => string.Join(' ', (await All(url, 2)).Select(r => r.Id));
    async Task<List<ReservationRow>> All(string url, int limit = 200)
    {
        List<ReservationRow> rows = [];
        string? cursor = null;
        do
        {
            var page = await Get<Page<ReservationRow>>($"{url}{(url.Contains('?') ? '&' : '?')}limit={limit}{(cursor is null ? "" : $"&cursor={cursor}")}");
            rows.AddRange(page.Items);
            cursor = page.NextCursor;
        } while (cursor is not null);
        return rows;
    }

    [Fact]
    public async Task C0009_TC01_Optional_filters_and_order_by_date()
    {
        await NewClient();
        await Insert(Res(900001, 2, date: Day.AddDays(1)), Res(900002, 2), Res(900003, 2, "C"), Res(900004, 1), Res(900005, 2, "S", date: Day.AddDays(3)));
        Assert.Equal("900002 900001", await Ids($"{Url}?customerId={Client}&courtId=2&status=R"));
        Assert.Equal("900002 900003 900004 900001 900005", await Ids($"{Url}?customerId={Client}"));
        Assert.Equal("900002 900003 900004 900001", await Ids($"{Url}?from={Iso}&to={Day.AddDays(2):yyyy-MM-dd}&courtId=0&status="));

        Assert.Equal(await Db(d => d.Reservations.CountAsync()), (await All(Url)).Count);
        await Rejected(HttpMethod.Get, $"{Url}?status=X", null, "Estado incorrecto");
    }

    [Fact]
    public async Task C0009_TC02_Cancel_keeps_the_reason_of_the_list()
    {
        await NewClient();
        await Insert(Res(900001));
        var r = await Ok<ReservationDetail>(Post, $"{Url}/900001/cancel", new CancelInput("Cancelada desde la consulta"));
        Assert.Equal(("C", "Cancelada desde la consulta"), (r.Status, r.CancelReason));
    }

    [Fact]
    public async Task C0009_TC04_Export_fills_the_users_rows_with_every_reservation_of_the_period()
    {
        await NewClient();
        await Db(d => d.Courts.Where(c => c.Id == 2).ExecuteUpdateAsync(s => s.SetProperty(c => c.Name, "Cancha con un nombre muy largo")));
        await Insert(Res(900001, 1), Res(900002, 2, "C", 500, 0, "09:00"), Res(900003, date: Day.AddDays(1)));
        await Insert(new ReportRow { User = "maximilian", Line = 1, Text1 = "viejo" }, new ReportRow { User = "OTRO", Line = 1, Text1 = "ajeno" });
        var day = new PeriodInput(DateOnly.FromDateTime(Day), DateOnly.FromDateTime(Day));
        Assert.Equal(2, (await Ok<ExportResult>(Post, "/api/v1/reports/reservations", day)).Rows);
        var rows = await Db(d => d.ReportRows.Where(r => r.User == "maximilian").OrderBy(r => r.Line).ToListAsync());
        var court = await Db(d => d.Courts.Where(c => c.Id == 1).Select(c => c.Name).SingleAsync());
        Assert.Equal(new[] { (1, $"{Day:MM/dd/yy} 10:00 {court}", "Cliente listas", 1000m, 0m, 1000m), (2, $"{Day:MM/dd/yy} 09:00 Cancha con un nombre muy largo"[..40].TrimEnd(), "Cliente listas", 500m, 0m, 0m) },
            rows.Select(r => (r.Line, r.Text1, r.Text2, r.Number1, r.Number2, r.Number3)));
        Assert.Equal(1, await Db(d => d.ReportRows.CountAsync(r => r.User == "OTRO")));
        Assert.Equal(await Db(d => d.Reservations.CountAsync()), (await Ok<ExportResult>(Post, "/api/v1/reports/reservations", new PeriodInput(null, null))).Rows);
    }

    [Fact]
    public async Task C0009_TC05_Report_includes_cancelled_in_rows_and_totals()
    {
        await NewClient();
        await Insert(Res(900001), Res(900002, 2, "C", 500, 0));
        var r = await Get<ReservationReport>($"{Url}/report?from={Iso}&to={Iso}");
        Assert.Equal((2, 1500m, 1000m), (r.Rows.Count, r.Price, r.Balance));
    }

    [Fact]
    public async Task C0010_TC01_Day_list_and_mark_as_completed()
    {
        await NewClient();
        await Insert(Res(900001, 1, balance: 500, start: "12:00"), Res(900002, 2, "P", balance: 0, start: "09:00"), Res(900003, 3, "C", start: "08:00"), Res(900004, 4, start: "12:00"), Res(900005, date: Day.AddDays(1)));
        Assert.Equal("900002 900001 900004", await Ids($"{Url}/day?date={Iso}"));
        Assert.Equal(2, (await Ok<CompleteResult>(Post, $"{Url}/complete", new CompleteInput([900001, 900002]))).Completed);
        Assert.Equal(0, (await Ok<CompleteResult>(Post, $"{Url}/complete", new CompleteInput([]))).Completed);
        var status = await Db(d => d.Reservations.Where(r => r.Id > 900000).OrderBy(r => r.Id).Select(r => new { r.Status, r.Balance }).ToListAsync());
        Assert.Equal("U U C R R", string.Join(' ', status.Select(s => s.Status)));
        Assert.Equal(500, status[0].Balance);
    }

    [Fact]
    public async Task C0012_TC01_TC02_Pending_list_total_and_cancel()
    {
        var before = await Get<PendingSummary>($"{Url}/pending-payment/summary");
        await NewClient();
        await Insert(Res(900001, balance: 600), Res(900002, balance: 0), Res(900003, status: "C", balance: 300));
        var after = await Get<PendingSummary>($"{Url}/pending-payment/summary");
        Assert.Equal((1, 600m), (after.Reservations - before.Reservations, after.Balance - before.Balance));

        var rows = await All($"{Url}/pending-payment");
        Assert.Equal((after.Reservations, after.Balance), (rows.Count, rows.Sum(r => r.Balance)));
        var mine = Assert.Single(rows, r => r.Id > 900000);
        Assert.Equal((900001, "L-1", "099"), (mine.Id, mine.CustomerPhone, mine.ContactPhone));

        var r = await Ok<ReservationDetail>(Post, $"{Url}/900001/cancel", new CancelInput("Cancelada desde pendientes de cobro"));
        Assert.Equal(("C", "Cancelada desde pendientes de cobro", 0m), (r.Status, r.CancelReason, r.Balance));
        Assert.Equal(before, await Get<PendingSummary>($"{Url}/pending-payment/summary"));
    }

    [Fact]
    public async Task C0018_TC02_to_TC05_Indicators()
    {
        await Db(d => d.Reservations.Where(r => r.Date == DateTime.Today).ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, "C")));
        await Db(d => d.Payments.Where(p => p.Date == DateTime.Today).ExecuteUpdateAsync(s => s.SetProperty(p => p.Voided, "S")));
        await Db(d => d.Customers.ExecuteUpdateAsync(s => s.SetProperty(c => c.Debt, 0)));
        await Db(d => d.Customers.Where(c => c.Id == 1).ExecuteUpdateAsync(s => s.SetProperty(c => c.Debt, 200)));
        await Db(d => d.Courts.ExecuteUpdateAsync(s => s.SetProperty(c => c.Status, c => c.Id <= 3 ? "A" : "I")));
        await NewClient(debt: 300);
        await Insert(Res(900001, 1, balance: 900, date: DateTime.Today), Res(900002, 2, "U", date: DateTime.Today), Res(900003, 3, "C", date: DateTime.Today));
        static Payment Pay(short line, decimal amount, string voided) => new() { ReservationId = 900001, Line = line, Amount = amount, Method = 1, Date = DateTime.Today, Voided = voided, VoidedOn = CanchasDb.EmptyDate, CreatedBy = "PRUEBA" };
        await Insert(Pay(1, 500, "N"), Pay(2, 200, "S"));
        Assert.Equal(new Indicators(2, 46, 2, 500, 500), await Get<Indicators>("/api/v1/dashboard"));
    }

    [Fact]
    public async Task C0018_TC06_TC07_Upcoming_from_today_without_cancelled()
    {
        await NewClient();
        await Insert(Res(900001, date: DateTime.Today.AddDays(-1)), Res(900002, date: DateTime.Today), Res(900003, status: "C", date: DateTime.Today.AddDays(1)));
        var rows = await All($"{Url}/upcoming");
        Assert.Equal(900002, Assert.Single(rows, r => r.Id > 900000).Id);
        Assert.True(rows.Select(r => r.Date).SequenceEqual(rows.Select(r => r.Date).Order()));
        var r = await Ok<ReservationDetail>(Post, $"{Url}/900002/cancel", new CancelInput("Cancelada desde el tablero"));
        Assert.Equal(("C", "Cancelada desde el tablero"), (r.Status, r.CancelReason));
    }
}
