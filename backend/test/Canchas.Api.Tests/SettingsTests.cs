using System.Net;
using Canchas.Api.Features.Settings;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;
using static System.Net.Http.HttpMethod;

namespace Canchas.Api.Tests;

/// <summary>CONV-0017, sección 9.</summary>
public class SettingsTests(TestApp app) : ApiScenario(app)
{
    const string Numerators = "/api/v1/numerators", Parameters = "/api/v1/parameters";

    [Fact]
    public async Task TC01_Numerator_needs_a_description_and_can_be_maintained()
    {
        await Rejected(Post, Numerators, new NumeratorInput("ZZZ", "", 0), "Falta la descripcion");
        var created = await Ok<NumeratorDetail>(Post, Numerators, new NumeratorInput("ZZZ", "Prueba", 5));
        await Rejected(Post, Numerators, new NumeratorInput("ZZZ", "Otra", 0), "Ya existe un numerador");
        var updated = await Ok<NumeratorDetail>(Put, Numerators + "/ZZZ", new NumeratorUpdate("Prueba 2", 7, created.Version));
        Assert.Contains(updated, (await Get<Page<NumeratorDetail>>(Numerators)).Items);
        await Rejected(Put, Numerators + "/ZZZ", new NumeratorUpdate("Prueba 3", 5, created.Version), "Otro usuario modificó", HttpStatusCode.Conflict);
        Assert.Equal(HttpStatusCode.NoContent, (await Send(Delete, $"{Numerators}/ZZZ?version={updated.Version}")).StatusCode);
        Assert.DoesNotContain((await Get<Page<NumeratorDetail>>(Numerators)).Items, n => n.Code == "ZZZ");
    }

    [Fact]
    public async Task Numerators_are_paged_by_code()
    {
        var all = (await Get<Page<NumeratorDetail>>(Numerators)).Items.Select(n => n.Code).ToList();
        var first = await Get<Page<NumeratorDetail>>(Numerators + "?limit=2");
        var second = await Get<Page<NumeratorDetail>>($"{Numerators}?limit=2&cursor={first.NextCursor}");
        Assert.Equal(all.Take(4), first.Items.Concat(second.Items).Select(n => n.Code));
    }

    [Fact]
    public async Task TC02_TC04_Parameters_are_a_single_row()
    {
        var current = await Get<ParametersDetail>(Parameters);
        await Rejected(Put, Parameters, new ParametersUpdate(current.Parameters with { Id = 2 }, current.Version), "El codigo de parametros es siempre 1");
        var changed = current.Parameters with { OpeningTime = "09:00", ClosingTime = "23:00", CalendarCourts = 4, DepositPercent = 40 };
        await Ok<ParametersDetail>(Put, Parameters, new ParametersUpdate(changed, current.Version));
        Assert.Equal(changed, (await Get<ParametersDetail>(Parameters)).Parameters);
    }

    [Fact]
    public async Task TC03_Defaults_when_the_row_does_not_exist_yet()
    {
        await Db(d => d.Parameters.ExecuteDeleteAsync());
        var empty = await Get<ParametersDetail>(Parameters);
        Assert.Equal(("08:00", "24:00", 6), (empty.Parameters.OpeningTime, empty.Parameters.ClosingTime, empty.Parameters.CalendarCourts));
        await Ok<ParametersDetail>(Put, Parameters, new ParametersUpdate(empty.Parameters with { CompanyName = "Nuevo" }, empty.Version));
        Assert.Equal("Nuevo", (await Db(d => d.Parameters.SingleAsync())).CompanyName);
    }
}
