using System.Net;
using Canchas.Api.Data;
using Canchas.Api.Features.Menu;
using Canchas.Api.Features.Reports;
using Canchas.Api.Platform;
using Microsoft.EntityFrameworkCore;
using static System.Net.Http.HttpMethod;

namespace Canchas.Api.Tests;

/// <summary>CONV-0016, sección 9. Qué abre cada programa (TC-03) es de la pantalla.</summary>
public class MenuTests(TestApp app) : ApiScenario(app)
{
    const string Url = "/api/v1/menu-options";

    [Fact]
    public async Task TC01_The_log_is_read_only_and_paged_from_the_latest()
    {
        for (var i = 1; i <= 3; i++) await Insert(new LogEntry { Date = DateTime.Today, Time = "10:00:00", User = "PRUEBA", Program = "P", Text = $"línea {i}" });
        var first = await Get<Page<LogRow>>("/api/v1/logs?limit=2");
        Assert.Equal("línea 3, línea 2", string.Join(", ", first.Items.Select(l => l.Text)));
        Assert.Equal("línea 1", (await Get<Page<LogRow>>($"/api/v1/logs?limit=2&cursor={first.NextCursor}")).Items[0].Text);
        var id = first.Items[0].Id;
        await Rejected(Put, $"/api/v1/logs/{id}", new { }, "El log no se modifica");
        await Rejected(Delete, $"/api/v1/logs/{id}", null, "El log no se modifica");
        Assert.Equal(first.Items[0], (await Get<Page<LogRow>>("/api/v1/logs?limit=2")).Items[0]);
    }

    [Fact]
    public async Task TC01_A_log_line_can_be_added_by_hand()
    {
        var row = await Ok<LogRow>(Post, "/api/v1/logs", new LogInput(new(2029, 1, 10), "09:30:00", "PRUEBA", "MANUAL", "A mano"));
        Assert.Equal(row, (await Get<Page<LogRow>>("/api/v1/logs?limit=1")).Items[0]);
        Assert.Equal(new DateOnly(1753, 1, 1), (await Ok<LogRow>(Post, "/api/v1/logs", new LogInput(null, null, null, null, null))).Date);
        await Rejected(Post, "/api/v1/logs", new LogInput(null, null, "ONCE LETRAS", null, null), "");
    }

    [Fact]
    public async Task TC02_An_option_needs_a_program_and_is_active_by_default()
    {
        await Rejected(Post, Url, new MenuOptionInput(901, "Sin programa", " ", 1, null), "Falta el programa");
        var created = await Ok<MenuOptionDetail>(Post, Url, new MenuOptionInput(901, "Con programa", "WCLI020", 1, null));
        Assert.True(created.Active);
        await Rejected(Post, Url, new MenuOptionInput(901, "", "X", 1, null), "Ya existe una opción");
        await Rejected(Put, $"{Url}/901", new MenuOptionUpdate("", "", 1, true, created.Version), "Falta el programa");
        var updated = await Ok<MenuOptionDetail>(Put, $"{Url}/901", new MenuOptionUpdate("Cambio", "WRES010", 5, false, created.Version));
        Assert.Equal(("Cambio", "WRES010", 5, false), (updated.Title, updated.Program, updated.Order, updated.Active));
        await Rejected(Delete, $"{Url}/901?version={created.Version}", null, "Otro usuario modificó", HttpStatusCode.Conflict);
        Assert.True((await Send(Delete, $"{Url}/901?version={updated.Version}")).IsSuccessStatusCode);
        Assert.DoesNotContain((await Get<Page<MenuOptionDetail>>(Url)).Items, m => m.Id == 901);
    }

    [Fact]
    public async Task TC03_Active_options_by_order()
    {
        await Db(d => d.MenuOptions.ExecuteDeleteAsync());
        static MenuOption Option(short id, short order, string program, string active = "S") => new() { Id = id, Order = order, Program = program, Title = program, Active = active };
        await Insert(Option(1, 2, "WCLI020"), Option(2, 1, "WRES010"), Option(3, 1, "WCAN030", "N"), Option(4, 3, "XYZ"));
        var first = await Get<Page<MenuEntry>>($"{Url}/active?limit=2");
        var second = await Get<Page<MenuEntry>>($"{Url}/active?limit=2&cursor={first.NextCursor}");
        Assert.Equal("WRES010 WCLI020 XYZ", string.Join(' ', first.Items.Concat(second.Items).Select(m => m.Program)));
    }

    [Fact]
    public async Task TC04_Report_rows_can_be_edited()
    {
        const string url = "/api/v1/report-rows";
        var row = await Ok<ReportRowDetail>(Post, url, new ReportRowInput("OTRO", 7, "uno", null, 1.5m, 0, 0));
        await Rejected(Post, url, new ReportRowInput("OTRO", 7, "", "", 0, 0, 0), "Ya existe esa línea");
        var updated = await Ok<ReportRowDetail>(Put, url, new ReportRowUpdate("OTRO", 7, "dos", "x", 2, 3, 4, row.Version));
        Assert.Equal(("dos", "x", 2m, 3m, 4m), (updated.Text1, updated.Text2, updated.Number1, updated.Number2, updated.Number3));
        await Rejected(Delete, $"{url}?user=OTRO&line=7&version={row.Version}", null, "Otro usuario modificó", HttpStatusCode.Conflict);
        Assert.True((await Send(Delete, $"{url}?user=OTRO&line=7&version={updated.Version}")).IsSuccessStatusCode);
        Assert.DoesNotContain((await Get<Page<ReportRowDetail>>(url)).Items, r => r.User == "OTRO");
    }

    [Fact]
    public async Task TC04_Report_rows_of_every_user()
    {
        await Insert(new ReportRow { User = "BBB", Line = 1 }, new ReportRow { User = "AAA", Line = 2 }, new ReportRow { User = "AAA", Line = 1 });
        var first = await Get<Page<ReportLineRow>>("/api/v1/report-rows?limit=2");
        var second = await Get<Page<ReportLineRow>>($"/api/v1/report-rows?limit=2&cursor={first.NextCursor}");
        Assert.Equal("AAA1 AAA2 BBB1", string.Join(' ', first.Items.Concat(second.Items).Select(r => $"{r.User}{r.Line}")));
    }
}
