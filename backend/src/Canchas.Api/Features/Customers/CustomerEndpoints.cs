using Canchas.Api.Data;
using Canchas.Api.Platform;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Customers;

public record CustomerRow(int Id, string Name, string Phone, string Email, decimal Debt, int ReservationCount, DateOnly? LastReservationOn);
public record CustomerDetail(int Id, string Name, string Phone, string Email, string Notes, decimal Debt, DateOnly? LastReservationOn, int ReservationCount, DateOnly CreatedOn, string Version);
public record CustomerInput(string Name, string Phone, string? Email, string? Notes);
public record CustomerUpdate(CustomerInput Customer, string Version);
public record CustomerSaved(CustomerDetail Customer, IReadOnlyList<string> Warnings);
public record HistoryRow(int Id, DateOnly Date, string StartTime, string EndTime, string CourtName, decimal Price, decimal Paid, decimal Balance, string Status);
public record HistorySummary(decimal Price, decimal Paid, decimal Balance);
public record RecalculateResult(int Customers);
public record ImportResult(IReadOnlyList<ImportRow> Rows, int New, int Existing, int Errors);

/// <summary>CONV-0002. Legado: TCLI001, WCLI010, WCLI020, WCLI030, PCLI050 a PCLI053.</summary>
public static class CustomerEndpoints
{
    public static void MapCustomers(this IEndpointRouteBuilder api)
    {
        var customers = api.MapGroup("/customers").WithTags("Customers");

        customers.MapGet("/", (CanchasDb db, string? name, string? phone, string? cursor, int? limit, CancellationToken ct) => db.ReadAsync(d =>
        {
            // BR-0048. Como en el legado, % y _ escritos por el usuario funcionan como comodines.
            var q = d.Customers.AsQueryable();
            if (!string.IsNullOrWhiteSpace(name)) { var like = $"%{name.Trim()}%"; q = q.Where(c => EF.Functions.Like((string)(object)c.Name, EF.Parameter(like))); }
            if (!string.IsNullOrWhiteSpace(phone)) { var like = $"{phone.Trim()}%"; q = q.Where(c => EF.Functions.Like((string)(object)c.Phone, EF.Parameter(like))); }
            if (cursor is not null) { var last = Paging.Decode<int>(cursor); q = q.Where(c => c.Id > last); }
            return q.OrderBy(c => c.Id).Select(c => new CustomerRow(c.Id, c.Name, c.Phone, c.Email, c.Debt, c.ReservationCount,
                c.LastReservationOn == CanchasDb.EmptyDate ? null : DateOnly.FromDateTime(c.LastReservationOn))).ToPageAsync(limit, c => c.Id, ct);
        }, ct)).WithName("ListCustomers");

        customers.MapGet("/last", async (CanchasDb db, CancellationToken ct) =>
            Detail(await db.ReadAsync(d => d.Customers.OrderByDescending(c => c.Id).FirstOrDefaultAsync(ct), ct) ?? throw Missing())).WithName("GetLastCustomer").WithSummary("El cliente de mayor código (BR-0114).");

        customers.MapGet("/{id}", async (CanchasDb db, int id, CancellationToken ct) =>
            Detail(await db.ReadAsync(d => d.Customers.SingleOrDefaultAsync(c => c.Id == id, ct), ct) ?? throw Missing())).WithName("GetCustomer");

        customers.MapPost("/", async (CanchasDb db, CustomerInput input, CancellationToken ct) =>
        {
            Validate(input).Check();
            await db.ReadAsync(async d => { await CheckPhone(d, 0, input.Phone, ct); return 0; }, ct);   // no gastar un número si ya se sabe que está repetido
            var customer = New(await db.NextNumberAsync("CLI", ct: ct), input);   // BR-0041
            await db.WriteAsync(async d =>
            {
                await LockPhones(d, ct);
                await CheckPhone(d, customer.Id, customer.Phone, ct);
                d.Add(customer);
                return await d.SaveChangesAsync(ct);
            }, ct);
            return new CustomerSaved(Detail(customer), []);
        }).Idempotent().WithName("CreateCustomer");

        customers.MapPut("/{id}", (CanchasDb db, int id, CustomerUpdate update, CancellationToken ct) => db.WriteAsync(async d =>
        {
            Validate(update.Customer).Check();
            await LockPhones(d, ct);
            var customer = await d.Customers.FromSql($"SELECT * FROM CLI001 WITH (UPDLOCK) WHERE CliCod = {id}").SingleOrDefaultAsync(ct) ?? throw Missing();
            Versioning.Check(update.Version, VersionOf(customer));
            Apply(customer, update.Customer);
            await CheckPhone(d, id, customer.Phone, ct);
            await d.SaveChangesAsync(ct);   // solo graba las columnas que cambiaron: no pisa la deuda (BR-0044)
            return new CustomerSaved(Detail(customer), customer.Debt > 0 ? ["El cliente tiene deuda"] : []);   // BR-0045
        }, ct)).WithName("UpdateCustomer");

        customers.MapDelete("/{id}", async (CanchasDb db, int id, CancellationToken ct) =>
        {
            var hasReservations = new RuleException("id", "El cliente tiene reservas, no se puede eliminar");   // BR-0046, BR-0049
            if (await db.ReadAsync(d => d.Reservations.AnyAsync(r => r.CustomerId == id, ct), ct)) throw hasReservations;
            try
            {
                if (await db.WriteAsync(d => d.Customers.Where(c => c.Id == id).ExecuteDeleteAsync(ct), ct) == 0) throw Missing();
            }
            catch (SqlException e) when (e.Number == 547) { throw hasReservations; }   // entró una reserva en el medio: la frena la FK
            return Results.NoContent();
        }).Produces(204).WithName("DeleteCustomer");

        customers.MapGet("/{id}/reservations", (CanchasDb db, int id, string? cursor, int? limit, CancellationToken ct) => db.ReadAsync(d =>
        {
            var q = d.Reservations.Where(r => r.CustomerId == id);   // BR-0050
            if (cursor is not null) { var last = Paging.Decode<int>(cursor); q = q.Where(r => r.Id > last); }
            return q.OrderBy(r => r.Id).Select(r => new HistoryRow(r.Id, DateOnly.FromDateTime(r.Date), r.StartTime, r.EndTime, r.Court.Name, r.Price, r.Paid, r.Balance, r.Status)).ToPageAsync(limit, r => r.Id, ct);
        }, ct)).WithName("ListCustomerReservations");

        customers.MapGet("/{id}/reservations/summary", (CanchasDb db, int id, CancellationToken ct) => db.ReadAsync(async d =>
            await d.Reservations.Where(r => r.CustomerId == id && r.Status != "C").GroupBy(r => r.CustomerId)
                .Select(g => new HistorySummary(g.Sum(r => r.Price), g.Sum(r => r.Paid), g.Sum(r => r.Balance))).SingleOrDefaultAsync(ct) ?? new(0, 0, 0), ct)).WithName("GetCustomerSummary");

        customers.MapPost("/recalculate-debt", (CanchasDb db, CancellationToken ct) => db.WriteAsync(async d =>
            // BR-0051: la deuda excluye las canceladas, la cantidad las incluye.
            new RecalculateResult(await d.Database.ExecuteSqlAsync($"""
                UPDATE c SET CliDeu = ISNULL(r.Deuda, 0), CliCanRes = ISNULL(r.Cantidad, 0)
                FROM CLI001 c LEFT JOIN (
                    SELECT CliCod, SUM(CASE WHEN ResEst <> 'C' THEN ResSal ELSE 0 END) AS Deuda, COUNT(*) AS Cantidad
                    FROM RES001 WITH (NOLOCK) GROUP BY CliCod) r ON r.CliCod = c.CliCod
                """, ct)), ct)).WithName("RecalculateDebt");

        // El encabezado X-Canchas-Client ya impide que otro sitio envíe el formulario.
        customers.MapPost("/import/preview", async (CanchasDb db, IFormFile file, CancellationToken ct) =>
        {
            var bytes = await Read(file, ct);
            return Result(CustomerImport.Parse(bytes, await db.ReadAsync(d => Phones(d, ct), ct)));
        }).DisableAntiforgery().WithName("PreviewCustomerImport").WithSummary("Clasifica las filas del CSV sin grabar nada.");

        customers.MapPost("/import", async (CanchasDb db, IFormFile file, CancellationToken ct) =>
        {
            var bytes = await Read(file, ct);
            var planned = CustomerImport.Parse(bytes, await db.ReadAsync(d => Phones(d, ct), ct)).Count(r => r.Status == ImportStatus.New);
            var number = planned == 0 ? 0 : await db.NextNumberAsync("CLI", planned, ct);
            return await db.WriteAsync(async d =>
            {
                await LockPhones(d, ct);
                var rows = CustomerImport.Parse(bytes, await Phones(d, ct));
                var add = rows.Where(r => r.Status == ImportStatus.New).ToList();
                if (add.Count > planned) throw new ConflictException("record_changed", "Los clientes cambiaron durante la importación. Intente de nuevo.");
                d.AddRange(add.Select((r, i) => New(number + i, new(r.Name, r.Phone, r.Email, r.Notes))));
                await d.SaveChangesAsync(ct);
                return Result(rows);
            }, ct);
        }).DisableAntiforgery().Idempotent().WithName("ImportCustomers");
    }

