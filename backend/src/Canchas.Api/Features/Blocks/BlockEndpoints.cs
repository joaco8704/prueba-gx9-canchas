using Canchas.Api.Data;
using Canchas.Api.Features.Reservations;
using Canchas.Api.Platform;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Blocks;

public record BlockRow(int Id, DateOnly Date, string StartTime, string EndTime, short CourtId, string CourtName, short Reason, string Notes);
public record BlockDetail(int Id, DateOnly Date, string StartTime, string EndTime, short CourtId, string CourtName, short Reason, string Notes, string CreatedBy, string Version);
/// <param name="Date">Null en un alta: hoy.</param>
/// <param name="Reason">1 mantenimiento, 2 reparaciones, 3 uso privado, 4 torneos, 5 otros. Null: mantenimiento.</param>
public record BlockInput(DateOnly? Date, short CourtId, string StartTime, string EndTime, short? Reason, string? Notes);
public record BlockUpdate(BlockInput Block, string Version);
public record AffectedRow(int Id, DateOnly Date, string StartTime, string EndTime, string CourtName, string CustomerName, string ContactPhone, string Status);
public enum RelocationDecision { Move, Cancel }
/// <param name="CourtId">Cancha destino, solo para mover.</param>
public record Relocation(int ReservationId, RelocationDecision Decision, short? CourtId);

/// <summary>CONV-0004. Legado: TBLO001, WBLO010, WBLO020, WBLO061, PBLO051, PBLO060.</summary>
public static class BlockEndpoints
{
    record Position(DateTime Date, int Id);

    public static void MapBlocks(this IEndpointRouteBuilder api)
    {
        var blocks = api.MapGroup("/blocks").WithTags("Blocks");

        blocks.MapGet("/", (CanchasDb db, DateOnly? from, string? cursor, int? limit, CancellationToken ct) => db.ReadAsync(async d =>
        {
            var q = d.Blocks.AsQueryable();
            if (from is { } f) { var day = Day(f); q = q.Where(b => b.Date >= day); }   // BR-0007
            if (cursor is not null) { var last = Paging.Decode<Position>(cursor); q = q.Where(b => b.Date > last.Date || (b.Date == last.Date && b.Id > last.Id)); }
            return await q.OrderBy(b => b.Date).ThenBy(b => b.Id)
                .Select(b => new BlockRow(b.Id, DateOnly.FromDateTime(b.Date), b.StartTime, b.EndTime, b.CourtId, b.Court.Name, b.Reason, b.Notes))
                .ToPageAsync(limit, b => new Position(Day(b.Date), b.Id), ct);
        }, ct)).WithName("ListBlocks");

        blocks.MapGet("/{id}", (CanchasDb db, int id, CancellationToken ct) => Detail(db, id, ct)).WithName("GetBlock");

        blocks.MapPost("/", async (CanchasDb db, CurrentUser user, BlockInput input, CancellationToken ct) =>
        {
            var block = new Block { CreatedBy = user.Name, Date = DateTime.Today, Reason = 1 };   // BR-0002, BR-0003
            Apply(block, input);
            await db.ReadAsync(async d => { await Validate(d, block, isNew: true, ct); return 0; }, ct);
            block.Id = await db.NextNumberAsync("BLO", ct: ct);                                   // BR-0001
            await db.WriteAsync(d => { d.Add(block); return d.SaveChangesAsync(ct); }, ct);
            return await Detail(db, block.Id, ct);
        }).Idempotent().WithName("CreateBlock");

        blocks.MapPut("/{id}", async (CanchasDb db, int id, BlockUpdate update, CancellationToken ct) =>
        {
            await db.WriteAsync(async d =>
            {
                var block = await d.Blocks.FromSql($"SELECT * FROM BLO001 WITH (UPDLOCK) WHERE BloNro = {id}").SingleOrDefaultAsync(ct) ?? throw Missing();
                Versioning.Check(update.Version, VersionOf(block));
                Apply(block, update.Block);
                await Validate(d, block, isNew: false, ct);
                return await d.SaveChangesAsync(ct);
            }, ct);
            return await Detail(db, id, ct);
        }).WithName("UpdateBlock");

        // BR-0008
        blocks.MapDelete("/{id}", async (CanchasDb db, int id, CancellationToken ct) =>
            await db.WriteAsync(d => d.Blocks.Where(b => b.Id == id).ExecuteDeleteAsync(ct), ct) == 0 ? throw Missing() : Results.NoContent()).Produces(204).WithName("DeleteBlock");

        blocks.MapGet("/{id}/affected-reservations", (CanchasDb db, int id, string? cursor, int? limit, CancellationToken ct) => db.ReadAsync(async d =>
        {
            var q = Affected(d.Reservations, await d.Blocks.SingleOrDefaultAsync(b => b.Id == id, ct) ?? throw Missing());
            if (cursor is not null) { var last = Paging.Decode<int>(cursor); q = q.Where(r => r.Id > last); }
            return await q.OrderBy(r => r.Id).Select(r => new AffectedRow(r.Id, DateOnly.FromDateTime(r.Date), r.StartTime, r.EndTime, r.Court.Name, r.Customer.Name, r.ContactPhone, r.Status))
                .ToPageAsync(limit, r => r.Id, ct);
        }, ct)).WithName("ListAffectedReservations");

        // BR-0011: cada decisión se confirma por separado. «Dejar» no graba nada, así que no llega a la API.
        blocks.MapPost("/{id}/relocations", async (CanchasDb db, int id, Relocation input, CancellationToken ct) =>
        {
            try
            {
                await db.WriteAsync(async d =>
                {
                    var block = await d.Blocks.AsNoTracking().SingleOrDefaultAsync(b => b.Id == id, ct) ?? throw Missing();
                    await d.LockedReservationAsync(input.ReservationId, ct);
                    var row = Affected(d.Reservations, block).Where(r => r.Id == input.ReservationId);
                    var changed = input.Decision == RelocationDecision.Move
                        ? await row.ExecuteUpdateAsync(s => s.SetProperty(r => r.CourtId, input.CourtId ?? 0), ct)                                      // BR-0012, BR-0014: sin otro control que la FK
                        : await row.ExecuteUpdateAsync(s => s.SetProperty(r => r.Status, "C").SetProperty(r => r.CancelReason, "Cancha bloqueada"), ct);   // BR-0013: no recalcula
                    if (changed == 0) throw new ConflictException("record_changed", "La reserva cambió y ya no está afectada por el bloqueo.");
                    return 0;
                }, ct);
            }
            catch (SqlException e) when (e.Number == 547) { throw new RuleException("courtId", "La cancha no existe"); }
            return Results.NoContent();
        }).Produces(204).WithName("RelocateReservation");
    }

