using Canchas.Api.Data;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Calendar;

/// <param name="State">L libre, R reservado, S seña, P pagado, C cancelado, U cumplido, B bloqueado.</param>
/// <param name="ReservationId">Un turno bloqueado puede conservar el número de una reserva cancelada.</param>
public record Slot(string State, int? ReservationId);
public record CalendarCourt(short Id, string Name);
/// <param name="Slots">Uno por cancha, en el orden de Courts.</param>
public record DayRow(string Time, IReadOnlyList<Slot> Slots);
public record DayCalendar(DateOnly Date, IReadOnlyList<CalendarCourt> Courts, IReadOnlyList<DayRow> Rows);
/// <param name="Slots">Uno por día, en el orden de Days.</param>
public record WeekRow(string Time, IReadOnlyList<Slot> Slots);
public record WeekCalendar(CalendarCourt Court, IReadOnlyList<DateOnly> Days, IReadOnlyList<WeekRow> Rows);

/// <summary>CONV-0005. Legado: WCAL010, WCAL020, PRES052.</summary>
public static class CalendarEndpoints
{
    /// <summary>BR-0016: de 08:00 a 23:00 cada 60 minutos, sin mirar los parámetros.</summary>
    public static readonly string[] Times = [.. Enumerable.Range(8, 16).Select(h => $"{h:00}:00")];

    public static void MapCalendar(this IEndpointRouteBuilder api)
    {
        var calendar = api.MapGroup("/calendar").WithTags("Calendar");

        calendar.MapGet("/day", (CanchasDb db, DateOnly date, CancellationToken ct) => db.ReadAsync(async d =>
        {
            CheckDate(date);
            var courts = await d.Courts.Where(c => c.Status == "A").OrderBy(c => c.Id).Select(c => new CalendarCourt(c.Id, c.Name)).ToListAsync(ct);   // BR-0015, ajustada
            var agenda = await Agenda.LoadAsync(d, date, date, null, ct);
            return new DayCalendar(date, courts, [.. Times.Select(t => new DayRow(t, [.. courts.Select(c => agenda.At(c.Id, date, t))]))]);
        }, ct)).WithName("GetDayCalendar");

        calendar.MapGet("/week", (CanchasDb db, DateOnly date, short? courtId, CancellationToken ct) => db.ReadAsync(async d =>
        {
            CheckDate(date);
            var id = courtId ?? 1;   // BR-0022
            var court = await d.Courts.Where(c => c.Id == id).Select(c => new CalendarCourt(c.Id, c.Name)).SingleOrDefaultAsync(ct) ?? throw new NotFoundException("La cancha no existe.");
            var monday = Monday(date);
            var days = Enumerable.Range(0, 7).Select(monday.AddDays).ToArray();
            var agenda = await Agenda.LoadAsync(d, monday, days[^1], id, ct);
            return new WeekCalendar(court, days, [.. Times.Select(t => new WeekRow(t, [.. days.Select(day => agenda.At(id, day, t))]))]);
        }, ct)).WithName("GetWeekCalendar");
    }

    /// <summary>BR-0021: un domingo pasa al lunes siguiente, no al de su semana.</summary>
    public static DateOnly Monday(DateOnly date) => date.AddDays(1 - (int)date.DayOfWeek);

    static void CheckDate(DateOnly date) => new Rules().Error("date", "La fecha no es válida", date.Year is < 1753 or > 9998).Check();
}

/// <summary>Reservas y bloqueos de un período, leídos de una vez. El legado consultaba la base por cada celda.</summary>
public class Agenda
{
    record Booked(int Id, short CourtId, DateTime Date, string StartTime, string EndTime, string Status);
    record Blocked(short CourtId, DateTime Date, string StartTime, string EndTime);

    ILookup<(short, DateOnly), Booked> reservations = null!;
    ILookup<(short, DateOnly), Blocked> blocks = null!;

    public static async Task<Agenda> LoadAsync(CanchasDb d, DateOnly from, DateOnly to, short? court, CancellationToken ct)
    {
        DateTime first = from.ToDateTime(TimeOnly.MinValue), last = to.ToDateTime(TimeOnly.MinValue);
        var r = await d.Reservations.Where(r => r.Date >= first && r.Date <= last && (court == null || r.CourtId == court)).OrderBy(r => r.Id)
            .Select(r => new Booked(r.Id, r.CourtId, r.Date, r.StartTime, r.EndTime, r.Status)).ToListAsync(ct);
        var b = await d.Blocks.Where(b => b.Date >= first && b.Date <= last && (court == null || b.CourtId == court))
            .Select(b => new Blocked(b.CourtId, b.Date, b.StartTime, b.EndTime)).ToListAsync(ct);
        return new() { reservations = r.ToLookup(x => (x.CourtId, DateOnly.FromDateTime(x.Date))), blocks = b.ToLookup(x => (x.CourtId, DateOnly.FromDateTime(x.Date))) };
    }

    /// <summary>PRES052: estado del turno que cubre esa hora exacta (BR-0124).</summary>
    public Slot At(short court, DateOnly date, string time)
    {
        static bool Covers(string start, string end, string time) => string.CompareOrdinal(start, time) <= 0 && string.CompareOrdinal(end, time) > 0;
        var slot = new Slot("L", null);
        foreach (var r in reservations[(court, date)])   // por número: entre varias activas gana la última, entre canceladas la primera
            if (Covers(r.StartTime, r.EndTime, time) && (r.Status != "C" || slot.State == "L")) slot = new(r.Status, r.Id);
        if (slot.State is "L" or "C" && blocks[(court, date)].Any(b => Covers(b.StartTime, b.EndTime, time))) slot = slot with { State = "B" };
        return slot;
    }
}