    public static Rules Validate(CustomerInput c) => new Rules()
        .Error("name", "Falta el nombre", string.IsNullOrWhiteSpace(c.Name)).MaxLength("name", c.Name ?? "", 40)
        .Error("phone", "El telefono es obligatorio", string.IsNullOrWhiteSpace(c.Phone)).MaxLength("phone", c.Phone ?? "", 20)
        .MaxLength("email", c.Email ?? "", 60).MaxLength("notes", c.Notes ?? "", 200);

    // BR-0043. CliTel no puede tener un índice único (ya hay repetidos): este bloqueo ordena las altas web entre sí, sin frenar al legado.
    static Task LockPhones(CanchasDb d, CancellationToken ct) => d.AppLockAsync("canchas:CliTel", ct);

    static async Task CheckPhone(CanchasDb d, int id, string phone, CancellationToken ct)
    {
        // NOLOCK como PCLI051: recorre la tabla y no debe esperar a una fila que el legado tenga tomada.
        var others = await d.Database.SqlQuery<int>($"SELECT CliCod AS Value FROM CLI001 WITH (NOLOCK) WHERE CliTel = CAST({phone} AS char(20)) AND CliCod <> {id}").ToListAsync(ct);
        if (others.Count > 0) throw new RuleException("phone", "Ya existe un cliente con ese telefono");
    }

