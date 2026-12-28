using Canchas.Api.Data;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Reports;

/// <summary>Período de la exportación de reservas; sin fechas, todas.</summary>
public record PeriodInput(DateOnly? From, DateOnly? To);
public record ReportPeriod(DateOnly From, DateOnly To);
/// <param name="GroupBy">D día, S semana, M mes, P medio de pago.</param>
public record RevenueInput(DateOnly From, DateOnly To, string GroupBy);
public record ExportResult(int Rows);
public record ReportRowDetail(string User, int Line, string Text1, string Text2, decimal Number1, decimal Number2, decimal Number3, string Version);
public record ReportRowInput(string? User, int Line, string? Text1, string? Text2, decimal Number1, decimal Number2, decimal Number3);
public record ReportRowUpdate(string? User, int Line, string? Text1, string? Text2, decimal Number1, decimal Number2, decimal Number3, string Version);
public record ReportLineRow(string User, int Line, string Text1, string Text2, decimal Number1, decimal Number2, decimal Number3);
public record StoredReport(IReadOnlyList<ReportLineRow> Rows, decimal Number1);
public record StoredTotals(decimal Number1, decimal Number2);
public record ReservedTotals(decimal Reserved, decimal Pending);
public record OccupancyReport(IReadOnlyList<CourtOccupancy> Courts, decimal Hours, decimal Available, decimal Percent);
public record DemandRow(string Text, int Count, decimal Percent);
public record DefinitionDetail(short Id, string Title, string Program, string Version);
public record DefinitionInput(short Id, string? Title, string? Program);
public record DefinitionUpdate(string? Title, string? Program, string Version);
/// <summary>Qué tiene que hacer la pantalla: abrir el listado de reservas, pedir un período o nada.</summary>
public enum ReportAction { None, ReservationList, AskPeriod }
public record DefinitionRun(ReportAction Action);

/// <summary>CONV-0015. Legado: WINF010, WREC010, WOCU010, WOCU011, RREC090, ROCU090, PINF050, TINF001. También TTMP001, de CONV-0016.</summary>
public static class ReportEndpoints
{
    record RowPosition(string User, int Line);
    static readonly string[] Weekdays = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

