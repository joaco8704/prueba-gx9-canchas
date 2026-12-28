using Microsoft.Extensions.Caching.Memory;

namespace Canchas.Api.Platform;

/// <summary>
/// Un alta reenviada con la misma clave (doble clic, reintento) devuelve el primer resultado en vez de grabar de nuevo.
/// Se guarda en memoria: alcanza mientras la API corra en un solo servidor.
/// </summary>
public static class Idempotency
{
    public const string Header = "Idempotency-Key";
    static readonly TimeSpan Keep = TimeSpan.FromMinutes(10);
    static readonly object Gate = new();

    public static RouteHandlerBuilder Idempotent(this RouteHandlerBuilder route) => route.AddEndpointFilter(async (context, next) =>
    {
        var http = context.HttpContext;
        var key = http.Request.Headers[Header].ToString();
        if (key.Length is < 8 or > 100) throw new RuleException(Header, $"Falta el encabezado {Header}.");
        var cache = http.RequestServices.GetRequiredService<IMemoryCache>();
        var id = ("idempotency", http.User.Identity?.Name, http.Request.Path.Value, key);

        Task<object?> work;
        lock (Gate)
        {
            if (!cache.TryGetValue(id, out Task<object?>? running))
                cache.Set(id, running = next(context).AsTask(), Keep);
            work = running!;
        }
        try { return await work; }
        catch { cache.Remove(id); throw; }   // un intento fallido se puede repetir
    });
}
