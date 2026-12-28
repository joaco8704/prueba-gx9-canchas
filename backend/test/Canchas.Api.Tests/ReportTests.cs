using Canchas.Api.Data;
using Canchas.Api.Features.Reports;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;
using static System.Net.Http.HttpMethod;

namespace Canchas.Api.Tests;

/// <summary>CONV-0015, sección 9. TC-02 y TC-13 (períodos propuestos y pedidos) son de la pantalla.</summary>
public class ReportTests(TestApp app) : ApiScenario(app)
{
    const string Url = "/api/v1/reports", Definitions = "/api/v1/report-definitions";
    const int Client = 900001;
    static readonly DateOnly Wednesday = new(2029, 1, 10);
    static readonly string OneDay = "from=2029-01-10&to=2029-01-10";
    static Task NewClient() => Insert(new Customer { Id = Client, Name = "Cliente informes", Phone = "I-1", LastReservationOn = CanchasDb.EmptyDate, CreatedOn = DateTime.Today });
    static Reservation Res(int id, string start, string end, string status = "R", short court = 1, int days = 0, decimal price = 1000, decimal? balance = null)
    {
        var r = Booking(id, court, Client, price, 0, status, balance: balance);
        r.Date = Wednesday.ToDateTime(TimeOnly.MinValue).AddDays(days); r.StartTime = start; r.EndTime = end;
        return r;
    }
    static Payment Pay(short line, decimal amount, short method, int days = 0, string voided = "N") => new() { ReservationId = 900001, Line = line, Amount = amount, Method = method, Date = Wednesday.ToDateTime(TimeOnly.MinValue).AddDays(days), Voided = voided, VoidedOn = CanchasDb.EmptyDate, CreatedBy = "PRUEBA" };
    async Task<string> Current() => string.Join(" | ", (await Get<Page<ReportLineRow>>($"{Url}/current")).Items.Select(r => FormattableString.Invariant($"{r.Text1}={r.Number1:0.##}/{r.Number2:0.##}/{r.Number3:0.##}")));
    async Task<string> Revenue(string groupBy, int days = 0) { await Ok<ExportResult>(Post, $"{Url}/revenue", new RevenueInput(Wednesday, Wednesday.AddDays(days), groupBy)); return await Current(); }

    [Fact]
    public async Task TC01_TC05_TC08_Occupancy_on_screen_and_stored()
    {
        await NewClient();
        await Db(d => d.Courts.Where(c => c.Id == 2).ExecuteUpdateAsync(s => s.SetProperty(c => c.Status, "I")));
        await Insert(Res(900001, "08:00", "10:00"), Res(900002, "12:00", "13:30", "U"), Res(900003, "23:30", "24:00", "S"), Res(900004, "15:00", "16:00", "C"), Res(900005, "08:00", "09:00", days: 1));
        var screen = await Get<OccupancyReport>($"{Url}/occupancy?{OneDay}");
        var courts = await Db(d => d.Courts.OrderBy(c => c.Id).Select(c => c.Name).ToListAsync());
        Assert.Equal(courts, screen.Courts.Select(c => c.CourtName));   // también las inactivas
        Assert.Equal((3, 4m, 16m, 25m), (screen.Courts[0].Reservations, screen.Courts[0].Hours, screen.Courts[0].Available, screen.Courts[0].Percent));
        Assert.Equal((4m, 16m * courts.Count, UserReport.Round(25m / courts.Count)), (screen.Hours, screen.Available, screen.Percent));

        Assert.Equal(courts.Count, (await Ok<ExportResult>(Post, $"{Url}/occupancy", new ReportPeriod(Wednesday, Wednesday))).Rows);
        Assert.StartsWith($"{courts[0]}=4/16/25 | {courts[1]}=0/16/0", await Current());
        Assert.Equal(0, (await Get<OccupancyReport>($"{Url}/occupancy?from=2029-01-10&to=2029-01-09")).Percent);
    }

    [Fact]
    public async Task TC06_TC07_Demand_by_weekday_and_by_hour()
    {
        await NewClient();
        await Insert(Res(900001, "10:00", "11:00"), Res(900002, "10:30", "11:30", court: 2), Res(900003, "10:00", "11:00", "C", 3));
        var hours = await Get<List<DemandRow>>($"{Url}/demand?{OneDay}&by=H");
        Assert.Equal((16, "08:00", "23:00"), (hours.Count, hours[0].Text, hours[^1].Text));
        Assert.Equal(new DemandRow("10:00", 1, 50), Assert.Single(hours, h => h.Count > 0));

        await Insert(Res(900004, "10:00", "11:00", days: -2), Res(900005, "10:00", "11:00", days: 1));
        var days = await Get<List<DemandRow>>($"{Url}/demand?from=2029-01-07&to=2029-01-13&by=D");
        Assert.Equal("Domingo Lunes Martes Miércoles Jueves Viernes Sábado", string.Join(' ', days.Select(d => d.Text)));
        Assert.Equal(new DemandRow("Lunes", 1, 25), days[1]);
        Assert.Equal(new DemandRow("Miércoles", 2, 50), days[3]);
        await Rejected(HttpMethod.Get, $"{Url}/demand?{OneDay}&by=X", null, "Agrupación incorrecta");
    }

