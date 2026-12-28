using System.Net;
using Canchas.Api.Features.Courts;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;
using static System.Net.Http.HttpMethod;

namespace Canchas.Api.Tests;

/// <summary>CONV-0001, sección 9.</summary>
public class CourtTests(TestApp app) : ApiScenario(app)
{
    const string Courts = "/api/v1/courts";
    static readonly CourtInput Valid = new("Cancha nueva", 7, "Techada", 1000, 60, "A", @"C:\FOTOS\CANCHAS\N.BMP");

    Task<CourtDetail> Court(short id) => Get<CourtDetail>($"{Courts}/{id}");
    static CourtInput Input(CourtDetail c) => new(c.Name, c.Type, c.Description, c.Price, c.SlotMinutes, c.Status, c.Photo);

    [Fact]
    public async Task TC01_TC02_New_court_takes_the_next_number_date_and_user()
    {
        await SetNumber("CAN", 20);
        var saved = await Ok<CourtSaved>(Post, Courts, Valid);
        Assert.Equal((21, DateOnly.FromDateTime(DateTime.Today), "maximilian"), (saved.Court.Id, saved.Court.CreatedOn, saved.Court.CreatedBy));
        Assert.Equal(saved.Court, await Court(21));
        Assert.Empty(saved.Warnings);
        // La clase de alta del usuario no se puede cambiar: no está entre los campos que recibe la API.
        Assert.DoesNotContain(typeof(CourtInput).GetProperties(), p => p.Name is "Id" or "CreatedOn" or "CreatedBy");
    }

    [Fact]
    public async Task Missing_numerator_is_created_starting_at_1()
    {
        await Db(d => d.Numerators.Where(n => n.Code == "CAN").ExecuteDeleteAsync());
        // El 1 ya existe en la base de prueba: el alta se rechaza sin pisar la cancha, y el numerador queda creado.
        await Rejected(Post, Courts, Valid, "Revise el último número", HttpStatusCode.Conflict);
        Assert.Equal(1, (await Db(d => d.Numerators.SingleAsync(n => n.Code == "CAN"))).LastNumber);
    }

    [Fact]
    public async Task TC03_to_TC05_Invalid_data_is_rejected_with_the_legacy_message_and_uses_no_number()
    {
        var before = await Db(d => d.Numerators.SingleAsync(n => n.Code == "CAN"));
        await Rejected(Post, Courts, Valid with { Name = " " }, "Falta el nombre de la cancha");
        await Rejected(Post, Courts, Valid with { Type = 6 }, "Tipo de cancha incorrecto");
        await Rejected(Post, Courts, Valid with { Price = 0 }, "El precio debe ser mayor a cero");
        await Rejected(Post, Courts, Valid with { Name = new string('x', 31) }, "Admite hasta 30 caracteres");
        Assert.Equal(before.LastNumber, (await Db(d => d.Numerators.SingleAsync(n => n.Code == "CAN"))).LastNumber);
    }

    [Fact]
    public async Task TC06_Unusual_duration_warns_and_saves()
    {
        var saved = await Ok<CourtSaved>(Post, Courts, Valid with { SlotMinutes = 75 });
        Assert.Equal(["Atencion: la duracion no es la habitual (60 o 90)"], saved.Warnings);
        Assert.Equal(75, (await Court(saved.Court.Id)).SlotMinutes);
    }

    [Fact]
    public async Task TC07_Courts_are_never_deleted()
    {
        await Rejected(Delete, $"{Courts}/1", null, "Las canchas no se borran, se pasan a Inactiva");
        Assert.Equal(1, (await Court(1)).Id);
    }

    [Fact]
    public async Task TC10_Selector_lists_only_active_courts_and_pages_do_not_repeat()
    {
        Assert.Equal(8, (await Get<Page<CourtRow>>(Courts)).Items.Count);
        Assert.All((await Get<Page<CourtRow>>(Courts + "?active=true")).Items, c => Assert.Equal("A", c.Status));
        var first = await Get<Page<CourtRow>>(Courts + "?limit=5");
        var second = await Get<Page<CourtRow>>($"{Courts}?limit=5&cursor={first.NextCursor}");
        Assert.Equal([1, 2, 3, 4, 5, 6, 7, 8], first.Items.Concat(second.Items).Select(c => (int)c.Id));
        Assert.Null(second.NextCursor);
    }

    [Fact]
    public async Task TC08_TC11_TC12_Price_change_updates_future_unpaid_bookings_only_when_accepted()
    {
        await Insert(Booking(900001, 1, 1, 1000), Booking(900002, 1, 1, 1000, status: "C", balance: 0), Booking(900003, 1, 1, 1000, daysFromToday: -1),
            Booking(900004, 1, 1, 1000, status: "S", paymentStatus: "P", paid: 300), Booking(900005, 2, 1, 1000), Booking(900006, 1, 1, 1000, daysFromToday: 0));
        var debt = (await Db(d => d.Customers.SingleAsync(c => c.Id == 1))).Debt;
        var expected = (await Get<FutureReservations>($"{Courts}/1/future-reservations")).Count;
        async Task<(decimal, decimal)> Amounts(int id) { var r = await Db(d => d.Reservations.SingleAsync(r => r.Id == id)); return (r.Price, r.Balance); }

        var court = await Court(1);
        var declined = await Ok<CourtSaved>(Put, $"{Courts}/1", new CourtUpdate(Input(court) with { Price = 1100 }, court.Version, false));
        Assert.Equal((1100, 0), ((int)declined.Court.Price, declined.UpdatedReservations));
        Assert.Equal((1000, 1000), await Amounts(900001));

        var renamed = await Ok<CourtSaved>(Put, $"{Courts}/1", new CourtUpdate(Input(declined.Court) with { Name = "Otro nombre" }, declined.Court.Version, true));
        Assert.Equal(0, renamed.UpdatedReservations);   // sin cambio de precio no se tocan reservas

        var accepted = await Ok<CourtSaved>(Put, $"{Courts}/1", new CourtUpdate(Input(renamed.Court) with { Price = 1200 }, renamed.Court.Version, true));
        Assert.Equal(expected, accepted.UpdatedReservations);
        Assert.Equal((1200, 1200), await Amounts(900001));
        Assert.Equal((1200, 1200), await Amounts(900002));   // también la cancelada (BR-0034)
        Assert.Equal((1000, 1000), await Amounts(900003));   // pasada
        Assert.Equal((1000, 700), await Amounts(900004));    // con pagos
        Assert.Equal((1000, 1000), await Amounts(900005));   // otra cancha
        Assert.Equal((1200, 1200), await Amounts(900006));   // hoy
        Assert.Equal(debt, (await Db(d => d.Customers.SingleAsync(c => c.Id == 1))).Debt);
    }

