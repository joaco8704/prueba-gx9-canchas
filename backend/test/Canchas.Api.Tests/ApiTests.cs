using System.Net;
using System.Net.Http.Json;
using Canchas.Api.Features.System;
using Microsoft.AspNetCore.Mvc;

namespace Canchas.Api.Tests;

public class ApiTests(TestApp app) : IClassFixture<TestApp>
{
    [Fact]
    public async Task Without_windows_user_the_api_answers_401() =>
        Assert.Equal(HttpStatusCode.Unauthorized, (await app.ClientAs(null).GetAsync("/api/v1/system")).StatusCode);

    [Fact]
    public async Task System_reports_environment_database_and_user()
    {
        var info = await app.ClientAs(@"EMPRESA\jperez").GetFromJsonAsync<SystemInfo>("/api/v1/system");
        Assert.Equal(new SystemInfo("Test", info!.Database, "Complejo de prueba", "jperez"), info);
        Assert.EndsWith("_test", info.Database);
    }

    [Fact]
    public async Task Unknown_api_address_is_404_and_is_not_sent_to_the_frontend()
    {
        var r = await app.ClientAs("jperez").GetAsync("/api/v1/nada");
        Assert.Equal(HttpStatusCode.NotFound, r.StatusCode);
        Assert.Equal("La dirección no existe.", (await r.Content.ReadFromJsonAsync<ProblemDetails>())!.Title);
    }

    [Fact]
    public async Task Writes_without_the_client_header_are_rejected() =>
        Assert.Equal(HttpStatusCode.Forbidden, (await app.ClientAs("jperez").PostAsync("/api/v1/system", null)).StatusCode);
}
