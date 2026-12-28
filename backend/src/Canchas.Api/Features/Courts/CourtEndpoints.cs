using System.Globalization;
using Canchas.Api.Data;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Courts;

public record CourtRow(short Id, string Name, short Type, decimal Price, short SlotMinutes, string Status);
public record CourtDetail(short Id, string Name, short Type, string Description, decimal Price, short SlotMinutes, string Status, string Photo, DateOnly CreatedOn, string CreatedBy, string Version);
public record CourtInput(string Name, short Type, string? Description, decimal Price, short SlotMinutes, string Status, string? Photo);
public record CourtUpdate(CourtInput Court, string Version, bool UpdateFutureReservations);
public record CourtSaved(CourtDetail Court, IReadOnlyList<string> Warnings, int UpdatedReservations);
public record FutureReservations(int Count);
public record PriceIncrease(decimal Percent, DateOnly From);
public record PriceIncreaseResult(int Courts, int Reservations);

/// <summary>CONV-0001. Legado: TCAN001, WCAN010, WCAN020, WCAN030, PCAN050, PCAN052.</summary>
public static class CourtEndpoints
{
    public static readonly short[] Types = [5, 7, 8, 11];   // BR-0026

    public static void MapCourts(this IEndpointRouteBuilder api)
    {
        var courts = api.MapGroup("/courts").WithTags("Courts");

        courts.MapGet("/", (CanchasDb db, bool? active, string? cursor, int? limit, CancellationToken ct) => db.ReadAsync(d =>
        {
            var q = d.Courts.AsQueryable();
            if (active == true) q = q.Where(c => c.Status == "A");   // BR-0032
            if (cursor is not null) { var last = Paging.Decode<short>(cursor); q = q.Where(c => c.Id > last); }
            return q.OrderBy(c => c.Id).Select(c => new CourtRow(c.Id, c.Name, c.Type, c.Price, c.SlotMinutes, c.Status)).ToPageAsync(limit, c => c.Id, ct);
        }, ct)).WithName("ListCourts");

        courts.MapGet("/{id}", async (CanchasDb db, short id, CancellationToken ct) =>
            Detail(await db.ReadAsync(d => d.Courts.SingleOrDefaultAsync(c => c.Id == id, ct), ct) ?? throw Missing())).WithName("GetCourt");

        courts.MapPost("/", async (CanchasDb db, CurrentUser user, CourtInput input, CancellationToken ct) =>
        {
            Validate(input);
            var court = new Court { Id = checked((short)await db.NextNumberAsync("CAN", ct: ct)), CreatedOn = DateTime.Today, CreatedBy = user.Name };   // BR-0023, BR-0024
            Apply(court, input);
            await db.WriteAsync(d => { d.Add(court); return d.SaveChangesAsync(ct); }, ct);
            return new CourtSaved(Detail(court), Warnings(input), 0);
        }).Idempotent().WithName("CreateCourt");

        courts.MapPut("/{id}", (CanchasDb db, short id, CourtUpdate update, CancellationToken ct) => db.WriteAsync(async d =>
        {
            Validate(update.Court);
            var court = await d.Courts.FromSql($"SELECT * FROM CAN001 WITH (UPDLOCK) WHERE CanCod = {id}").SingleOrDefaultAsync(ct) ?? throw Missing();
            Versioning.Check(update.Version, VersionOf(court));
            var priceChanged = court.Price != update.Court.Price;
            Apply(court, update.Court);
            await d.SaveChangesAsync(ct);

            // BR-0030, BR-0033, BR-0034: sin filtrar por estado y sin tocar la deuda del cliente, como PCAN052.
            var updated = 0;
            if (priceChanged && update.UpdateFutureReservations)
                updated = await Future(d, id).ExecuteUpdateAsync(s => s.SetProperty(r => r.Price, court.Price).SetProperty(r => r.Balance, r => court.Price - r.Paid), ct);
            return new CourtSaved(Detail(court), Warnings(update.Court), updated);
        }, ct)).WithName("UpdateCourt");

        courts.MapDelete("/{id}", (short id) => { throw new RuleException("id", "Las canchas no se borran, se pasan a Inactiva"); })   // BR-0029
            .WithName("DeleteCourt").WithSummary("Siempre se rechaza: las canchas se pasan a Inactiva.");

        courts.MapGet("/{id}/future-reservations", async (CanchasDb db, short id, CancellationToken ct) =>
            new FutureReservations(await db.ReadAsync(d => Future(d, id).CountAsync(ct), ct))).WithName("CountFutureReservations")
            .WithSummary("Reservas sin pagos desde hoy, que se pueden actualizar al cambiar el precio.");

        courts.MapPost("/price-increase", (CanchasDb db, PriceIncrease input, CancellationToken ct) =>
        {
            new Rules().Range("percent", input.Percent, 0, 999.99m).Decimals("percent", input.Percent, 2).Error("from", "Falta la fecha", input.From.Year < 1753).Check();
            if (input.Percent == 0) return Task.FromResult(new PriceIncreaseResult(0, 0));   // BR-0035
            var from = input.From.ToDateTime(TimeOnly.MinValue);
            return db.WriteAsync(async d => new PriceIncreaseResult(
                // Misma cuenta que genera PCAN050 (P00192): ROUND de SQL redondea el medio hacia arriba. BR-0036, BR-0037
                await d.Database.ExecuteSqlAsync($"UPDATE CAN001 SET CanPre = ROUND(CanPre * (1 + CAST({input.Percent} AS decimal(11,5)) / 100), 0) WHERE CanEst = 'A'", ct),
                await d.Database.ExecuteSqlAsync($"""
                    UPDATE RES001 SET ResPre = ROUND(ResPre * (1 + CAST({input.Percent} AS decimal(11,5)) / 100), 0),
                                      ResSal = ROUND(ResPre * (1 + CAST({input.Percent} AS decimal(11,5)) / 100), 0) - ResPag
                    WHERE ResFec >= {from} AND ResEstPag = 'N' AND ResEst = 'R'
                    """, ct)), ct);
        }).Idempotent().WithName("IncreasePrices");

        courts.MapGet("/{id}/photo", async (CanchasDb db, IConfiguration config, short id, CancellationToken ct) =>
        {
            var path = await db.ReadAsync(d => d.Courts.Where(c => c.Id == id).Select(c => c.Photo).SingleOrDefaultAsync(ct), ct);
            var file = PhotoFile(config["Photos:Directory"], path);
            return file is null ? throw new NotFoundException("La foto no está disponible.") : Results.File(file.Value.Path, file.Value.Type);
        }).WithName("GetCourtPhoto").Produces(200, contentType: "image/bmp", additionalContentTypes: ["image/jpeg", "image/png", "image/gif"]).ProducesProblem(404);
    }