    static DateTime Day(DateOnly date) => date.ToDateTime(TimeOnly.MinValue);
    static NotFoundException Missing() => new("El bloqueo no existe.");

    /// <summary>BR-0009</summary>
    static IQueryable<Reservation> Affected(IQueryable<Reservation> reservations, Block b) =>
        reservations.Where(r => r.CourtId == b.CourtId && r.Date == b.Date && r.Status != "C" && r.StartTime.CompareTo(b.EndTime) < 0 && r.EndTime.CompareTo(b.StartTime) > 0);

    static void Apply(Block b, BlockInput input)
    {
        if (input.Date is { } date) b.Date = date.Year < 1753 ? CanchasDb.EmptyDate : Day(date);
        if (input.Reason is { } reason) b.Reason = reason;
        b.CourtId = input.CourtId; b.StartTime = input.StartTime ?? ""; b.EndTime = input.EndTime ?? ""; b.Notes = (input.Notes ?? "").TrimEnd();
    }

    static async Task Validate(CanchasDb d, Block b, bool isNew, CancellationToken ct)
    {
        bool startOk = Booking.IsTime(b.StartTime), endOk = Booking.IsTime(b.EndTime);
        new Rules().Error("date", "Falta la fecha", b.Date == CanchasDb.EmptyDate)
            .Error("date", "No se pueden bloquear fechas pasadas", isNew && b.Date != CanchasDb.EmptyDate && b.Date < DateTime.Today)   // BR-0005
            .Error("startTime", "La hora no es válida", !startOk).Error("endTime", "La hora no es válida", !endOk)
            .Error("endTime", "La hora hasta debe ser mayor a la hora desde", startOk && endOk && string.CompareOrdinal(b.EndTime, b.StartTime) <= 0)   // BR-0004
            .Error("reason", "Motivo incorrecto", b.Reason is < 1 or > 5)
            .MaxLength("notes", b.Notes, 200)
            .Error("courtId", "La cancha no existe", !await d.CourtExistsAsync(b.CourtId, ct))
            .Check();
    }

    static async Task<BlockDetail> Detail(CanchasDb db, int id, CancellationToken ct)
    {
        var b = await db.ReadAsync(d => d.Blocks.Include(b => b.Court).SingleOrDefaultAsync(b => b.Id == id, ct), ct) ?? throw Missing();
        return new(b.Id, DateOnly.FromDateTime(b.Date), b.StartTime, b.EndTime, b.CourtId, b.Court.Name, b.Reason, b.Notes, b.CreatedBy, VersionOf(b));
    }

    static string VersionOf(Block b) => Versioning.Of(b.Date, b.CourtId, b.StartTime, b.EndTime, b.Reason, b.Notes);
}