    public static void MapReports(this IEndpointRouteBuilder api)
    {
        var reports = api.MapGroup("/reports").WithTags("Reports");

        // BR-0057: los tres dejan los datos en la tabla temporal del usuario y no generan ningún archivo.
        reports.MapPost("/reservations", (CanchasDb db, CurrentUser user, PeriodInput p, CancellationToken ct) =>
        {
            UserReport.CheckPeriod(p.From, p.To);
            return db.WriteAsync(async d => new ExportResult(await d.FillReservationsAsync(user.Name, p.From, p.To, ct)), ct);
        }).WithName("ExportReservations");

        reports.MapPost("/occupancy", (CanchasDb db, CurrentUser user, ReportPeriod p, CancellationToken ct) =>
        {
            UserReport.CheckPeriod(p.From, p.To);
            return db.WriteAsync(async d => new ExportResult(await d.FillOccupancyAsync(user.Name, p.From, p.To, ct)), ct);
        }).WithName("StoreOccupancy");

        reports.MapPost("/revenue", (CanchasDb db, CurrentUser user, RevenueInput p, CancellationToken ct) =>
        {
            UserReport.CheckPeriod(p.From, p.To);
            new Rules().Error("groupBy", "Agrupación incorrecta", p.GroupBy is not ("D" or "S" or "M" or "P")).Check();
            return db.WriteAsync(async d => new ExportResult(await d.FillRevenueAsync(user.Name, p.From, p.To, p.GroupBy, ct)), ct);
        }).WithName("StoreRevenue");

        // BR-0092: lo último que generó el usuario, sea del informe que sea.
        reports.MapGet("/current", (CanchasDb db, CurrentUser user, string? cursor, int? limit, CancellationToken ct) => db.ReadAsync(d =>
        {
            var after = cursor is null ? int.MinValue : Paging.Decode<int>(cursor);
            return Rows(d.ReportRows.Where(r => r.User == user.Name && r.Line > after).OrderBy(r => r.Line)).ToPageAsync(limit, r => r.Line, ct);
        }, ct)).WithName("ListCurrentReport");

        reports.MapGet("/current/totals", (CanchasDb db, CurrentUser user, CancellationToken ct) => db.ReadAsync(async d =>
            await d.ReportRows.Where(r => r.User == user.Name).GroupBy(_ => 1).Select(g => new StoredTotals(g.Sum(r => r.Number1), g.Sum(r => r.Number2))).SingleOrDefaultAsync(ct) ?? new(0, 0), ct)).WithName("GetCurrentReportTotals");

        // No se pagina porque es para imprimir.
        reports.MapGet("/current/all", (CanchasDb db, CurrentUser user, CancellationToken ct) => db.ReadAsync(async d =>
        {
            var rows = await Rows(d.ReportRows.Where(r => r.User == user.Name).OrderBy(r => r.Line)).ToListAsync(ct);
            return new StoredReport(rows, rows.Sum(r => r.Number1));
        }, ct)).WithName("GetCurrentReport");

        // BR-0091
        reports.MapGet("/reserved-totals", (CanchasDb db, DateOnly from, DateOnly to, CancellationToken ct) =>
        {
            UserReport.CheckPeriod(from, to);
            return db.ReadAsync(async d => await Active(d, from, to).GroupBy(_ => 1).Select(g => new ReservedTotals(g.Sum(r => r.Price), g.Sum(r => r.Balance))).SingleOrDefaultAsync(ct) ?? new(0, 0), ct);
        }).WithName("GetReservedTotals");

        reports.MapGet("/occupancy", (CanchasDb db, DateOnly from, DateOnly to, CancellationToken ct) =>
        {
            UserReport.CheckPeriod(from, to);
            return db.ReadAsync(async d =>
            {
                var courts = await d.OccupancyAsync(from, to, ct);
                decimal hours = courts.Sum(c => c.Hours), available = courts.Sum(c => c.Available);
                return new OccupancyReport([.. courts.Select(c => c with { Hours = UserReport.Round(c.Hours), Percent = UserReport.Round(c.Percent) })],
                    UserReport.Round(hours), available, UserReport.Round(UserReport.Percent(hours, available)));
            }, ct);
        }).WithName("GetOccupancy");

        // BR-0073. by: H hora de inicio, D día de la semana.
        reports.MapGet("/demand", (CanchasDb db, DateOnly from, DateOnly to, string by, CancellationToken ct) =>
        {
            UserReport.CheckPeriod(from, to);
            new Rules().Error("by", "Agrupación incorrecta", by is not ("H" or "D")).Check();
            return db.ReadAsync(async d =>
            {
                Dictionary<string, int> counts;
                string[] texts;
                if (by == "D")
                {
                    texts = Weekdays;
                    var days = await Active(d, from, to).GroupBy(r => r.Date).Select(g => new { g.Key, Count = g.Count() }).ToListAsync(ct);
                    counts = days.GroupBy(x => Weekdays[(int)x.Key.DayOfWeek]).ToDictionary(g => g.Key, g => g.Sum(x => x.Count));
                }
                else
                {
                    texts = [.. Enumerable.Range(8, 16).Select(h => $"{h:00}:00")];   // BR-0074: las demás horas solo suman al total
                    counts = await Active(d, from, to).GroupBy(r => r.StartTime).Select(g => new { g.Key, Count = g.Count() }).ToDictionaryAsync(x => x.Key, x => x.Count, ct);
                }
                var total = counts.Values.Sum();
                return texts.Select(t => counts.GetValueOrDefault(t) is var n ? new DemandRow(t, n, UserReport.Round(UserReport.Percent(n, total))) : null!).ToList();
            }, ct);
        }).WithName("GetDemand");

        MapRows(api.MapGroup("/report-rows").WithTags("Reports"));
        MapDefinitions(api.MapGroup("/report-definitions").WithTags("ReportDefinitions"));
    }