    static IQueryable<Reservation> Future(CanchasDb d, short court) =>
        d.Reservations.Where(r => r.CourtId == court && r.Date >= DateTime.Today && r.PaymentStatus == "N");

    static NotFoundException Missing() => new("La cancha no existe.");

    static void Validate(CourtInput c) => new Rules()
        .Error("name", "Falta el nombre de la cancha", string.IsNullOrWhiteSpace(c.Name)).MaxLength("name", c.Name ?? "", 30)
        .Error("type", "Tipo de cancha incorrecto", !Types.Contains(c.Type))
        .Error("price", "El precio debe ser mayor a cero", c.Price <= 0).Error("price", "El precio es demasiado alto", c.Price > 9999999.99m).Decimals("price", c.Price, 2)
        .Range("slotMinutes", c.SlotMinutes, 0, 999)
        .Error("status", "Estado incorrecto", c.Status is not ("A" or "I"))
        .MaxLength("description", c.Description ?? "", 100).MaxLength("photo", c.Photo ?? "", 100)
        .Check();

    static string[] Warnings(CourtInput c) => c.SlotMinutes is 60 or 90 ? [] : ["Atencion: la duracion no es la habitual (60 o 90)"];   // BR-0028

    static void Apply(Court court, CourtInput c)
    {
        court.Name = c.Name.TrimEnd(); court.Type = c.Type; court.Description = (c.Description ?? "").TrimEnd(); court.Price = c.Price;
        court.SlotMinutes = c.SlotMinutes; court.Status = c.Status; court.Photo = (c.Photo ?? "").TrimEnd();
    }

    static string VersionOf(Court c) => Versioning.Of(c.Name, c.Type, c.Description, c.Price.ToString("0.0000", CultureInfo.InvariantCulture), c.SlotMinutes, c.Status, c.Photo);

    static CourtDetail Detail(Court c) => new(c.Id, c.Name, c.Type, c.Description, c.Price, c.SlotMinutes, c.Status, c.Photo, DateOnly.FromDateTime(c.CreatedOn), c.CreatedBy, VersionOf(c));

    /// <summary>
    /// La base guarda una ruta local de cada PC (C:\FOTOS\CANCHAS\...). El servidor usa solo el nombre del archivo, dentro de la carpeta configurada:
    /// la ruta la escribe el usuario y no debe servir para leer otros archivos.
    /// </summary>
    public static (string Path, string Type)? PhotoFile(string? directory, string? storedPath)
    {
        if (string.IsNullOrWhiteSpace(directory) || string.IsNullOrWhiteSpace(storedPath)) return null;
        var name = storedPath[(storedPath.LastIndexOfAny(['\\', '/', ':']) + 1)..];
        var type = Path.GetExtension(name).ToLowerInvariant() switch { ".bmp" => "image/bmp", ".jpg" or ".jpeg" => "image/jpeg", ".png" => "image/png", ".gif" => "image/gif", _ => null };
        var full = Path.Combine(Path.GetFullPath(directory), name);
        return type is not null && File.Exists(full) ? (full, type) : null;
    }
}