    [Fact]
    public async Task TC09_TC10_Revenue_groups()
    {
        await NewClient();
        await Insert(Res(900001, "10:00", "11:00"));
        await Insert(Pay(1, 500, 1), Pay(2, 300, 2), Pay(3, 999, 1, voided: "S"), Pay(4, 100, 1, 4), Pay(5, 50, 4, 25));
        Assert.Equal("Efectivo=500/1/0 | Transferencia=300/1/0", await Revenue("P"));
        Assert.Equal("01/10/29=800/2/0", await Revenue("D"));
        Assert.Equal("Semana del 01/07/29=800/2/0 | Semana del 01/14/29=100/1/0 | Semana del 02/04/29=50/1/0", await Revenue("S", 30));   // el 14 es domingo
        Assert.Equal("1/2029=900/3/0 | 2/2029=50/1/0", await Revenue("M", 30));
        Assert.Equal("Efectivo=600/2/0 | Transferencia=300/1/0 | Otro=50/1/0", await Revenue("P", 30));
        Assert.Equal(new StoredTotals(950, 4), await Get<StoredTotals>($"{Url}/current/totals"));
        Assert.Equal((3, 950m), await Get<StoredReport>($"{Url}/current/all") is var r ? (r.Rows.Count, r.Number1) : default);
        var first = await Get<Page<ReportLineRow>>($"{Url}/current?limit=2");
        Assert.Equal("Otro", Assert.Single((await Get<Page<ReportLineRow>>($"{Url}/current?limit=2&cursor={first.NextCursor}")).Items).Text1);
        await Rejected(Post, $"{Url}/revenue", new RevenueInput(Wednesday, Wednesday, "X"), "Agrupación incorrecta");
    }

    [Fact]
    public async Task TC11_Reserved_and_pending_without_cancelled()
    {
        await NewClient();
        await Insert(Res(900001, "10:00", "11:00", balance: 600), Res(900002, "11:00", "12:00", "C", price: 500, balance: 0));
        Assert.Equal(new ReservedTotals(1000, 600), await Get<ReservedTotals>($"{Url}/reserved-totals?{OneDay}"));
        Assert.Equal(new ReservedTotals(0, 0), await Get<ReservedTotals>($"{Url}/reserved-totals?from=2040-01-01&to=2040-01-01"));
    }

    [Fact]
    public async Task TC12_The_stored_report_stays_until_another_replaces_it()
    {
        await Insert(new ReportRow { User = "OTRO", Line = 1, Text1 = "ajeno" });
        await Ok<ExportResult>(Post, $"{Url}/occupancy", new ReportPeriod(Wednesday, Wednesday));
        Assert.Equal(await Db(d => d.Courts.CountAsync()), (await Get<Page<ReportLineRow>>($"{Url}/current")).Items.Count);
        Assert.Equal("", await Revenue("D"));
        Assert.Equal("OTRO", Assert.Single((await Get<Page<ReportLineRow>>("/api/v1/report-rows")).Items).User);
    }

    [Fact]
    public async Task TC03_TC04_Definitions_and_closed_list_of_programs()
    {
        await NewClient();
        await Insert(Res(900001, "10:00", "11:00"));
        async Task<ReportAction> Run(short id) => (await Ok<DefinitionRun>(Post, $"{Definitions}/{id}/run", new ReportPeriod(Wednesday, Wednesday))).Action;
        async Task<DefinitionDetail> New(short id, string program) => await Ok<DefinitionDetail>(Post, Definitions, new DefinitionInput(id, $"Informe {id}", program));

        var created = await New(901, "rres095");
        Assert.Equal((901, "Informe 901", "rres095"), (created.Id, created.Title, created.Program));
        await Rejected(Post, Definitions, new DefinitionInput(901, "", ""), "Ya existe un informe");
        Assert.Equal(ReportAction.ReservationList, await Run(901));
        await New(902, "XYZ"); Assert.Equal(ReportAction.None, await Run(902)); Assert.Equal("", await Current());
        await New(903, "WINF011"); Assert.Equal(ReportAction.AskPeriod, await Run(903));
        await New(904, "PRES071"); await Run(904); Assert.StartsWith("01/10/29 10:00", await Current());
        await New(905, "POCU050"); await Run(905); Assert.Contains("=1/16/6.25", await Current());
        await New(906, "");
        foreach (var id in new[] { 906, 999 }) await Rejected(Post, $"{Definitions}/{id}/run", new ReportPeriod(Wednesday, Wednesday), "El informe no esta configurado");

        var updated = await Ok<DefinitionDetail>(Put, $"{Definitions}/901", new DefinitionUpdate("Otro", "", created.Version));
        await Rejected(Put, $"{Definitions}/901", new DefinitionUpdate("Tarde", "", created.Version), "Otro usuario modificó", System.Net.HttpStatusCode.Conflict);
        Assert.Contains(updated, (await Get<Page<DefinitionDetail>>(Definitions)).Items);
        Assert.True((await Send(Delete, $"{Definitions}/901?version={updated.Version}")).IsSuccessStatusCode);
    }
}
