using Canchas.Api.Data;
using System.Text.Json.Serialization;
using Canchas.Api.Features.Blocks;
using Canchas.Api.Features.Calendar;
using Canchas.Api.Features.Closing;
using Canchas.Api.Features.Courts;
using Canchas.Api.Features.Customers;
using Canchas.Api.Features.Dashboard;
using Canchas.Api.Features.Menu;
using Canchas.Api.Features.Reports;
using Canchas.Api.Features.Reservations;
using Canchas.Api.Features.Settings;
using Canchas.Api.Features.System;
using Canchas.Api.Platform;
using Microsoft.AspNetCore.Authentication.Negotiate;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);
var services = builder.Services;

var connection = builder.Configuration.GetConnectionString("Canchas");
// La compilación arranca la API solo para escribir openapi/canchas.json, sin configuración y sin conectarse a la base.
var generatingContract = System.Reflection.Assembly.GetEntryAssembly()?.GetName().Name == "GetDocument.Insider";
if (!generatingContract) DatabaseGuard.Check(connection, builder.Environment.IsProduction());

services.AddDbContext<CanchasDb>(o => o
    .UseSqlServer(connection, sql => sql.UseCompatibilityLevel(100).CommandTimeout(15))
    .AddInterceptors(new Sql2008Guard()));

// Sin pantalla de login: el navegador se identifica con la sesión de Windows.
services.AddAuthentication(NegotiateDefaults.AuthenticationScheme).AddNegotiate();
services.AddAuthorizationBuilder().SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());
services.AddHttpContextAccessor().AddScoped<CurrentUser>();

services.AddMemoryCache();
services.ConfigureHttpJsonOptions(o =>
{
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter(System.Text.Json.JsonNamingPolicy.CamelCase));
    o.SerializerOptions.NumberHandling = JsonNumberHandling.Strict;
});
services.AddProblemDetails().AddExceptionHandler<ErrorHandler>();
services.AddOpenApi("v1");
services.AddResponseCompression();
services.AddHttpForwarder();

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseResponseCompression();

// La identidad de Windows viaja sola en cada pedido. Exigir un encabezado propio impide que otro sitio escriba en nombre del usuario.
app.Use(async (http, next) =>
{
    var writes = !(HttpMethods.IsGet(http.Request.Method) || HttpMethods.IsHead(http.Request.Method) || HttpMethods.IsOptions(http.Request.Method));
    if (writes && http.Request.Path.StartsWithSegments("/api") && !http.Request.Headers.ContainsKey("X-Canchas-Client"))
    {
        await Results.Problem(statusCode: 403, title: "Falta el encabezado X-Canchas-Client.", extensions: new Dictionary<string, object?> { ["code"] = "missing_client_header" }).ExecuteAsync(http);
        return;
    }
    await next(http);
});

app.UseAuthentication();
app.UseAuthorization();

var api = app.MapGroup("/api/v1");
api.MapSystem();
api.MapCourts();
api.MapCustomers();
api.MapSettings();
api.MapReservations();
api.MapBlocks();
api.MapDailyClosing();
api.MapCashClosing();
api.MapCalendar();
api.MapDashboard();
api.MapReports();
api.MapMenu();
// No es MapFallback: tendría menos prioridad que el reenvío y el pedido terminaría en la web.
app.Map("/api/{**path}", () => Results.Problem(statusCode: 404, title: "La dirección no existe.")).ExcludeFromDescription();

if (app.Environment.IsDevelopment()) app.MapOpenApi().AllowAnonymous();

// Todo lo demás es la aplicación web. Así hay una sola dirección y la identidad llega directo a la API.
app.MapForwarder("/{**path}", builder.Configuration["Frontend:Url"] ?? "http://localhost:3200").AllowAnonymous();

app.Run();

public partial class Program;
