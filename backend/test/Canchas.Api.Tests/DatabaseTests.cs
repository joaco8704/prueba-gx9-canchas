using System.Data;
using Canchas.Api.Data;
using Canchas.Api.Platform;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Canchas.Api.Tests;

record DateKey(DateTime Date, int Id);

public class DatabaseTests
{
    [Fact]
    public async Task All_tables_are_mapped_and_text_is_trimmed()
    {
        await using var db = TestApp.NewDb();
        await db.ReadAsync(async d =>
        {
            Assert.Equal(8, await d.Courts.CountAsync());
            Assert.Equal("Cancha 1", (await d.Courts.SingleAsync(c => c.Id == 1)).Name);
            Assert.Equal("Cliente 0001", (await d.Customers.SingleAsync(c => c.Phone == "000000001")).Name);
            Assert.NotNull(await d.Reservations.Include(r => r.Court).Include(r => r.Customer).Include(r => r.Payments).FirstAsync());
            Assert.NotNull(await d.Payments.FirstAsync()); Assert.NotNull(await d.Blocks.FirstAsync());
            Assert.Equal("Reservas", (await d.Numerators.SingleAsync(n => n.Code == "RES")).Description);
            Assert.Equal(30, (await d.Parameters.SingleAsync()).DepositPercent);
            Assert.NotEmpty(await d.MenuOptions.ToListAsync()); Assert.NotEmpty(await d.ReportDefinitions.ToListAsync());
            Assert.NotEmpty(await d.LogEntries.Take(1).ToListAsync()); await d.ReportRows.Take(1).ToListAsync();
            return 0;
        });
    }

    [Fact]
    public async Task Cursor_paging_returns_every_row_once_and_in_order()
    {
        await using var db = TestApp.NewDb();
        var expected = await db.ReadAsync(d => d.Reservations.OrderBy(r => r.Date).ThenBy(r => r.Id).Select(r => r.Id).ToListAsync());
        var seen = new List<int>(); string? cursor = null; var pages = 0;
        do
        {
            var page = await db.ReadAsync(d =>
            {
                var q = d.Reservations.AsQueryable();
                if (cursor is not null) { var k = Paging.Decode<DateKey>(cursor); q = q.Where(r => r.Date > k.Date || (r.Date == k.Date && r.Id > k.Id)); }
                return q.OrderBy(r => r.Date).ThenBy(r => r.Id).Select(r => new DateKey(r.Date, r.Id)).ToPageAsync(200, k => k);
            });
            seen.AddRange(page.Items.Select(i => i.Id)); cursor = page.NextCursor; pages++;
        } while (cursor is not null && pages < 100);
        Assert.Equal(expected, seen);
        Assert.Equal((int)Math.Ceiling(expected.Count / 200.0), pages);
    }

    [Fact]
    public async Task Reads_do_not_wait_for_an_open_legacy_transaction_and_writes_give_up_with_a_clear_error()
    {
        await using var legacy = new SqlConnection(TestApp.ConnectionString);
        await legacy.OpenAsync();
        await using var open = (SqlTransaction)await legacy.BeginTransactionAsync();   // como el asistente del legado
        await using (var c = new SqlCommand("UPDATE CAN001 SET CanDsc = 'x' WHERE CanCod = 8", legacy, open)) await c.ExecuteNonQueryAsync();

        await using var db = TestApp.NewDb();
        var clock = System.Diagnostics.Stopwatch.StartNew();
        await db.ReadAsync(d => d.Courts.ToListAsync());
        Assert.True(clock.ElapsedMilliseconds < 3000, $"La lectura esperó {clock.ElapsedMilliseconds} ms");

        clock.Restart();
        var error = await Assert.ThrowsAnyAsync<Exception>(() => db.WriteAsync(d => d.Courts.Where(c => c.Id == 8).ExecuteUpdateAsync(s => s.SetProperty(c => c.Description, "y"))));
        Assert.InRange(clock.ElapsedMilliseconds, 4000, 9000);
        Assert.Equal((409, "record_locked"), (ErrorHandler.Describe(error).Status, ErrorHandler.Describe(error).Code));
        await open.RollbackAsync();
    }

    [Fact]
    public async Task Writes_use_read_committed_even_after_a_dirty_read_on_the_same_connection()
    {
        await using var db = TestApp.NewDb();
        await db.Database.OpenConnectionAsync();
        await db.ReadAsync(d => d.Courts.CountAsync());
        var level = await db.WriteAsync(d => d.Database.SqlQueryRaw<short>("SELECT transaction_isolation_level AS Value FROM sys.dm_exec_sessions WHERE session_id = @@SPID").SingleAsync());
        Assert.Equal(2, level);   // 2 = ReadCommitted
    }

    [Fact]
    public async Task Failed_write_leaves_nothing_behind_and_log_identity_works()
    {
        var mark = Guid.NewGuid().ToString();
        await using var db = TestApp.NewDb();
        await Assert.ThrowsAsync<InvalidOperationException>(() => db.WriteAsync<int>(async d =>
        {
            var entry = new LogEntry { Date = DateTime.Today, Time = "10:00:00", User = "PRUEBA", Program = "TEST", Text = mark };
            d.Add(entry); await d.SaveChangesAsync();
            Assert.True(entry.Id > 0);
            throw new InvalidOperationException("falla a propósito");
        }));
        Assert.False(await db.ReadAsync(d => d.LogEntries.AnyAsync(l => l.Text == mark)));
    }
}
