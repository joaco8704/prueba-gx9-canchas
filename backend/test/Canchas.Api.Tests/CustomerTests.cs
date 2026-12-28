using System.Net;
using System.Text;
using Canchas.Api.Data;
using Canchas.Api.Features.Customers;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;
using static System.Net.Http.HttpMethod;

namespace Canchas.Api.Tests;

/// <summary>CONV-0002, sección 9.</summary>
public class CustomerTests(TestApp app) : ApiScenario(app)
{
    const string Customers = "/api/v1/customers";
    static readonly CustomerInput Valid = new("Juan Pérez", "T-099111", "juan@example.com", "Zurdo");

    static Customer Row(int id, string name, string phone, decimal debt = 0, int count = 0) => new() { Id = id, Name = name, Phone = phone, Debt = debt, ReservationCount = count, LastReservationOn = CanchasDb.EmptyDate, CreatedOn = DateTime.Today };
    static MultipartFormDataContent File(byte[] bytes) => new() { { new ByteArrayContent(bytes), "file", "clientes.csv" } };
    static MultipartFormDataContent File(string text) => File(Encoding.UTF8.GetBytes(text));
    async Task<List<CustomerRow>> Search(string query) => [.. (await Get<Page<CustomerRow>>($"{Customers}?{query}")).Items];

    [Fact]
    public async Task TC01_TC04_New_customer_takes_the_next_number_and_starts_empty()
    {
        await SetNumber("CLI", 900020);
        var saved = (await Ok<CustomerSaved>(Post, Customers, Valid)).Customer;
        Assert.Equal((900021, 0m, 0, (DateOnly?)null, DateOnly.FromDateTime(DateTime.Today)), (saved.Id, saved.Debt, saved.ReservationCount, saved.LastReservationOn, saved.CreatedOn));
        Assert.Equal(saved, await Get<CustomerDetail>($"{Customers}/900021"));
        Assert.Equal(CanchasDb.EmptyDate, (await Db(d => d.Customers.SingleAsync(c => c.Id == 900021))).LastReservationOn);
        Assert.Equal(["Name", "Phone", "Email", "Notes"], typeof(CustomerInput).GetProperties().Select(p => p.Name));
    }

    [Fact]
    public async Task TC02_TC03_Name_and_unique_phone_are_required()
    {
        await Insert(Row(900001, "Otro", "T-1"), Row(900002, "Mismo", "T-2"));
        await Rejected(Post, Customers, Valid with { Name = "" }, "Falta el nombre");
        await Rejected(Post, Customers, Valid with { Phone = "" }, "El telefono es obligatorio");
        await Rejected(Post, Customers, Valid with { Phone = "T-1" }, "Ya existe un cliente con ese telefono");
        var c = await Get<CustomerDetail>($"{Customers}/900002");
        await Rejected(Put, $"{Customers}/900002", new CustomerUpdate(Valid with { Phone = "T-1" }, c.Version), "Ya existe un cliente con ese telefono");
        Assert.Equal("Nuevo nombre", (await Ok<CustomerSaved>(Put, $"{Customers}/900002", new CustomerUpdate(new("Nuevo nombre", "T-2", "", ""), c.Version))).Customer.Name);
    }