    static Task<List<string>> Phones(CanchasDb d, CancellationToken ct) => d.Database.SqlQuery<string>($"SELECT RTRIM(CliTel) AS Value FROM CLI001 WITH (NOLOCK)").ToListAsync(ct);

    static async Task<byte[]> Read(IFormFile file, CancellationToken ct)
    {
        if (file.Length > CustomerImport.MaxBytes) throw new RuleException("file", "El archivo supera los 5 MB");
        using var memory = new MemoryStream();
        await file.CopyToAsync(memory, ct);
        return memory.ToArray();
    }

    static ImportResult Result(List<ImportRow> rows) => new(rows, rows.Count(r => r.Status == ImportStatus.New), rows.Count(r => r.Status == ImportStatus.Existing), rows.Count(r => r.Status == ImportStatus.Error));

    static NotFoundException Missing() => new("El cliente no existe.");

    static Customer New(int id, CustomerInput input)
    {
        var customer = new Customer { Id = id, CreatedOn = DateTime.Today, LastReservationOn = CanchasDb.EmptyDate };
        Apply(customer, input);
        return customer;
    }

    static void Apply(Customer customer, CustomerInput c)
    {
        customer.Name = c.Name.TrimEnd(); customer.Phone = c.Phone.TrimEnd(); customer.Email = (c.Email ?? "").TrimEnd(); customer.Notes = (c.Notes ?? "").TrimEnd();
    }

    static string VersionOf(Customer c) => Versioning.Of(c.Name, c.Phone, c.Email, c.Notes);

    static CustomerDetail Detail(Customer c) => new(c.Id, c.Name, c.Phone, c.Email, c.Notes, c.Debt, c.LastReservationOn == CanchasDb.EmptyDate ? null : DateOnly.FromDateTime(c.LastReservationOn), c.ReservationCount, DateOnly.FromDateTime(c.CreatedOn), VersionOf(c));
}