    [Fact]
    public async Task Saving_over_a_change_made_by_someone_else_is_rejected()
    {
        var court = await Court(2);
        await Db(d => d.Courts.Where(c => c.Id == 2).ExecuteUpdateAsync(s => s.SetProperty(c => c.Price, 4321)));   // GeneXus graba en el medio
        await Rejected(Put, $"{Courts}/2", new CourtUpdate(Input(court) with { Name = "X" }, court.Version, false), "Otro usuario modificó este dato", HttpStatusCode.Conflict);
        Assert.Equal(4321, (await Court(2)).Price);
    }

    [Fact]
    public async Task TC13_Zero_percent_changes_nothing()
    {
        var before = await Get<Page<CourtRow>>(Courts);
        Assert.Equal(new PriceIncreaseResult(0, 0), await Ok<PriceIncreaseResult>(Post, Courts + "/price-increase", new PriceIncrease(0, DateOnly.FromDateTime(DateTime.Today))));
        Assert.Equal(before.Items, (await Get<Page<CourtRow>>(Courts)).Items);
        await Rejected(Post, Courts + "/price-increase", new PriceIncrease(-10, DateOnly.FromDateTime(DateTime.Today)), "Debe estar entre 0 y");
    }

    [Fact]
    public async Task TC14_TC15_Increase_rounds_half_up_and_skips_inactive_courts_and_paid_bookings()
    {
        await Db(d => d.Courts.Where(c => c.Id == 1).ExecuteUpdateAsync(s => s.SetProperty(c => c.Price, 1005).SetProperty(c => c.Status, "A")));
        await Db(d => d.Courts.Where(c => c.Id == 2).ExecuteUpdateAsync(s => s.SetProperty(c => c.Price, 1000).SetProperty(c => c.Status, "I")));
        await Insert(Booking(900001, 1, 1, 1000, 5), Booking(900002, 1, 1, 1000, 5, "S", "P", 300), Booking(900003, 1, 1, 1000, 5, "C", balance: 0), Booking(900004, 1, 1, 1000, 1), Booking(900005, 2, 1, 1005, 5));
        var debts = await Db(d => d.Customers.SumAsync(c => c.Debt));

        await Ok<PriceIncreaseResult>(Post, Courts + "/price-increase", new PriceIncrease(10, DateOnly.FromDateTime(DateTime.Today.AddDays(5))));

        Assert.Equal((1106, 1000), ((int)(await Court(1)).Price, (int)(await Court(2)).Price));   // 1105,50 → 1106
        var bookings = await Db(d => d.Reservations.Where(r => r.Id > 900000).OrderBy(r => r.Id).Select(r => new { r.Price, r.Balance }).ToListAsync());
        Assert.Equal([(1100, 1100), (1000, 700), (1000, 0), (1000, 1000), (1106, 1106)], bookings.Select(b => ((int)b.Price, (int)b.Balance)));
        Assert.Equal(debts, await Db(d => d.Customers.SumAsync(c => c.Debt)));
    }

    [Fact]
    public async Task Double_click_applies_the_increase_only_once()
    {
        await Db(d => d.Courts.Where(c => c.Id == 1).ExecuteUpdateAsync(s => s.SetProperty(c => c.Price, 1000).SetProperty(c => c.Status, "A")));
        var key = Guid.NewGuid().ToString();
        var body = new PriceIncrease(10, DateOnly.FromDateTime(DateTime.Today));
        await Task.WhenAll(Ok<PriceIncreaseResult>(Post, Courts + "/price-increase", body, key), Ok<PriceIncreaseResult>(Post, Courts + "/price-increase", body, key));
        Assert.Equal(1100, (await Court(1)).Price);
    }

    [Fact]
    public void Photo_only_reads_images_inside_the_configured_folder()
    {
        var folder = Directory.CreateTempSubdirectory("canchas-fotos");
        try
        {
            File.WriteAllText(Path.Combine(folder.FullName, "CANCHA1.BMP"), "x");
            File.WriteAllText(Path.Combine(folder.FullName, "secreto.txt"), "x");
            Assert.Equal("image/bmp", CourtEndpoints.PhotoFile(folder.FullName, @"C:\FOTOS\CANCHAS\CANCHA1.BMP")!.Value.Type);
            foreach (var bad in new[] { @"C:\FOTOS\secreto.txt", @"..\..\Windows\win.ini", @"C:\NOEXISTE.BMP", "", ".." }) Assert.Null(CourtEndpoints.PhotoFile(folder.FullName, bad));
            Assert.Null(CourtEndpoints.PhotoFile("", @"C:\FOTOS\CANCHAS\CANCHA1.BMP"));
        }
        finally { folder.Delete(true); }
    }
}
