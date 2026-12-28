namespace Canchas.Api.Data;

public static class OperationLog
{
    /// <summary>PCOM051: agrega una línea a LOG001. No confirma: queda en la transacción de quien la llama (BR-0056).</summary>
    public static void Log(this CanchasDb db, string user, string program, string text)
    {
        var now = DateTime.Now;
        db.Add(new LogEntry { Date = now.Date, Time = now.ToString("HH:mm:ss"), User = user, Program = program, Text = text.Length > 250 ? text[..250] : text });
    }
}
