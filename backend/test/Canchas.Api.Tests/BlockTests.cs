using System.Net;
using Canchas.Api.Data;
using Canchas.Api.Features.Blocks;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;
using static System.Net.Http.HttpMethod;

namespace Canchas.Api.Tests;

/// <summary>CONV-0004, sección 9.</summary>
public class BlockTests(TestApp app) : ApiScenario(app)
{
    const string Url = "/api/v1/blocks";
    const int Client = 900001;
    static readonly DateTime Day = DateTime.Today.AddYears(2);
    static readonly BlockInput Valid = new(DateOnly.FromDateTime(Day), 1, "10:00", "12:00", 2, "Obs");
    static Block Row(int id, DateTime date) => new() { Id = id, CourtId = 1, Date = date, StartTime = "10:00", EndTime = "12:00", Reason = 1, CreatedBy = "PRUEBA" };
    static Reservation Res(int id, string start, string end, string status = "R", decimal price = 1000) { var r = Booking(id, 1, Client, price, 0, status); r.Date = Day; r.StartTime = start; r.EndTime = end; return r; }
    static Task NewClient(decimal debt = 0) => Insert(new Customer { Id = Client, Name = "Cliente bloqueo", Phone = "B-1", Debt = debt, LastReservationOn = CanchasDb.EmptyDate, CreatedOn = DateTime.Today });
    static Task<Reservation> Saved(int id) => Db(d => d.Reservations.AsNoTracking().SingleAsync(r => r.Id == id));

    [Fact]
    public async Task TC01_TC02_TC03_Number_user_and_defaults()
    {
        await SetNumber("BLO", 900007);
        var b = await Ok<BlockDetail>(Post, Url, Valid);
        Assert.Equal((900008, "maximilian", (short)2, "Obs"), (b.Id, b.CreatedBy, b.Reason, b.Notes));
        var d = await Ok<BlockDetail>(Post, Url, new BlockInput(null, 1, "10:00", "11:00", null, null));
        Assert.Equal((DateOnly.FromDateTime(DateTime.Today), (short)1), (d.Date, d.Reason));
    }

    [Fact]
    public async Task TC04_TC05_Hours_and_past_dates()
    {
        await SetNumber("BLO", 900007);
        await Rejected(Post, Url, Valid with { EndTime = "10:00" }, "La hora hasta debe ser mayor a la hora desde");
        var yesterday = DateTime.Today.AddDays(-1);
        await Rejected(Post, Url, Valid with { Date = DateOnly.FromDateTime(yesterday) }, "No se pueden bloquear fechas pasadas");
        await Rejected(Post, Url, Valid with { CourtId = 999 }, "La cancha no existe");
        await Rejected(Post, Url, Valid with { StartTime = "9:00" }, "La hora no es válida");
        Assert.Equal(900007, (await Db(d => d.Numerators.SingleAsync(n => n.Code == "BLO"))).LastNumber);

        await Insert(Row(900001, yesterday));
        var b = await Get<BlockDetail>(Url + "/900001");
        var update = new BlockUpdate(Valid with { Date = b.Date, Notes = "Cambio" }, b.Version);
        Assert.Equal("Cambio", (await Ok<BlockDetail>(Put, Url + "/900001", update)).Notes);
        await Rejected(Put, Url + "/900001", update, "Otro usuario modificó este dato", HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task TC06_TC09_Affected_reservations_are_informative()
    {
        await NewClient();
        await Insert(Res(900001, "09:00", "10:00"), Res(900002, "11:30", "12:30"), Res(900003, "11:00", "12:00", "C"), Res(900004, "12:00", "13:00"));
        var b = await Ok<BlockDetail>(Post, Url, Valid);   // se graba igual
        var row = Assert.Single((await Get<Page<AffectedRow>>($"{Url}/{b.Id}/affected-reservations")).Items);
        Assert.Equal((900002, "Cliente bloqueo", "R"), (row.Id, row.CustomerName, row.Status));
    }

    [Fact]
    public async Task TC07_List_is_filtered_from_a_date_and_paged_in_order()
    {
        await Insert(Row(900002, Day), Row(900001, Day.AddDays(-1)), Row(900003, Day));
        async Task<int[]> Ids(string query) => [.. (await Get<Page<BlockRow>>($"{Url}?limit=200{query}")).Items.Select(b => b.Id).Where(id => id > 900000)];
        Assert.True((await Ids($"&from={Day:yyyy-MM-dd}")).SequenceEqual([900002, 900003]));
        Assert.True((await Ids("")).SequenceEqual([900001, 900002, 900003]));
        var first = await Get<Page<BlockRow>>($"{Url}?limit=1&from={Day:yyyy-MM-dd}");
        var second = await Get<Page<BlockRow>>($"{Url}?limit=1&from={Day:yyyy-MM-dd}&cursor={first.NextCursor}");
        Assert.Equal((900002, 900003, null), (first.Items[0].Id, second.Items[0].Id, second.NextCursor));
    }

    [Fact]
    public async Task TC08_Delete_is_physical()
    {
        await Insert(Row(900001, Day));
        Assert.Equal(HttpStatusCode.NoContent, (await Send(Delete, Url + "/900001")).StatusCode);
        Assert.False(await Db(d => d.Blocks.AnyAsync(b => b.Id == 900001)));
        await Rejected(Delete, Url + "/900001", null, "El bloqueo no existe", HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task TC10_TC11_TC12_TC13_Each_relocation_is_saved_on_its_own()
    {
        await NewClient(debt: 1000);
        var busy = Res(900009, "10:00", "11:00"); busy.CourtId = 2;
        await Insert(Row(900001, Day), Res(900001, "10:00", "11:00"), Res(900002, "11:00", "12:00"), busy);
        const string to = Url + "/900001/relocations";

        await Rejected(Post, to, new Relocation(900001, RelocationDecision.Move, null), "La cancha no existe");   // BR-0014
        Assert.Equal(1, (await Saved(900001)).CourtId);

        Assert.Equal(HttpStatusCode.NoContent, (await Send(Post, to, new Relocation(900001, RelocationDecision.Move, 2))).StatusCode);
        var moved = await Saved(900001);
        Assert.Equal((2, 1000m, "R"), (moved.CourtId, moved.Price, moved.Status));   // a una cancha ocupada, sin cambiar el precio
        Assert.Equal((1, "R"), ((await Saved(900002)).CourtId, (await Saved(900002)).Status));

        Assert.Equal(HttpStatusCode.NoContent, (await Send(Post, to, new Relocation(900002, RelocationDecision.Cancel, null))).StatusCode);
        var cancelled = await Saved(900002);
        Assert.Equal(("C", "Cancha bloqueada", 1000m), (cancelled.Status, cancelled.CancelReason, cancelled.Balance));
        Assert.Equal(1000, (await Db(d => d.Customers.SingleAsync(c => c.Id == Client))).Debt);

        await Rejected(Post, to, new Relocation(900001, RelocationDecision.Cancel, null), "ya no está afectada", HttpStatusCode.Conflict);
    }
}
