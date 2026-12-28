namespace Canchas.Api.Platform;

/// <summary>Equivale a UserId() del legado: usuario de Windows sin dominio, hasta 10 caracteres.</summary>
public class CurrentUser(IHttpContextAccessor http)
{
    public const int MaxLength = 10;

    public string Name => Normalize(http.HttpContext?.User.Identity?.Name);

    public static string Normalize(string? identity)
    {
        var name = (identity ?? "").Trim();
        name = name[(name.LastIndexOf('\\') + 1)..];
        var at = name.IndexOf('@');
        if (at >= 0) name = name[..at];
        if (name.Length == 0) throw new InvalidOperationException("No hay un usuario identificado.");
        return name.Length > MaxLength ? name[..MaxLength] : name;
    }
}