    /// <summary>TTMP001. BR-0145: las filas de todos los usuarios; se pueden editar sin restricciones.</summary>
    static void MapRows(RouteGroupBuilder rows)
    {
        rows.MapGet("/", (CanchasDb db, string? cursor, int? limit, CancellationToken ct) => db.ReadAsync(async d =>
        {
            var q = d.ReportRows.AsQueryable();
            if (cursor is not null) { var last = Paging.Decode<RowPosition>(cursor); q = q.Where(r => string.Compare(r.User, last.User) > 0 || (r.User == last.User && r.Line > last.Line)); }
            var page = await q.OrderBy(r => r.User).ThenBy(r => r.Line).ToPageAsync(limit, r => new RowPosition(r.User, r.Line), ct);
            return new Page<ReportRowDetail>([.. page.Items.Select(Detail)], page.NextCursor);
        }, ct)).WithName("ListReportRows");

        rows.MapPost("/", (CanchasDb db, ReportRowInput input, CancellationToken ct) => db.WriteAsync(async d =>
        {
            var user = (input.User ?? "").TrimEnd();
            Validate(input.Text1, input.Text2, input.Number1, input.Number2, input.Number3).MaxLength("user", user, 10).Check();
            if (await d.ReportRows.FromSql($"SELECT * FROM TMP001 WITH (UPDLOCK, HOLDLOCK) WHERE TmpUsu = {user} AND TmpLin = {input.Line}").AnyAsync(ct)) throw new RuleException("line", "Ya existe esa línea");
            var row = new ReportRow { User = user, Line = input.Line };
            Apply(row, input.Text1, input.Text2, input.Number1, input.Number2, input.Number3);
            d.Add(row);
            await d.SaveChangesAsync(ct);
            return Detail(row);
        }, ct)).WithName("CreateReportRow");

        rows.MapPut("/", (CanchasDb db, ReportRowUpdate update, CancellationToken ct) => db.WriteAsync(async d =>
        {
            Validate(update.Text1, update.Text2, update.Number1, update.Number2, update.Number3).Check();
            var row = await LockedRow(d, update.User, update.Line, update.Version, ct);
            Apply(row, update.Text1, update.Text2, update.Number1, update.Number2, update.Number3);
            await d.SaveChangesAsync(ct);
            return Detail(row);
        }, ct)).WithName("UpdateReportRow");

        rows.MapDelete("/", (CanchasDb db, string? user, int line, string version, CancellationToken ct) => db.WriteAsync(async d =>
        {
            d.Remove(await LockedRow(d, user, line, version, ct));
            await d.SaveChangesAsync(ct);
            return Results.NoContent();
        }, ct)).Produces(204).WithName("DeleteReportRow");
    }

    static Rules Validate(string? text1, string? text2, params decimal[] numbers) => new Rules().MaxLength("text1", text1 ?? "", 40).MaxLength("text2", text2 ?? "", 40)
        .Error("number1", OutOfRange, Math.Abs(numbers[0]) >= Limit).Error("number2", OutOfRange, Math.Abs(numbers[1]) >= Limit).Error("number3", OutOfRange, Math.Abs(numbers[2]) >= Limit);
    const decimal Limit = 1_000_000_000;
    const string OutOfRange = "El número está fuera de rango";

    static void Apply(ReportRow r, string? text1, string? text2, decimal number1, decimal number2, decimal number3)
    {
        r.Text1 = (text1 ?? "").TrimEnd(); r.Text2 = (text2 ?? "").TrimEnd(); r.Number1 = UserReport.Round(number1); r.Number2 = UserReport.Round(number2); r.Number3 = UserReport.Round(number3);
    }

    static async Task<ReportRow> LockedRow(CanchasDb d, string? user, int line, string version, CancellationToken ct)
    {
        var row = await d.ReportRows.FromSql($"SELECT * FROM TMP001 WITH (UPDLOCK) WHERE TmpUsu = {user ?? ""} AND TmpLin = {line}").SingleOrDefaultAsync(ct) ?? throw new NotFoundException("La línea no existe.");
        Versioning.Check(version, Detail(row).Version);
        return row;
    }

    static ReportRowDetail Detail(ReportRow r) => new(r.User, r.Line, r.Text1, r.Text2, r.Number1, r.Number2, r.Number3, Versioning.Of(r.Text1, r.Text2, r.Number1, r.Number2, r.Number3));

    static IQueryable<ReportLineRow> Rows(IQueryable<ReportRow> q) => q.Select(r => new ReportLineRow(r.User, r.Line, r.Text1, r.Text2, r.Number1, r.Number2, r.Number3));

    static IQueryable<Reservation> Active(CanchasDb d, DateOnly from, DateOnly to)
    {
        DateTime first = from.ToDateTime(TimeOnly.MinValue), last = to.ToDateTime(TimeOnly.MinValue);
        return d.Reservations.Where(r => r.Date >= first && r.Date <= last && r.Status != "C");
    }

