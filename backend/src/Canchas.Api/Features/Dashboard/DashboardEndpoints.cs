using Canchas.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.Dashboard;

/// <param name="Reservations">No canceladas con fecha de hoy.</param>
/// <param name="Free">Estimado: 16 turnos por cancha activa menos las reservas de hoy. Puede dar negativo.</param>
/// <param name="Occupied">El mismo número que Reservations.</param>
/// <param name="Pending">Suma de la deuda guardada en los clientes. Puede no coincidir con los saldos de las reservas.</param>
public record Indicators(int Reservations, int Free, int Occupied, decimal Collected, decimal Pending);

/// <summary>CONV-0018. Legado: PCOM056. La lista del tablero es GET /reservations/upcoming.</summary>
public static class DashboardEndpoints
{
    public static void MapDashboard(this IEndpointRouteBuilder api) =>
        api.MapGet("/dashboard", (CanchasDb db, CancellationToken ct) => db.ReadAsync(async d =>
        {
            var today = DateTime.Today;
            var reservations = await d.Reservations.CountAsync(r => r.Date == today && r.Status != "C", ct);                    // BR-0059
            var courts = await d.Courts.CountAsync(c => c.Status == "A", ct);
            var collected = await d.Payments.Where(p => p.Date == today && p.Voided == "N").SumAsync(p => p.Amount, ct);         // BR-0061
            var pending = await d.Customers.SumAsync(c => c.Debt, ct);                                                           // BR-0062
            return new Indicators(reservations, courts * 16 - reservations, reservations, collected, pending);                   // BR-0060
        }, ct)).WithTags("Dashboard").WithName("GetDashboard");
}
