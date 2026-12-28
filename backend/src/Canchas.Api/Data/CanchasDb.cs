using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Canchas.Api.Data;

/// <summary>Mapa de las tablas del legado. La base se comparte: este proyecto no crea ni altera tablas.</summary>
public class CanchasDb(DbContextOptions<CanchasDb> options) : DbContext(options)
{
    /// <summary>Fecha vacía de GeneXus: las columnas no admiten NULL.</summary>
    public static readonly DateTime EmptyDate = new(1753, 1, 1);

    public DbSet<Court> Courts => Set<Court>();
    public DbSet<Customer> Customers => Set<Customer>();
    public DbSet<Reservation> Reservations => Set<Reservation>();
    public DbSet<Payment> Payments => Set<Payment>();
    public DbSet<Block> Blocks => Set<Block>();
    public DbSet<Numerator> Numerators => Set<Numerator>();
    public DbSet<Parameters> Parameters => Set<Parameters>();
    public DbSet<MenuOption> MenuOptions => Set<MenuOption>();
    public DbSet<ReportDefinition> ReportDefinitions => Set<ReportDefinition>();
    public DbSet<LogEntry> LogEntries => Set<LogEntry>();
    public DbSet<ReportRow> ReportRows => Set<ReportRow>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<Court>(e =>
        {
            Table(e, "CAN001", c => c.Id, "CanCod");
            Text(e, c => c.Name, "CanNom", 30); Col(e, c => c.Type, "CanTip"); Text(e, c => c.Description, "CanDsc", 100);
            Money(e, c => c.Price, "CanPre"); Col(e, c => c.SlotMinutes, "CanDur"); Text(e, c => c.Status, "CanEst", 1);
            Text(e, c => c.Photo, "CanFot", 100); Date(e, c => c.CreatedOn, "CanFecAlt"); Text(e, c => c.CreatedBy, "CanUsuAlt", 10);
        });
        model.Entity<Customer>(e =>
        {
            Table(e, "CLI001", c => c.Id, "CliCod");
            Text(e, c => c.Name, "CliNom", 40); Text(e, c => c.Phone, "CliTel", 20); Text(e, c => c.Email, "CliEma", 60); Text(e, c => c.Notes, "CliObs", 200);
            Money(e, c => c.Debt, "CliDeu"); Date(e, c => c.LastReservationOn, "CliFecUlt"); Col(e, c => c.ReservationCount, "CliCanRes"); Date(e, c => c.CreatedOn, "CliFecAlt");
        });
        model.Entity<Reservation>(e =>
        {
            Table(e, "RES001", r => r.Id, "ResNro");
            Date(e, r => r.Date, "ResFec"); Col(e, r => r.CourtId, "CanCod"); Text(e, r => r.StartTime, "ResHorIni", 5); Text(e, r => r.EndTime, "ResHorFin", 5);
            Col(e, r => r.CustomerId, "CliCod"); Text(e, r => r.ContactPhone, "ResTel", 20);
            Money(e, r => r.Price, "ResPre"); Money(e, r => r.Paid, "ResPag"); Money(e, r => r.Balance, "ResSal");
            Text(e, r => r.Status, "ResEst", 1); Text(e, r => r.PaymentStatus, "ResEstPag", 1); Text(e, r => r.CancelReason, "ResMotCan", 100); Text(e, r => r.Notes, "ResObs", 200);
            Text(e, r => r.CreatedBy, "ResUsu", 10); Date(e, r => r.CreatedOn, "ResFecAlt"); Text(e, r => r.CreatedAtTime, "ResHorAlt", 8); Text(e, r => r.Flag, "ResFlg", 1);
            e.HasOne(r => r.Court).WithMany().HasForeignKey(r => r.CourtId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(r => r.Customer).WithMany().HasForeignKey(r => r.CustomerId).OnDelete(DeleteBehavior.Restrict);
            e.HasMany(r => r.Payments).WithOne().HasForeignKey(p => p.ReservationId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<Payment>(e =>
        {
            e.ToTable("RES001PAGO"); e.HasKey(p => new { p.ReservationId, p.Line });
            Col(e, p => p.ReservationId, "ResNro"); Col(e, p => p.Line, "PagLin").ValueGeneratedNever();
            Date(e, p => p.Date, "PagFec"); Money(e, p => p.Amount, "PagImp"); Col(e, p => p.Method, "PagMed"); Text(e, p => p.Notes, "PagObs", 100);
            Text(e, p => p.Voided, "PagAnu", 1); Text(e, p => p.CreatedBy, "PagUsu", 10); Date(e, p => p.VoidedOn, "PagFecAnu");
        });
        model.Entity<Block>(e =>
        {
            Table(e, "BLO001", b => b.Id, "BloNro");
            Col(e, b => b.CourtId, "CanCod"); Date(e, b => b.Date, "BloFec"); Text(e, b => b.StartTime, "BloHorDes", 5); Text(e, b => b.EndTime, "BloHorHas", 5);
            Col(e, b => b.Reason, "BloMot"); Text(e, b => b.Notes, "BloObs", 200); Text(e, b => b.CreatedBy, "BloUsu", 10);
            e.HasOne(b => b.Court).WithMany().HasForeignKey(b => b.CourtId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<Numerator>(e =>
        {
            e.ToTable("NUM001"); e.HasKey(n => n.Code);
            Text(e, n => n.Code, "NumCod", 10); Text(e, n => n.Description, "NumDsc", 30); Col(e, n => n.LastNumber, "NumUlt");
        });
        model.Entity<Parameters>(e =>
        {
            Table(e, "PAR001", p => p.Id, "ParCod");
            Text(e, p => p.CompanyName, "ParEmp", 40); Text(e, p => p.OpeningTime, "ParHorApe", 5); Text(e, p => p.ClosingTime, "ParHorCie", 5);
            Text(e, p => p.ExportDirectory, "ParDirExp", 100); Text(e, p => p.BackupDirectory, "ParDirRes", 100);
            Col(e, p => p.DepositPercent, "ParPorSen"); Col(e, p => p.CalendarCourts, "ParCanMax");
        });
        model.Entity<MenuOption>(e =>
        {
            Table(e, "MNU001", m => m.Id, "MnuCod");
            Text(e, m => m.Title, "MnuTit", 40); Text(e, m => m.Program, "MnuPgm", 20); Col(e, m => m.Order, "MnuOrd"); Text(e, m => m.Active, "MnuEst", 1);
        });
        model.Entity<ReportDefinition>(e =>
        {
            Table(e, "INF001", i => i.Id, "InfCod"); Text(e, i => i.Title, "InfTit", 40); Text(e, i => i.Program, "InfPgm", 20);
        });
        model.Entity<LogEntry>(e =>
        {
            e.ToTable("LOG001"); e.HasKey(l => l.Id);
            e.Property(l => l.Id).HasColumnName("LogNro").HasPrecision(10, 0).UseIdentityColumn();
            Date(e, l => l.Date, "LogFec"); Text(e, l => l.Time, "LogHor", 8); Text(e, l => l.User, "LogUsu", 10); Text(e, l => l.Program, "LogPgm", 20); Text(e, l => l.Text, "LogTxt", 250);
        });
        model.Entity<ReportRow>(e =>
        {
            e.ToTable("TMP001"); e.HasKey(t => new { t.User, t.Line });
            Text(e, t => t.User, "TmpUsu", 10); Col(e, t => t.Line, "TmpLin").ValueGeneratedNever(); Text(e, t => t.Text1, "TmpTxt1", 40); Text(e, t => t.Text2, "TmpTxt2", 40);
            Money(e, t => t.Number1, "TmpNum1"); Money(e, t => t.Number2, "TmpNum2"); Money(e, t => t.Number3, "TmpNum3");
        });
    }

    static void Table<T, TKey>(EntityTypeBuilder<T> e, string table, Expression<Func<T, TKey>> key, string column) where T : class
    {
        e.ToTable(table);
        e.HasKey(Expression.Lambda<Func<T, object?>>(Expression.Convert(key.Body, typeof(object)), key.Parameters));
        e.Property(key).HasColumnName(column).ValueGeneratedNever();   // la numeración es de NUM001, no de la base
    }

    static PropertyBuilder<P> Col<T, P>(EntityTypeBuilder<T> e, Expression<Func<T, P>> p, string column) where T : class =>
        e.Property(p).HasColumnName(column);

    // char(n) viene completado con espacios; el parámetro sale como char(n) para poder usar índices.
    static void Text<T>(EntityTypeBuilder<T> e, Expression<Func<T, string>> p, string column, int length) where T : class =>
        e.Property(p).HasColumnName(column).HasColumnType($"char({length})").HasConversion(v => v, v => v.TrimEnd());

    static void Money<T>(EntityTypeBuilder<T> e, Expression<Func<T, decimal>> p, string column) where T : class =>
        e.Property(p).HasColumnName(column).HasColumnType("money");

    static void Date<T>(EntityTypeBuilder<T> e, Expression<Func<T, DateTime>> p, string column) where T : class =>
        e.Property(p).HasColumnName(column).HasColumnType("datetime");
}
