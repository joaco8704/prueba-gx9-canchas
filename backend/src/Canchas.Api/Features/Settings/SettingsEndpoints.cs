using System.Text.RegularExpressions;
using Canchas.Api.Data;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Settings;

public record ParametersInput(short Id, string? CompanyName, string OpeningTime, string ClosingTime, string? ExportDirectory, string? BackupDirectory, short DepositPercent, short CalendarCourts);
public record ParametersDetail(ParametersInput Parameters, string Version);
public record ParametersUpdate(ParametersInput Parameters, string Version);
public record NumeratorDetail(string Code, string Description, int LastNumber, string Version);
public record NumeratorInput(string Code, string Description, int LastNumber);
public record NumeratorUpdate(string Description, int LastNumber, string Version);

/// <summary>CONV-0017. Legado: TPAR001 y TNUM001.</summary>
public static partial class SettingsEndpoints
{
    [GeneratedRegex(@"^\d{2}:\d{2}$")]
    private static partial Regex Time();

    // BR-0087: valores del alta, cuando la fila todavía no existe.
    static readonly Parameters Defaults = new() { Id = 1, OpeningTime = "08:00", ClosingTime = "24:00", CalendarCourts = 6 };

    public static void MapSettings(this IEndpointRouteBuilder api)
    {
        var parameters = api.MapGroup("/parameters").WithTags("Parameters");

        parameters.MapGet("/", async (CanchasDb db, CancellationToken ct) =>
            Detail(await db.ReadAsync(d => d.Parameters.SingleOrDefaultAsync(p => p.Id == 1, ct), ct) ?? Defaults)).WithName("GetParameters");

        parameters.MapPut("/", (CanchasDb db, ParametersUpdate update, CancellationToken ct) => db.WriteAsync(async d =>
        {
            var p = update.Parameters;
            new Rules().Error("id", "El codigo de parametros es siempre 1", p.Id != 1)   // BR-0086
                .MaxLength("companyName", p.CompanyName ?? "", 40).MaxLength("exportDirectory", p.ExportDirectory ?? "", 100).MaxLength("backupDirectory", p.BackupDirectory ?? "", 100)
                .Error("openingTime", "La hora debe tener el formato HH:MM", !Time().IsMatch(p.OpeningTime ?? "")).Error("closingTime", "La hora debe tener el formato HH:MM", !Time().IsMatch(p.ClosingTime ?? ""))
                .Range("depositPercent", p.DepositPercent, 0, 999).Range("calendarCourts", p.CalendarCourts, 0, 99).Check();
            var row = await d.Parameters.FromSql($"SELECT * FROM PAR001 WITH (UPDLOCK, HOLDLOCK) WHERE ParCod = 1").SingleOrDefaultAsync(ct);
            Versioning.Check(update.Version, VersionOf(row ?? Defaults));
            if (row is null) d.Add(row = new Parameters { Id = 1 });
            row.CompanyName = (p.CompanyName ?? "").TrimEnd(); row.OpeningTime = p.OpeningTime!; row.ClosingTime = p.ClosingTime!;
            row.ExportDirectory = (p.ExportDirectory ?? "").TrimEnd(); row.BackupDirectory = (p.BackupDirectory ?? "").TrimEnd();
            row.DepositPercent = p.DepositPercent; row.CalendarCourts = p.CalendarCourts;
            await d.SaveChangesAsync(ct);
            return Detail(row);
        }, ct)).WithName("UpdateParameters");

        var numerators = api.MapGroup("/numerators").WithTags("Numerators");

        numerators.MapGet("/", (CanchasDb db, string? cursor, int? limit, CancellationToken ct) => db.ReadAsync(async d =>
        {
            var q = d.Numerators.AsQueryable();
            if (cursor is not null) { var last = Paging.Decode<string>(cursor); q = q.Where(n => string.Compare(n.Code, last) > 0); }
            var page = await q.OrderBy(n => n.Code).ToPageAsync(limit, n => n.Code, ct);
            return new Page<NumeratorDetail>([.. page.Items.Select(Detail)], page.NextCursor);
        }, ct)).WithName("ListNumerators");

        numerators.MapPost("/", (CanchasDb db, NumeratorInput input, CancellationToken ct) => db.WriteAsync(async d =>
        {
            var code = (input.Code ?? "").Trim();
            Validate(input.Description, input.LastNumber).Error("code", "Falta el numerador", code == "").MaxLength("code", code, 10).Check();
            if (await d.Numerators.FromSql($"SELECT * FROM NUM001 WITH (UPDLOCK, HOLDLOCK) WHERE NumCod = CAST({code} AS char(10))").AnyAsync(ct))
                throw new RuleException("code", "Ya existe un numerador con ese código");
            var row = new Numerator { Code = code, Description = input.Description.TrimEnd(), LastNumber = input.LastNumber };
            d.Add(row);
            await d.SaveChangesAsync(ct);
            return Detail(row);
        }, ct)).WithName("CreateNumerator");

        numerators.MapPut("/{code}", (CanchasDb db, string code, NumeratorUpdate update, CancellationToken ct) => db.WriteAsync(async d =>
        {
            Validate(update.Description, update.LastNumber).Check();
            var row = await Locked(d, code, update.Version, ct);
            row.Description = update.Description.TrimEnd(); row.LastNumber = update.LastNumber;
            await d.SaveChangesAsync(ct);
            return Detail(row);
        }, ct)).WithName("UpdateNumerator");

        numerators.MapDelete("/{code}", (CanchasDb db, string code, string version, CancellationToken ct) => db.WriteAsync(async d =>
        {
            d.Remove(await Locked(d, code, version, ct));
            await d.SaveChangesAsync(ct);
            return Results.NoContent();
        }, ct)).Produces(204).WithName("DeleteNumerator");
    }

    static Rules Validate(string? description, int lastNumber) => new Rules()
        .Error("description", "Falta la descripcion", string.IsNullOrWhiteSpace(description)).MaxLength("description", description ?? "", 30)   // BR-0071
        .Range("lastNumber", lastNumber, 0, 99999999);

    // El último número también forma parte de la versión: pisarlo con un valor viejo repetiría códigos.
    static async Task<Numerator> Locked(CanchasDb d, string code, string version, CancellationToken ct)
    {
        var row = await d.Numerators.FromSql($"SELECT * FROM NUM001 WITH (UPDLOCK) WHERE NumCod = CAST({code} AS char(10))").SingleOrDefaultAsync(ct) ?? throw new NotFoundException("El numerador no existe.");
        Versioning.Check(version, VersionOf(row));
        return row;
    }

    static string VersionOf(Numerator n) => Versioning.Of(n.Description, n.LastNumber);
    static NumeratorDetail Detail(Numerator n) => new(n.Code, n.Description, n.LastNumber, VersionOf(n));
    static string VersionOf(Parameters p) => Versioning.Of(p.CompanyName, p.OpeningTime, p.ClosingTime, p.ExportDirectory, p.BackupDirectory, p.DepositPercent, p.CalendarCourts);
    static ParametersDetail Detail(Parameters p) => new(new(p.Id, p.CompanyName, p.OpeningTime, p.ClosingTime, p.ExportDirectory, p.BackupDirectory, p.DepositPercent, p.CalendarCourts), VersionOf(p));
}
