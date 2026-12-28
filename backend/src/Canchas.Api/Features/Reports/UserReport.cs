using System.Globalization;
using Canchas.Api.Data;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Reports;

public record CourtOccupancy(string CourtName, int Reservations, decimal Hours, decimal Available, decimal Percent);

/// <summary>
/// Informes que se guardan en TMP001. Cada usuario tiene uno solo: generar otro lo reemplaza (BR-0145).
/// Se usan dentro de WriteAsync.
/// </summary>
public static class UserReport
{
    static DateTime Day(DateOnly date) => date.ToDateTime(TimeOnly.MinValue);

    public static void CheckPeriod(DateOnly? from, DateOnly? to) => new Rules()
        .Error("from", "La fecha no es válida", from is { Year: < 1753 or > 9998 }).Error("to", "La fecha no es válida", to is { Year: < 1753 or > 9998 }).Check();

    static async Task ClearAsync(CanchasDb d, string user, CancellationToken ct)
    {
        await d.AppLockAsync($"canchas:temporal:{user}", ct);   // dos pestañas del mismo usuario usan las mismas filas
        await d.Database.ExecuteSqlAsync($"DELETE FROM TMP001 WHERE TmpUsu = CAST({user} AS char(10))", ct);
    }

    /// <summary>PRES071. La fecha va mes/día/año, como la configuración del legado (DateFormat=MDY). BR-0136: todas las del período, también las canceladas. Sin fechas, todas.</summary>
    public static async Task<int> FillReservationsAsync(this CanchasDb d, string user, DateOnly? from, DateOnly? to, CancellationToken ct)
    {
        DateTime first = from is { } f ? Day(f) : CanchasDb.EmptyDate, last = to is { } t && Day(t) != CanchasDb.EmptyDate ? Day(t) : DateTime.MaxValue.Date;
        await ClearAsync(d, user, ct);
        return await d.Database.ExecuteSqlAsync($"""
            INSERT INTO TMP001 (TmpUsu, TmpLin, TmpTxt1, TmpTxt2, TmpNum1, TmpNum2, TmpNum3)
            SELECT {user}, ROW_NUMBER() OVER (ORDER BY r.ResFec, r.ResNro), LEFT(CONVERT(char(8), r.ResFec, 1) + ' ' + r.ResHorIni + ' ' + c.CanNom, 40), k.CliNom, r.ResPre, r.ResPag, r.ResSal
            FROM RES001 r WITH (NOLOCK) JOIN CAN001 c WITH (NOLOCK) ON c.CanCod = r.CanCod JOIN CLI001 k WITH (NOLOCK) ON k.CliCod = r.CliCod
            WHERE r.ResFec >= {first} AND r.ResFec <= {last}
            """, ct);
    }

    /// <summary>POCU050. BR-0075: el mismo cálculo que la pantalla.</summary>
    public static async Task<int> FillOccupancyAsync(this CanchasDb d, string user, DateOnly from, DateOnly to, CancellationToken ct)
    {
        var courts = await d.OccupancyAsync(from, to, ct);
        await ClearAsync(d, user, ct);
        d.AddRange(courts.Select((c, i) => new ReportRow { User = user, Line = i + 1, Text1 = c.CourtName, Number1 = Round(c.Hours), Number2 = c.Available, Number3 = Round(c.Percent) }));
        await d.SaveChangesAsync(ct);
        return courts.Count;
    }

    /// <summary>PREC050. BR-0089.</summary>
    /// <param name="groupBy">D día, S semana, M mes, P medio de pago.</param>
    public static async Task<int> FillRevenueAsync(this CanchasDb d, string user, DateOnly from, DateOnly to, string groupBy, CancellationToken ct)
    {
        DateTime first = Day(from), last = Day(to);
        var days = await d.Payments.FromSql($"SELECT * FROM RES001PAGO WITH (NOLOCK) WHERE PagFec >= {first} AND PagFec <= {last} AND PagAnu = 'N'")
            .GroupBy(p => new { p.Date, p.Method }).Select(g => new { g.Key.Date, g.Key.Method, Amount = g.Sum(p => p.Amount), Count = g.Count() }).ToListAsync(ct);
        static string Text(DateTime date) => date.ToString("MM/dd/yy", CultureInfo.InvariantCulture);
        string Group(DateTime date, short method) => groupBy switch
        {
            "D" => Text(date),
            "S" => "Semana del " + Text(date.AddDays(-(int)date.DayOfWeek)),   // BR-0090: empieza el domingo
            "M" => $"{date.Month}/{date.Year}",
            _ => method switch { 1 => "Efectivo", 2 => "Transferencia", 3 => "Mercado Pago", _ => "Otro" },
        };
        // GroupBy conserva el orden de aparición: los grupos quedan por fecha, como en el legado.
        var rows = days.OrderBy(x => x.Date).ThenBy(x => x.Method).GroupBy(x => Group(x.Date, x.Method))
            .Select((g, i) => new ReportRow { User = user, Line = i + 1, Text1 = g.Key, Number1 = g.Sum(x => x.Amount), Number2 = g.Sum(x => x.Count) }).ToList();
        await ClearAsync(d, user, ct);
        d.AddRange(rows);
        await d.SaveChangesAsync(ct);
        return rows.Count;
    }

    /// <summary>WOCU010. BR-0072: 16 horas por día fijas, e incluye las canchas inactivas.</summary>
    public static async Task<IReadOnlyList<CourtOccupancy>> OccupancyAsync(this CanchasDb d, DateOnly from, DateOnly to, CancellationToken ct)
    {
        DateTime first = Day(from), last = Day(to);
        var courts = await d.Courts.FromSql($"SELECT * FROM CAN001 WITH (NOLOCK)").OrderBy(c => c.Id).Select(c => new { c.Id, c.Name }).ToListAsync(ct);
        var slots = (await d.Reservations.FromSql($"SELECT * FROM RES001 WITH (NOLOCK) WHERE ResFec >= {first} AND ResFec <= {last} AND ResEst <> 'C'")
            .GroupBy(r => new { r.CourtId, r.StartTime, r.EndTime }).Select(g => new { g.Key.CourtId, g.Key.StartTime, g.Key.EndTime, Count = g.Count() }).ToListAsync(ct)).ToLookup(s => s.CourtId);
        decimal available = (to.DayNumber - from.DayNumber + 1) * 16;
        return [.. courts.Select(c =>
        {
            var hours = slots[c.Id].Sum(s => s.Count * (Minutes(s.EndTime) - Minutes(s.StartTime))) / 60m;
            return new CourtOccupancy(c.Name, slots[c.Id].Sum(s => s.Count), hours, available, Percent(hours, available));
        })];
    }

    public static decimal Percent(decimal value, decimal total) => total > 0 ? value * 100 / total : 0;
    public static decimal Round(decimal value) => Math.Round(value, 2, MidpointRounding.AwayFromZero);

    /// <summary>PCOM052: lo que no es un número vale cero.</summary>
    static int Minutes(string time)
    {
        static int Number(string text) => int.TryParse(text, NumberStyles.None, CultureInfo.InvariantCulture, out var n) ? n : 0;
        return time.Length < 5 ? 0 : Number(time[..2]) * 60 + Number(time[3..5]);
    }
}
