using System.Data;
using System.Data.Common;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace Canchas.Api.Data;

/// <summary>
/// Único lugar que define cómo se lee y se escribe en la base compartida.
/// Las dos operaciones abren siempre una transacción explícita: en SQL Server 2008 R2 el nivel de
/// aislamiento queda pegado a la conexión del pool y pasaría de una lectura a una escritura.
/// </summary>
public static class DbAccess
{
    public const int LockTimeoutMs = 5000;

    // Igual que el legado (NOLOCK): no espera a sus transacciones abiertas. Se revisa en PERF-0001 si se activa RCSI.
    const IsolationLevel ReadLevel = IsolationLevel.ReadUncommitted;

    public static async Task<T> ReadAsync<T>(this CanchasDb db, Func<CanchasDb, Task<T>> query, CancellationToken ct = default)
    {
        db.ChangeTracker.QueryTrackingBehavior = QueryTrackingBehavior.NoTracking;
        await using var tx = await db.Database.BeginTransactionAsync(ReadLevel, ct);
        var result = await query(db);
        await tx.CommitAsync(ct);
        return result;
    }

    /// <summary>Ejecuta la escritura completa en una transacción corta. Si el legado retiene una fila, falla a los 5 segundos.</summary>
    public static async Task<T> WriteAsync<T>(this CanchasDb db, Func<CanchasDb, Task<T>> work, CancellationToken ct = default)
    {
        db.ChangeTracker.Clear();   // cada escritura parte de lo que hay en la base, no de lo que dejó la anterior
        db.ChangeTracker.QueryTrackingBehavior = QueryTrackingBehavior.TrackAll;
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, ct);
        await db.Database.ExecuteSqlRawAsync($"SET LOCK_TIMEOUT {LockTimeoutMs}", ct);
        var result = await work(db);
        await tx.CommitAsync(ct);
        return result;
    }

    /// <summary>
    /// Bloqueo por nombre hasta el fin de la transacción. Ordena las escrituras web entre sí sin tomar filas que el legado necesita.
    /// </summary>
    public static Task AppLockAsync(this CanchasDb db, string name, CancellationToken ct) => db.Database.ExecuteSqlAsync($"""
        DECLARE @r int; EXEC @r = sp_getapplock @Resource = {name}, @LockMode = 'Exclusive', @LockTimeout = {LockTimeoutMs};
        IF @r < 0 RAISERROR('bloqueo', 16, 1); -- error 50000: ErrorHandler lo informa como registro tomado
        """, ct);
}

/// <summary>Fuera de producción solo se permite una base de pruebas: `canchas` es la única real.</summary>
public static class DatabaseGuard
{
    public static string Check(string? connectionString, bool isProduction)
    {
        if (string.IsNullOrWhiteSpace(connectionString)) throw new InvalidOperationException("Falta ConnectionStrings:Canchas.");
        var name = new SqlConnectionStringBuilder(connectionString).InitialCatalog;
        if (!isProduction && !name.EndsWith("_test", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException($"Fuera de producción la base debe terminar en _test, y es '{name}'.");
        return name;
    }
}

/// <summary>Rechaza SQL que SQL Server 2008 R2 no entiende, aunque la prueba corra en una versión más nueva.</summary>
public partial class Sql2008Guard : DbCommandInterceptor
{
    [GeneratedRegex(@"\bOFFSET\s+\S+\s+ROWS\b|\bOPENJSON\b|\bSTRING_SPLIT\b|\bSTRING_AGG\b|\bIIF\s*\(", RegexOptions.IgnoreCase)]
    private static partial Regex Unsupported();

    public static void Check(string sql)
    {
        if (Unsupported().Match(sql) is { Success: true } m)
            throw new NotSupportedException($"SQL Server 2008 R2 no admite '{m.Value}'. Para paginar se usa cursor, no Skip.");
    }

    public override InterceptionResult<DbDataReader> ReaderExecuting(DbCommand c, CommandEventData e, InterceptionResult<DbDataReader> r) { Check(c.CommandText); return r; }
    public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(DbCommand c, CommandEventData e, InterceptionResult<DbDataReader> r, CancellationToken ct = default) { Check(c.CommandText); return ValueTask.FromResult(r); }
    public override ValueTask<InterceptionResult<int>> NonQueryExecutingAsync(DbCommand c, CommandEventData e, InterceptionResult<int> r, CancellationToken ct = default) { Check(c.CommandText); return ValueTask.FromResult(r); }
    public override ValueTask<InterceptionResult<object>> ScalarExecutingAsync(DbCommand c, CommandEventData e, InterceptionResult<object> r, CancellationToken ct = default) { Check(c.CommandText); return ValueTask.FromResult(r); }
}
