using System.Globalization;
using Canchas.Api.Data;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Closing;

/// <param name="Difference">Efectivo contado menos efectivo calculado.</param>
public record CashPreview(DateOnly Date, decimal Cash, decimal Other, decimal Difference);
/// <param name="AcceptedDifference">Diferencia que confirmó el usuario. Hace falta si no es cero.</param>
public record CashClosingInput(decimal Counted, decimal? AcceptedDifference);
public record CashClosingResult(string Text);

/// <summary>CONV-0013. Legado: PCIE050, WCIE051, WCOM090.</summary>
public static class CashClosingEndpoints
{
    public static void MapCashClosing(this IEndpointRouteBuilder api)
    {
        var cash = api.MapGroup("/cash-closing").WithTags("CashClosing");

        cash.MapGet("/preview", (CanchasDb db, decimal counted, CancellationToken ct) => { Validate(counted); return db.ReadAsync(d => Totals(d, counted, ct), ct); }).WithName("PreviewCashClosing");

        cash.MapPost("/", (CanchasDb db, CurrentUser user, CashClosingInput input, CancellationToken ct) =>
        {
            Validate(input.Counted);
            return db.WriteAsync(async d =>
            {
                var t = await Totals(d, input.Counted, ct);
                if (t.Difference != 0 && t.Difference != input.AcceptedDifference)   // BR-0039: sin confirmación no graba nada
                    throw new ConflictException("difference_not_accepted", FormattableString.Invariant($"Hay una diferencia de {t.Difference:0.00} en el efectivo. Confírmela para cerrar."));
                var text = string.Create(CultureInfo.InvariantCulture, $"Cierre {t.Date:MM/dd/yy} efectivo {t.Cash:0.00} otros {t.Other:0.00} dif {t.Difference:0.00}");
                d.Log(user.Name, "CIE050", text);   // BR-0040: es el único registro del cierre
                await d.SaveChangesAsync(ct);
                return new CashClosingResult(text);
            }, ct);
        }).Idempotent().WithName("RunCashClosing");
    }

    static void Validate(decimal counted) => new Rules().Range("counted", counted, 0, 999999999.99m).Decimals("counted", counted, 2).Check();

    /// <summary>BR-0038</summary>
    static async Task<CashPreview> Totals(CanchasDb d, decimal counted, CancellationToken ct)
    {
        var today = DateTime.Today;
        // NOLOCK como el legado, también dentro de la escritura: no espera a quien esté cobrando.
        var byMethod = await d.Payments.FromSql($"SELECT * FROM RES001PAGO WITH (NOLOCK) WHERE PagFec = {today} AND PagAnu = 'N'")
            .GroupBy(p => p.Method).Select(g => new { g.Key, Total = g.Sum(p => p.Amount) }).ToListAsync(ct);
        var cash = byMethod.Where(m => m.Key == 1).Sum(m => m.Total);
        return new(DateOnly.FromDateTime(today), cash, byMethod.Where(m => m.Key != 1).Sum(m => m.Total), counted - cash);
    }
}
