using Microsoft.AspNetCore.Diagnostics;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Platform;

/// <summary>Convierte las fallas esperables en Problem Details con un código estable para el frontend.</summary>
public class ErrorHandler(IProblemDetailsService problems, ILogger<ErrorHandler> log) : IExceptionHandler
{
    public static (int Status, string Code, string Title) Describe(Exception e) => e switch
    {
        RuleException => (422, "rule_failed", e.Message),
        NotFoundException => (404, "not_found", e.Message),
        ConflictException c => (409, c.Code, e.Message),
        InvalidCursorException => (400, "invalid_cursor", e.Message),
        BadHttpRequestException b => (b.StatusCode, "bad_request", "El pedido no es válido."),
        DbUpdateConcurrencyException => (409, "record_changed", "Otro usuario modificó este dato. Vuelva a abrirlo."),
        _ when Sql(e) is { Number: 1222 or 1205 or 50000 } => (409, "record_locked", "Otro usuario está modificando este dato. Intente de nuevo."),
        _ when Sql(e) is { Number: 2627 } => (409, "number_in_use", "El número asignado ya existe. Revise el último número en Numeradores."),
        _ when Sql(e) is { Number: -2 } => (503, "database_timeout", "La base de datos tardó demasiado en responder."),
        _ => (500, "unexpected", "Ocurrió un error inesperado."),
    };

    static SqlException? Sql(Exception? e) => e is null ? null : e as SqlException ?? Sql(e.InnerException);

    public async ValueTask<bool> TryHandleAsync(HttpContext http, Exception e, CancellationToken ct)
    {
        var (status, code, title) = Describe(e);
        if (status >= 500) log.LogError(e, "Error {Code}", code); else log.LogInformation("Pedido rechazado: {Code}", code);
        http.Response.StatusCode = status;
        var details = new Microsoft.AspNetCore.Mvc.ProblemDetails { Status = status, Title = title, Extensions = { ["code"] = code } };
        if (e is RuleException rule) details.Extensions["errors"] = rule.Errors;
        return await problems.TryWriteAsync(new() { HttpContext = http, ProblemDetails = details });
    }
}
