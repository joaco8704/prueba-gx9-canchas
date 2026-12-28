namespace Canchas.Api.Data;

// Nombres del modelo nuevo. El nombre físico del legado está en CanchasDb.

public class Court { public short Id { get; set; } public string Name { get; set; } = ""; public short Type { get; set; } public string Description { get; set; } = ""; public decimal Price { get; set; } public short SlotMinutes { get; set; } public string Status { get; set; } = ""; public string Photo { get; set; } = ""; public DateTime CreatedOn { get; set; } public string CreatedBy { get; set; } = ""; }

public class Customer { public int Id { get; set; } public string Name { get; set; } = ""; public string Phone { get; set; } = ""; public string Email { get; set; } = ""; public string Notes { get; set; } = ""; public decimal Debt { get; set; } public DateTime LastReservationOn { get; set; } public int ReservationCount { get; set; } public DateTime CreatedOn { get; set; } }

public class Reservation
{
    public int Id { get; set; } public DateTime Date { get; set; } public short CourtId { get; set; } public string StartTime { get; set; } = ""; public string EndTime { get; set; } = "";
    public int CustomerId { get; set; } public string ContactPhone { get; set; } = ""; public decimal Price { get; set; } public decimal Paid { get; set; } public decimal Balance { get; set; }
    public string Status { get; set; } = ""; public string PaymentStatus { get; set; } = ""; public string CancelReason { get; set; } = ""; public string Notes { get; set; } = "";
    public string CreatedBy { get; set; } = ""; public DateTime CreatedOn { get; set; } public string CreatedAtTime { get; set; } = ""; public string Flag { get; set; } = "";
    public Court Court { get; set; } = null!; public Customer Customer { get; set; } = null!; public List<Payment> Payments { get; set; } = [];
}

public class Payment { public int ReservationId { get; set; } public short Line { get; set; } public DateTime Date { get; set; } public decimal Amount { get; set; } public short Method { get; set; } public string Notes { get; set; } = ""; public string Voided { get; set; } = ""; public string CreatedBy { get; set; } = ""; public DateTime VoidedOn { get; set; } }

public class Block { public int Id { get; set; } public short CourtId { get; set; } public DateTime Date { get; set; } public string StartTime { get; set; } = ""; public string EndTime { get; set; } = ""; public short Reason { get; set; } public string Notes { get; set; } = ""; public string CreatedBy { get; set; } = ""; public Court Court { get; set; } = null!; }

public class Numerator { public string Code { get; set; } = ""; public string Description { get; set; } = ""; public int LastNumber { get; set; } }

public class Parameters { public short Id { get; set; } public string CompanyName { get; set; } = ""; public string OpeningTime { get; set; } = ""; public string ClosingTime { get; set; } = ""; public string ExportDirectory { get; set; } = ""; public string BackupDirectory { get; set; } = ""; public short DepositPercent { get; set; } public short CalendarCourts { get; set; } }

public class MenuOption { public short Id { get; set; } public string Title { get; set; } = ""; public string Program { get; set; } = ""; public short Order { get; set; } public string Active { get; set; } = ""; }

public class ReportDefinition { public short Id { get; set; } public string Title { get; set; } = ""; public string Program { get; set; } = ""; }

public class LogEntry { public decimal Id { get; set; } public DateTime Date { get; set; } public string Time { get; set; } = ""; public string User { get; set; } = ""; public string Program { get; set; } = ""; public string Text { get; set; } = ""; }

public class ReportRow { public string User { get; set; } = ""; public int Line { get; set; } public string Text1 { get; set; } = ""; public string Text2 { get; set; } = ""; public decimal Number1 { get; set; } public decimal Number2 { get; set; } public decimal Number3 { get; set; } }
