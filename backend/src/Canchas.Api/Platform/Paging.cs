using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Platform;

/// <summary>Una página y el cursor de la siguiente; null si no hay más.</summary>
public record Page<T>(IReadOnlyList<T> Items, string? NextCursor);

public class InvalidCursorException() : Exception("El cursor de paginación no es válido.");

public static class Paging
{
    public const int DefaultLimit = 50, MaxLimit = 200;

    public static int Limit(int? requested) => Math.Clamp(requested ?? DefaultLimit, 1, MaxLimit);

    public static string Encode<TKey>(TKey key) => WebEncoders.Base64UrlEncode(JsonSerializer.SerializeToUtf8Bytes(key));

    public static TKey Decode<TKey>(string cursor)
    {
        try { return JsonSerializer.Deserialize<TKey>(WebEncoders.Base64UrlDecode(cursor)) ?? throw new InvalidCursorException(); }
        catch (Exception e) when (e is FormatException or JsonException) { throw new InvalidCursorException(); }
    }

    /// <summary>
    /// La consulta ya viene ordenada y filtrada a partir del cursor. Pide una fila de más para saber si hay otra página.
    /// </summary>
    public static async Task<Page<T>> ToPageAsync<T, TKey>(this IQueryable<T> query, int? limit, Func<T, TKey> key, CancellationToken ct = default)
    {
        var take = Limit(limit);
        var rows = await query.Take(take + 1).ToListAsync(ct);
        if (rows.Count <= take) return new(rows, null);
        rows.RemoveAt(take);
        return new(rows, Encode(key(rows[^1])));
    }
}
