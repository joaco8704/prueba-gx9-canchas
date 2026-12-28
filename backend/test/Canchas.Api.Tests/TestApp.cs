using System.Security.Claims;
using System.Text.Encodings.Web;
using Canchas.Api.Data;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Canchas.Api.Tests;

/// <summary>API en memoria contra canchas_test. En CI la conexión llega por CANCHAS_TEST_DB.</summary>
public class TestApp : WebApplicationFactory<Program>
{
    public static readonly string ConnectionString = DbGuarded(Environment.GetEnvironmentVariable("CANCHAS_TEST_DB")
        ?? @"Server=VKMNOTE-207JDEL\SQLEXPRESS2008R2;Database=canchas_test;Integrated Security=true;Encrypt=true;TrustServerCertificate=true;Connect Timeout=10");

    static string DbGuarded(string cs) { DatabaseGuard.Check(cs, isProduction: false); return cs; }

    protected override void ConfigureWebHost(IWebHostBuilder web)
    {
        web.UseEnvironment("Test").UseSetting("ConnectionStrings:Canchas", ConnectionString);
        // Negotiate exige un servidor real y corre en cada pedido: se quita y el usuario de prueba llega en un encabezado.
        web.ConfigureTestServices(s => s.RemoveAll<IConfigureOptions<AuthenticationOptions>>().AddAuthentication("Test").AddScheme<AuthenticationSchemeOptions, HeaderAuth>("Test", null));
    }

    public HttpClient ClientAs(string? user)
    {
        var client = CreateClient();
        if (user is not null) client.DefaultRequestHeaders.Add("X-Test-User", user);
        return client;
    }

    public static CanchasDb NewDb(params Microsoft.EntityFrameworkCore.Diagnostics.IInterceptor[] extra) => new(new DbContextOptionsBuilder<CanchasDb>()
        .UseSqlServer(ConnectionString, sql => sql.UseCompatibilityLevel(100)).AddInterceptors([new Sql2008Guard(), .. extra]).Options);

    class HeaderAuth(IOptionsMonitor<AuthenticationSchemeOptions> o, ILoggerFactory l, UrlEncoder e) : AuthenticationHandler<AuthenticationSchemeOptions>(o, l, e)
    {
        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            var user = Request.Headers["X-Test-User"].ToString();
            if (user == "") return Task.FromResult(AuthenticateResult.NoResult());
            var principal = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.Name, user)], "Test"));
            return Task.FromResult(AuthenticateResult.Success(new(principal, "Test")));
        }
    }
}
