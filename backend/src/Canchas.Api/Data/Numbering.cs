using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Data;

/// <summary>
/// PCOM050: próximo número de un numerador de NUM001; si no existe, lo crea. Confirma aparte, como el legado,
/// para no retener el numerador mientras se graba. Si después falla el alta, ese número queda sin usar.
/// </summary>
public static class Numbering
{
    /// <summary>Reserva <paramref name="count"/> números seguidos y devuelve el primero.</summary>
    public static async Task<int> NextNumberAsync(this CanchasDb db, string code, int count = 1, CancellationToken ct = default)
    {
        var last = await db.WriteAsync(async d =>
        {
            // HOLDLOCK: si el numerador no existe, dos altas simultáneas no lo crean dos veces.
            var updated = await d.Database.SqlQuery<int>($"UPDATE NUM001 WITH (UPDLOCK, HOLDLOCK) SET NumUlt = NumUlt + {count} OUTPUT inserted.NumUlt AS Value WHERE NumCod = CAST({code} AS char(10))").ToListAsync(ct);
            if (updated.Count > 0) return updated[0];
            await d.Database.ExecuteSqlAsync($"INSERT INTO NUM001 (NumCod, NumDsc, NumUlt) VALUES ({code}, {code}, {count})", ct);
            return count;
        }, ct);
        return last - count + 1;
    }
}