    /// <summary>TINF001 y PINF050.</summary>
    static void MapDefinitions(RouteGroupBuilder definitions)
    {
        definitions.MapGet("/", (CanchasDb db, string? cursor, int? limit, CancellationToken ct) => db.ReadAsync(async d =>
        {
            var after = cursor is null ? short.MinValue : Paging.Decode<short>(cursor);
            var page = await d.ReportDefinitions.Where(i => i.Id > after).OrderBy(i => i.Id).ToPageAsync(limit, i => i.Id, ct);
            return new Page<DefinitionDetail>([.. page.Items.Select(Detail)], page.NextCursor);
        }, ct)).WithName("ListReportDefinitions");

        definitions.MapPost("/", (CanchasDb db, DefinitionInput input, CancellationToken ct) => db.WriteAsync(async d =>
        {
            Validate(input.Title, input.Program).Range("id", input.Id, 0, 999).Check();
            if (await d.ReportDefinitions.FromSql($"SELECT * FROM INF001 WITH (UPDLOCK, HOLDLOCK) WHERE InfCod = {input.Id}").AnyAsync(ct)) throw new RuleException("id", "Ya existe un informe con ese código");
            var row = new ReportDefinition { Id = input.Id, Title = (input.Title ?? "").TrimEnd(), Program = (input.Program ?? "").TrimEnd() };
            d.Add(row);
            await d.SaveChangesAsync(ct);
            return Detail(row);
        }, ct)).WithName("CreateReportDefinition");

        definitions.MapPut("/{id}", (CanchasDb db, short id, DefinitionUpdate update, CancellationToken ct) => db.WriteAsync(async d =>
        {
            Validate(update.Title, update.Program).Check();
            var row = await Locked(d, id, update.Version, ct);
            row.Title = (update.Title ?? "").TrimEnd(); row.Program = (update.Program ?? "").TrimEnd();
            await d.SaveChangesAsync(ct);
            return Detail(row);
        }, ct)).WithName("UpdateReportDefinition");

        definitions.MapDelete("/{id}", (CanchasDb db, short id, string version, CancellationToken ct) => db.WriteAsync(async d =>
        {
            d.Remove(await Locked(d, id, version, ct));
            await d.SaveChangesAsync(ct);
            return Results.NoContent();
        }, ct)).Produces(204).WithName("DeleteReportDefinition");

        // BR-0064: lista cerrada de programas; con otro no pasa nada.
        definitions.MapPost("/{id}/run", async (CanchasDb db, CurrentUser user, short id, ReportPeriod p, CancellationToken ct) =>
        {
            UserReport.CheckPeriod(p.From, p.To);
            var program = await db.ReadAsync(d => d.ReportDefinitions.Where(i => i.Id == id).Select(i => i.Program).SingleOrDefaultAsync(ct), ct);
            if (string.IsNullOrWhiteSpace(program)) throw new RuleException("id", "El informe no esta configurado");
            switch (program.ToUpperInvariant())
            {
                case "POCU050": await db.WriteAsync(d => d.FillOccupancyAsync(user.Name, p.From, p.To, ct), ct); break;
                case "PRES071": await db.WriteAsync(d => d.FillReservationsAsync(user.Name, p.From, p.To, ct), ct); break;
                case "RRES095": return new DefinitionRun(ReportAction.ReservationList);
                case "WINF011": return new DefinitionRun(ReportAction.AskPeriod);
            }
            return new DefinitionRun(ReportAction.None);
        }).WithName("RunReportDefinition");
    }

    static Rules Validate(string? title, string? program) => new Rules().MaxLength("title", title ?? "", 40).MaxLength("program", program ?? "", 20);

    static async Task<ReportDefinition> Locked(CanchasDb d, short id, string version, CancellationToken ct)
    {
        var row = await d.ReportDefinitions.FromSql($"SELECT * FROM INF001 WITH (UPDLOCK) WHERE InfCod = {id}").SingleOrDefaultAsync(ct) ?? throw new NotFoundException("El informe no existe.");
        Versioning.Check(version, Detail(row).Version);
        return row;
    }

    static DefinitionDetail Detail(ReportDefinition i) => new(i.Id, i.Title, i.Program, Versioning.Of(i.Title, i.Program));
}
