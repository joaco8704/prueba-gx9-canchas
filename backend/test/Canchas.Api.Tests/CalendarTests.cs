using System.Net;
using Canchas.Api.Data;
using Canchas.Api.Features.Calendar;
using Canchas.Api.Features.Reservations;
using Microsoft.EntityFrameworkCore;
using static System.Net.Http.HttpMethod;

namespace Canchas.Api.Tests;

/// <summary>CONV-0005, sección 9. TC-04 y TC-06 (mensajes y fecha elegida) son de la pantalla.</summary>
public class CalendarTests(TestApp app) : ApiScenario(app)
{
    const string Url = "/api/v1/calendar";
    const int Client = 900001;
    static readonly DateTime Day = DateTime.Today.AddYears(2);
    static Reservation Res(int id, string start, string end, string status = "R", short court = 1, int days = 0) { var r = Booking(id, court, Client, 1000, 0, status); r.Date = Day.AddDays(days); r.StartTime = start; r.EndTime = end; return r; }
    static Block Blocked(int id, string start, string end) => new() { Id = id, CourtId = 1, Date = Day, StartTime = start, EndTime = end, Reason = 1, CreatedBy = "PRUEBA" };
    static Task NewClient() => Insert(new Customer { Id = Client, Name = "Cliente calendario", Phone = "K-1", LastReservationOn = CanchasDb.EmptyDate, CreatedOn = DateTime.Today });
    Task<DayCalendar> GetDay() => Get<DayCalendar>($"{Url}/day?date={Day:yyyy-MM-dd}");
    static Slot At(DayCalendar c, string time, short court = 1) => c.Rows.Single(r => r.Time == time).Slots[c.Courts.ToList().FindIndex(x => x.Id == court)];

    [Fact]
    public async Task TC01_TC02_All_active_courts_and_fixed_hours()
    {
        await Db(d => d.Courts.Where(c => c.Id <= 7).ExecuteUpdateAsync(s => s.SetProperty(c => c.Status, "A")));
        await Db(d => d.Courts.Where(c => c.Id == 8).ExecuteUpdateAsync(s => s.SetProperty(c => c.Status, "I")));
        await Db(d => d.Parameters.ExecuteUpdateAsync(s => s.SetProperty(p => p.OpeningTime, "10:00").SetProperty(p => p.ClosingTime, "20:00")));
        var c = await GetDay();
        Assert.True(c.Courts.Select(x => (int)x.Id).SequenceEqual([1, 2, 3, 4, 5, 6, 7]));
        Assert.Equal((16, "08:00", "23:00"), (c.Rows.Count, c.Rows[0].Time, c.Rows[^1].Time));
        Assert.All(c.Rows, r => Assert.Equal(7, r.Slots.Count));
    }

    [Fact]
    public async Task TC03_TC09_State_and_number_of_each_slot()
    {
        await NewClient();
        await Insert(
            Res(900001, "08:00", "09:00"), Res(900002, "09:00", "10:00", "S"), Res(900003, "10:00", "11:00", "P"), Res(900004, "11:00", "12:00", "C"), Res(900005, "12:00", "13:00", "U"),
            Res(900006, "14:30", "15:30"),                                          // cubre las 15:00, no las 14:00
            Res(900007, "16:00", "17:00", "S"), Res(900008, "16:00", "17:00", "C"),  // la activa gana a la cancelada
            Res(900009, "17:00", "18:00", "C"), Res(900010, "17:00", "18:00", "C"),  // entre canceladas, la primera
            Res(900011, "18:00", "19:00", "C"), Res(900012, "19:00", "20:00"));
        await Insert(Blocked(900001, "13:00", "14:00"), Blocked(900002, "18:00", "20:00"));
        var c = await GetDay();
        Assert.Equal(("R", 900001), (At(c, "08:00").State, At(c, "08:00").ReservationId));
        Assert.Equal(new Slot("S", 900002), At(c, "09:00"));
        Assert.Equal(new Slot("P", 900003), At(c, "10:00"));
        Assert.Equal(new Slot("C", 900004), At(c, "11:00"));
        Assert.Equal(new Slot("U", 900005), At(c, "12:00"));
        Assert.Equal(new Slot("B", null), At(c, "13:00"));
        Assert.Equal(new Slot("L", null), At(c, "14:00"));
        Assert.Equal(new Slot("R", 900006), At(c, "15:00"));
        Assert.Equal(new Slot("S", 900007), At(c, "16:00"));
        Assert.Equal(new Slot("C", 900009), At(c, "17:00"));
        Assert.Equal(new Slot("B", 900011), At(c, "18:00"));   // bloqueado sobre una cancelada: conserva el número
        Assert.Equal(new Slot("R", 900012), At(c, "19:00"));   // la reserva activa gana al bloqueo
        Assert.Equal(new Slot("L", null), At(c, "08:00", 2));
    }

    [Theory]
    [InlineData("2027-01-13")] [InlineData("2027-01-10")] [InlineData("2027-01-11")]
    public async Task TC07_TC08_Week_starts_on_monday_and_defaults_to_court_1(string date)
    {
        var w = await Get<WeekCalendar>($"{Url}/week?date={date}");
        Assert.Equal((1, new DateOnly(2027, 1, 11), new DateOnly(2027, 1, 17)), (w.Court.Id, w.Days[0], w.Days[^1]));
        Assert.Equal((16, "08:00", "23:00"), (w.Rows.Count, w.Rows[0].Time, w.Rows[^1].Time));
        Assert.All(w.Rows, r => Assert.Equal(7, r.Slots.Count));
    }

    [Fact]
    public async Task Week_shows_only_the_requested_court()
    {
        await NewClient();
        await Insert(Res(900001, "10:00", "11:00", court: 2), Res(900002, "10:00", "11:00", court: 3));
        var w = await Get<WeekCalendar>($"{Url}/week?date={Day:yyyy-MM-dd}&courtId=2");
        var index = w.Days.ToList().IndexOf(DateOnly.FromDateTime(Day));
        if (index >= 0) Assert.Equal(new Slot("R", 900001), w.Rows.Single(r => r.Time == "10:00").Slots[index]);   // un domingo muestra la semana siguiente
        Assert.DoesNotContain(w.Rows.SelectMany(r => r.Slots), s => s.ReservationId == 900002);
        await Rejected(HttpMethod.Get, $"{Url}/week?date={Day:yyyy-MM-dd}&courtId=999", null, "La cancha no existe", HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task TC05_Cancelling_from_the_calendar_keeps_its_reason()
    {
        await NewClient();
        await Insert(Res(900001, "10:00", "11:00"));
        var r = await Ok<ReservationDetail>(Post, "/api/v1/reservations/900001/cancel", new CancelInput("Cancelada desde el calendario"));
        Assert.Equal(("C", "Cancelada desde el calendario"), (r.Status, r.CancelReason));
        Assert.Equal(new Slot("C", 900001), At(await GetDay(), "10:00"));
    }
}
