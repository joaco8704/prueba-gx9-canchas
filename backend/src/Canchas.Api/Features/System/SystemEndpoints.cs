using Canchas.Api.Data;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Features.System;

/// <summary>Ambiente, base y usuario, para la banda superior de todas las pantallas.</summary>
public record SystemInfo(string Environment, string Database, string CompanyName, string User);

public static class SystemEndpoints
{
    public static void MapSystem(this IEndpointRouteBuilder api) =>
        api.MapGet("/system", async (CanchasDb db, CurrentUser user, IHostEnvironment env, CancellationToken ct) =>
        {
            var company = await db.ReadAsync(d => d.Parameters.Where(p => p.Id == 1).Select(p => p.CompanyName).FirstOrDefaultAsync(ct), ct);
            return new SystemInfo(env.EnvironmentName, db.Database.GetDbConnection().Database, company ?? "", user.Name);
        }).WithName("GetSystem").WithTags("System");
}
