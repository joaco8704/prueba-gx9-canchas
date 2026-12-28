using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;

namespace Canchas.Api.Platform;

/// <summary>
/// Huella de los campos que edita el usuario. La pantalla la devuelve al grabar: si cambió, otro usuario modificó el registro.
/// No incluye deuda ni contadores, que cambian solos con cada reserva y esta edición no pisa.
/// </summary>
public static class Versioning
{
    public static string Of(params object[] values) => WebEncoders.Base64UrlEncode(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(values.Select(Normal)))[..12]);

    // 1.5 y 1.5000 son el mismo importe: la base devuelve cuatro decimales y el alta, los que llegaron.
    static object Normal(object value) => value is decimal d ? d.ToString("0.0000", CultureInfo.InvariantCulture) : value;

    public static void Check(string? expected, string current)
    {
        if (expected != current) throw new ConflictException("record_changed", "Otro usuario modificó este dato. Vuelva a abrirlo.");
    }
}
