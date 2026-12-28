using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Canchas.Api.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

// Las pruebas comparten canchas_test, y algunas toman bloqueos o cambian todas las filas.
[assembly: CollectionBehavior(DisableTestParallelization = true)]

namespace Canchas.Api.Tests;

/// <summary>Pruebas que escriben por la API. Al terminar cada una, las tablas vuelven a quedar como estaban.</summary>
public abstract class ApiScenario(TestApp app) : IClassFixture<TestApp>, IAsyncLifetime
{
    // Padres primero: las altas van en este orden y las bajas al revés.
    static readonly (string Name, string[] Key)[] Tables = [("NUM001", ["NumCod"]), ("PAR001", ["ParCod"]), ("CAN001", ["CanCod"]), ("CLI001", ["CliCod"]), ("BLO001", ["BloNro"]), ("RES001", ["ResNro"]), ("RES001PAGO", ["ResNro", "PagLin"]), ("TMP001", ["TmpUsu", "TmpLin"]), ("MNU001", ["MnuCod"]), ("INF001", ["InfCod"])];
    static string Match(string[] key, string a, string b) => string.Join(" AND ", key.Select(k => $"{a}.{k} = {b}.{k}"));
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) } };

    readonly SqlConnection backup = new(TestApp.ConnectionString);
    protected HttpClient Http { get; private set; } = null!;

    public async Task InitializeAsync()
    {
        await backup.OpenAsync();
        foreach (var (t, _) in Tables) await Run($"SELECT * INTO #{t} FROM {t}");
        await Run("SELECT LogNro INTO #LOG001 FROM LOG001");
        Http = app.ClientAs(@"EMPRESA\maximilianogonzalez");
        Http.DefaultRequestHeaders.Add("X-Canchas-Client", "test");
    }

    public async Task DisposeAsync()
    {
        foreach (var (t, key) in Tables.Reverse()) await Run($"DELETE t FROM {t} t WHERE NOT EXISTS (SELECT 1 FROM #{t} s WHERE {Match(key, "s", "t")})");
        await Run("DELETE FROM LOG001 WHERE LogNro NOT IN (SELECT LogNro FROM #LOG001)");
        foreach (var (t, key) in Tables)
        {
            var columns = new List<string>();
            await using (var c = new SqlCommand($"SELECT name FROM sys.columns WHERE object_id = OBJECT_ID('{t}') AND name NOT IN ({string.Join(", ", key.Select(k => $"'{k}'"))})", backup))
            await using (var r = await c.ExecuteReaderAsync()) while (await r.ReadAsync()) columns.Add(r.GetString(0));
            await Run($"UPDATE t SET {string.Join(", ", columns.Select(c => $"{c} = s.{c}"))} FROM {t} t JOIN #{t} s ON {Match(key, "s", "t")}");
            await Run($"INSERT INTO {t} SELECT s.* FROM #{t} s WHERE NOT EXISTS (SELECT 1 FROM {t} t WHERE {Match(key, "s", "t")})");
        }
        await backup.DisposeAsync();
    }

    async Task Run(string sql) { await using var c = new SqlCommand(sql, backup); await c.ExecuteNonQueryAsync(); }

    /// <summary>Consulta o prepara datos directamente en la base, sin pasar por la API.</summary>
    protected static async Task<T> Db<T>(Func<CanchasDb, Task<T>> work) { await using var db = TestApp.NewDb(); return await work(db); }

    protected static Task<int> Insert(params object[] rows) => Db(d => { d.AddRange(rows); return d.SaveChangesAsync(); });

    protected static Task<int> SetNumber(string code, int last) => Db(d => d.Numerators.Where(n => n.Code == code).ExecuteUpdateAsync(s => s.SetProperty(n => n.LastNumber, last)));

    protected static Reservation Booking(int id, short court, int customer, decimal price, int daysFromToday = 1, string status = "R", string paymentStatus = "N", decimal paid = 0, decimal? balance = null) => new()
    {
        Id = id, CourtId = court, CustomerId = customer, Date = DateTime.Today.AddDays(daysFromToday), StartTime = "10:00", EndTime = "11:00", Price = price, Paid = paid, Balance = balance ?? price - paid,
        Status = status, PaymentStatus = paymentStatus, CreatedOn = DateTime.Today, CreatedAtTime = "10:00:00", CreatedBy = "PRUEBA", Flag = "N",
    };

    protected async Task<T> Get<T>(string url) => (await Http.GetFromJsonAsync<T>(url, Json))!;

    protected async Task<HttpResponseMessage> Send(HttpMethod method, string url, object? body = null, string? key = null)
    {
        var request = new HttpRequestMessage(method, url) { Content = body as HttpContent ?? (body is null ? null : JsonContent.Create(body, options: Json)) };
        request.Headers.Add("Idempotency-Key", key ?? Guid.NewGuid().ToString());
        return await Http.SendAsync(request);
    }

    protected async Task<T> Ok<T>(HttpMethod method, string url, object? body = null, string? key = null)
    {
        var response = await Send(method, url, body, key);
        Assert.True(response.IsSuccessStatusCode, $"{(int)response.StatusCode}: {await response.Content.ReadAsStringAsync()}");
        return (await response.Content.ReadFromJsonAsync<T>(Json))!;
    }

    protected async Task Rejected(HttpMethod method, string url, object? body, string message, HttpStatusCode status = HttpStatusCode.UnprocessableEntity)
    {
        var response = await Send(method, url, body);
        Assert.Equal(status, response.StatusCode);
        Assert.Contains(message, (await response.Content.ReadFromJsonAsync<JsonElement>()).ToString().Normalize() is var text ? System.Text.RegularExpressions.Regex.Unescape(text) : "");
    }
}
