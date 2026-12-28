using Canchas.Api.Data;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Menu;

public record MenuEntry(short Id, short Order, string Title, string Program);
public record MenuOptionDetail(short Id, string Title, string Program, short Order, bool Active, string Version);
/// <param name="Active">Null: activa.</param>
public record MenuOptionInput(short Id, string? Title, string? Program, short Order, bool? Active);
public record MenuOptionUpdate(string? Title, string? Program, short Order, bool Active, string Version);
/// <param name="Date">Null: fecha vacía.</param>
public record LogInput(DateOnly? Date, string? Time, string? User, string? Program, string? Text);
public record LogRow(long Id, DateOnly Date, string Time, string User, string Program, string Text);

/// <summary>CONV-0016. Legado: WMNU010, TMNU001, TLOG001. Qué abre cada programa lo resuelve la pantalla.</summary>
public static class MenuEndpoints
{
    record Position(short Order, short Id);

    public static void MapMenu(this IEndpointRouteBuilder api)
    {
        var options = api.MapGroup("/menu-options").WithTags("Menu");

        options.MapGet("/", (CanchasDb db, string? cursor, int? limit, CancellationToken ct) => db.ReadAsync(async d =>
        {
            var after = cursor is null ? short.MinValue : Paging.Decode<short>(cursor);
            var page = await d.MenuOptions.Where(m => m.Id > after).OrderBy(m => m.Id).ToPageAsync(limit, m => m.Id, ct);
            return new Page<MenuOptionDetail>([.. page.Items.Select(Detail)], page.NextCursor);
        }, ct)).WithName("ListMenuOptions");

        // BR-0070
        options.MapGet("/active", (CanchasDb db, string? cursor, int? limit, CancellationToken ct) => db.ReadAsync(d =>
        {
            var q = d.MenuOptions.Where(m => m.Active == "S");
            if (cursor is not null) { var last = Paging.Decode<Position>(cursor); q = q.Where(m => m.Order > last.Order || (m.Order == last.Order && m.Id > last.Id)); }
            return q.OrderBy(m => m.Order).ThenBy(m => m.Id).Select(m => new MenuEntry(m.Id, m.Order, m.Title, m.Program)).ToPageAsync(limit, m => new Position(m.Order, m.Id), ct);
        }, ct)).WithName("ListActiveMenuOptions");

        options.MapPost("/", (CanchasDb db, MenuOptionInput input, CancellationToken ct) => db.WriteAsync(async d =>
        {
            Validate(input.Title, input.Program, input.Order).Range("id", input.Id, 0, 999).Check();
            if (await d.MenuOptions.FromSql($"SELECT * FROM MNU001 WITH (UPDLOCK, HOLDLOCK) WHERE MnuCod = {input.Id}").AnyAsync(ct)) throw new RuleException("id", "Ya existe una opción con ese código");
            var row = new MenuOption { Id = input.Id };
            Apply(row, input.Title, input.Program!, input.Order, input.Active ?? true);   // BR-0069
            d.Add(row);
            await d.SaveChangesAsync(ct);
            return Detail(row);
        }, ct)).WithName("CreateMenuOption");

        options.MapPut("/{id}", (CanchasDb db, short id, MenuOptionUpdate update, CancellationToken ct) => db.WriteAsync(async d =>
        {
            Validate(update.Title, update.Program, update.Order).Check();
            var row = await Locked(d, id, update.Version, ct);
            Apply(row, update.Title, update.Program!, update.Order, update.Active);
            await d.SaveChangesAsync(ct);
            return Detail(row);
        }, ct)).WithName("UpdateMenuOption");

        options.MapDelete("/{id}", (CanchasDb db, short id, string version, CancellationToken ct) => db.WriteAsync(async d =>
        {
            d.Remove(await Locked(d, id, version, ct));
            await d.SaveChangesAsync(ct);
            return Results.NoContent();
        }, ct)).Produces(204).WithName("DeleteMenuOption");

        var logs = api.MapGroup("/logs").WithTags("Logs");

        logs.MapGet("/", (CanchasDb db, string? cursor, int? limit, CancellationToken ct) => db.ReadAsync(d =>
        {
            var q = d.LogEntries.AsQueryable();
            if (cursor is not null) { decimal before = Paging.Decode<long>(cursor); q = q.Where(l => l.Id < before); }
            return q.OrderByDescending(l => l.Id).Select(l => new LogRow((long)l.Id, DateOnly.FromDateTime(l.Date), l.Time, l.User, l.Program, l.Text)).ToPageAsync(limit, l => l.Id, ct);
        }, ct)).WithName("ListLogs");

        // TLOG001 deja agregar líneas a mano, sin validar nada.
        logs.MapPost("/", (CanchasDb db, LogInput input, CancellationToken ct) => db.WriteAsync(async d =>
        {
            new Rules().Error("date", "La fecha está fuera de rango", input.Date is { Year: < 1753 })
                .MaxLength("time", input.Time ?? "", 8).MaxLength("user", input.User ?? "", 10).MaxLength("program", input.Program ?? "", 20).MaxLength("text", input.Text ?? "", 250).Check();
            var row = new LogEntry
            {
                Date = input.Date?.ToDateTime(TimeOnly.MinValue) ?? CanchasDb.EmptyDate, Time = (input.Time ?? "").TrimEnd(), User = (input.User ?? "").TrimEnd(),
                Program = (input.Program ?? "").TrimEnd(), Text = (input.Text ?? "").TrimEnd(),
            };
            d.Add(row);
            await d.SaveChangesAsync(ct);
            return new LogRow((long)row.Id, DateOnly.FromDateTime(row.Date), row.Time, row.User, row.Program, row.Text);
        }, ct)).Idempotent().WithName("CreateLog");

        // BR-0066
        logs.MapPut("/{id}", (long id) => { throw new RuleException("id", "El log no se modifica"); }).WithName("UpdateLog").WithSummary("Siempre se rechaza.");
        logs.MapDelete("/{id}", (long id) => { throw new RuleException("id", "El log no se modifica"); }).WithName("DeleteLog").WithSummary("Siempre se rechaza.");
    }

    static Rules Validate(string? title, string? program, short order) => new Rules().MaxLength("title", title ?? "", 40)
        .Error("program", "Falta el programa", string.IsNullOrWhiteSpace(program)).MaxLength("program", program ?? "", 20).Range("order", order, 0, 999);

    static void Apply(MenuOption m, string? title, string program, short order, bool active)
    {
        m.Title = (title ?? "").TrimEnd(); m.Program = program.TrimEnd(); m.Order = order; m.Active = active ? "S" : "N";
    }

    static async Task<MenuOption> Locked(CanchasDb d, short id, string version, CancellationToken ct)
    {
        var row = await d.MenuOptions.FromSql($"SELECT * FROM MNU001 WITH (UPDLOCK) WHERE MnuCod = {id}").SingleOrDefaultAsync(ct) ?? throw new NotFoundException("La opción no existe.");
        Versioning.Check(version, Detail(row).Version);
        return row;
    }

    static MenuOptionDetail Detail(MenuOption m) => new(m.Id, m.Title, m.Program, m.Order, m.Active == "S", Versioning.Of(m.Title, m.Program, m.Order, m.Active));
}