    [Fact]
    public async Task Two_simultaneous_customers_with_the_same_phone_create_only_one()
    {
        var results = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => Send(Post, Customers, Valid)));
        Assert.Single(results, r => r.IsSuccessStatusCode);
        Assert.Single(await Search("phone=T-099111"));
    }

    [Fact]
    public async Task TC05_Editing_a_customer_with_debt_warns_and_does_not_overwrite_the_debt()
    {
        await Insert(Row(900001, "Deudor", "T-1", debt: 500, count: 1));
        var c = await Get<CustomerDetail>($"{Customers}/900001");
        await Db(d => d.Customers.Where(x => x.Id == 900001).ExecuteUpdateAsync(s => s.SetProperty(x => x.Debt, 800)));   // el legado registra otra reserva
        var saved = await Ok<CustomerSaved>(Put, $"{Customers}/900001", new CustomerUpdate(new("Deudor 2", "T-1", "", ""), c.Version));
        Assert.Equal(["El cliente tiene deuda"], saved.Warnings);
        Assert.Equal(800, (await Get<CustomerDetail>($"{Customers}/900001")).Debt);
    }

    [Fact]
    public async Task TC06_TC09_Customer_with_any_booking_cannot_be_deleted()
    {
        await Insert(Row(900001, "Con reserva", "T-1"), Row(900002, "Sin reservas", "T-2"));
        await Insert(Booking(900001, 1, 900001, 1000, status: "C", balance: 0));
        await Rejected(Delete, $"{Customers}/900001", null, "El cliente tiene reservas, no se puede eliminar");
        Assert.Equal(HttpStatusCode.NoContent, (await Send(Delete, $"{Customers}/900002")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await Http.GetAsync($"{Customers}/900002")).StatusCode);
    }

    [Fact]
    public async Task TC08_Search_by_part_of_the_name_and_start_of_the_phone()
    {
        await Insert(Row(900001, "Juan Xperez", "T-099111"), Row(900002, "Ana Xperez", "T-098222"));
        Assert.Equal([900001], (await Search("name=xpere&phone=T-099")).Select(c => c.Id));
        Assert.Equal([900001, 900002], (await Search("name=XPEREZ")).Select(c => c.Id));
        Assert.Empty(await Search("phone=099111"));
        Assert.Equal(50, (await Search("name=")).Count);
    }

    [Fact]
    public async Task TC10_History_lists_everything_and_totals_exclude_cancelled()
    {
        await Insert(Row(900001, "Historial", "T-1"));
        await Insert(Booking(900001, 1, 900001, 1000, status: "S", paymentStatus: "P", paid: 400), Booking(900002, 1, 900001, 500, status: "C"));
        var page = await Get<Page<HistoryRow>>($"{Customers}/900001/reservations?limit=1");
        Assert.Equal((900001, "Cancha 1"), (page.Items.Single().Id, page.Items.Single().CourtName));
        Assert.Equal(900002, (await Get<Page<HistoryRow>>($"{Customers}/900001/reservations?limit=1&cursor={page.NextCursor}")).Items.Single().Id);
        Assert.Equal(new HistorySummary(1000, 400, 600), await Get<HistorySummary>($"{Customers}/900001/reservations/summary"));
    }

    [Fact]
    public async Task TC11_Recalculate_sets_debt_without_cancelled_and_count_with_them()
    {
        await Insert(Row(900001, "Recalcular", "T-1", 9999, 9), Row(900002, "Sin reservas", "T-2", 50, 3));
        await Insert(Booking(900001, 1, 900001, 600), Booking(900002, 1, 900001, 200, status: "C"));
        await Ok<RecalculateResult>(Post, Customers + "/recalculate-debt");
        var c = await Get<CustomerDetail>($"{Customers}/900001");
        Assert.Equal((600m, 2), (c.Debt, c.ReservationCount));
        c = await Get<CustomerDetail>($"{Customers}/900002");
        Assert.Equal((0m, 0), (c.Debt, c.ReservationCount));
        Assert.Equal(await Db(d => d.Reservations.Where(r => r.Status != "C").SumAsync(r => r.Balance)), await Db(d => d.Customers.SumAsync(x => x.Debt)));
    }

    [Fact]
    public async Task TC12_TC13_Import_previews_without_saving_and_then_creates_only_new_customers()
    {
        await SetNumber("CLI", 900100);
        await Insert(Row(900001, "Existente", "T-1"));
        const string csv = "Nombre;Teléfono;Email;Observaciones\r\nNuevo Ñandú;T-9;n@example.com;\"Paga; en efectivo\"\r\nOtro;T-1;;\r\n;T-8;;\r\n";
        var before = await Db(d => d.Customers.CountAsync());

        var preview = await Ok<ImportResult>(Post, Customers + "/import/preview", File(csv));
        Assert.Equal([ImportStatus.New, ImportStatus.Existing, ImportStatus.Error], preview.Rows.Select(r => r.Status));
        Assert.Equal("Falta el nombre", preview.Rows[2].Message);
        Assert.Equal(before, await Db(d => d.Customers.CountAsync()));

        var key = Guid.NewGuid().ToString();
        var result = await Ok<ImportResult>(Post, Customers + "/import", File(csv), key);
        await Ok<ImportResult>(Post, Customers + "/import", File(csv), key);
        Assert.Equal((1, 1, 1), (result.New, result.Existing, result.Errors));
        Assert.Equal(before + 1, await Db(d => d.Customers.CountAsync()));
        var created = await Get<CustomerDetail>($"{Customers}/900101");
        Assert.Equal(("Nuevo Ñandú", "T-9", "n@example.com", "Paga; en efectivo"), (created.Name, created.Phone, created.Email, created.Notes));
    }

    [Fact]
    public async Task Import_of_the_maximum_size_finishes_quickly()
    {
        await SetNumber("CLI", 900100);
        var csv = new StringBuilder("nombre,telefono\n");
        for (var i = 0; i < CustomerImport.MaxRows; i++) csv.Append($"Masivo {i},M-{i}\n");
        var clock = System.Diagnostics.Stopwatch.StartNew();
        Assert.Equal(CustomerImport.MaxRows, (await Ok<ImportResult>(Post, Customers + "/import", File(csv.ToString()))).New);
        Assert.True(clock.Elapsed.TotalSeconds < 15, $"Tardó {clock.Elapsed.TotalSeconds:0.0} s");
        await Rejected(Post, Customers + "/import/preview", File(csv.Append("Uno más,M-x\n").ToString()), "más de 5000 filas");
    }
}

public class CustomerImportTests
{
    static List<ImportRow> Parse(string text, params string[] phones) => CustomerImport.Parse(Encoding.UTF8.GetBytes(text), phones);

    [Fact]
    public void File_without_titles_uses_the_agreed_order_and_any_separator()
    {
        Assert.Equal(("Ana", "1", "a@b.c", "obs"), Parse("Ana,1,a@b.c,obs").Select(r => (r.Name, r.Phone, r.Email, r.Notes)).Single());
        Assert.Equal(("Ana", "1"), Parse("Telefono\tNombre y apellido\n1\tAna").Select(r => (r.Name, r.Phone)).Single());
    }

    [Fact]
    public void Windows_1252_files_from_excel_keep_accents() =>
        Assert.Equal("Muñoz", CustomerImport.Parse(CodePagesEncodingProvider.Instance.GetEncoding(1252)!.GetBytes("Muñoz;1"), []).Single().Name);

    [Fact]
    public void Repeated_phone_in_the_file_is_created_once() =>
        Assert.Equal([ImportStatus.New, ImportStatus.Existing], Parse("A;1\nB;1").Select(r => r.Status));

    [Fact]
    public void Bad_rows_explain_the_problem()
    {
        var rows = Parse("Largo;" + new string('9', 21) + "\nExcel;5,49E+11\nBien;2");
        Assert.Contains("20 caracteres", rows[0].Message);
        Assert.Contains("notación científica", rows[1].Message);
        Assert.Equal((3, ImportStatus.New), (rows[2].Line, rows[2].Status));
        Assert.Throws<RuleException>(() => Parse(""));
    }
}
