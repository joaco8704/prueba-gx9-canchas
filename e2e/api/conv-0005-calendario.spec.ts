import { block, booking, customer, expect, FREE, given, setCourt, test, type Schemas } from "../support/test";

type Day = Schemas["DayCalendar"];

test("CONV-0005 TC-01 TC-02: el día muestra todas las canchas activas, de 08:00 a 23:00", async ({ api }) => {
  await given(setCourt(7, { status: "A" }), setCourt(8, { status: "I" }), "UPDATE PAR001 SET ParHorApe = '10:00', ParHorCie = '20:00', ParCanMax = 3;");
  const c = await api.get<Day>(`/calendar/day?date=${FREE}`);
  expect(c.courts.map((x) => x.id)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  expect(c.rows.map((r) => r.time)).toEqual(Array.from({ length: 16 }, (_, i) => `${String(i + 8).padStart(2, "0")}:00`));
});

test("CONV-0005 TC-03 TC-09: estado y número de cada turno", async ({ api }) => {
  const at = (id: number, hour: number, status = "R", minutes = "00") => booking({ id, status, start: `${String(hour).padStart(2, "0")}:${minutes}`, end: `${String(hour + 1).padStart(2, "0")}:${minutes}` });
  await given(
    customer(), at(900001, 8), at(900002, 9, "S"), at(900003, 10, "P"), at(900004, 11, "C"), at(900005, 12, "U"),
    at(900006, 14, "R", "30"), // cubre las 15:00, no las 14:00
    at(900007, 16, "S"), at(900008, 16, "C"), // la activa gana a la cancelada
    block({ id: 900001, start: "13:00", end: "14:00" }),
  );
  const c = await api.get<Day>(`/calendar/day?date=${FREE}`);
  expect(c.rows.slice(0, 9).map((r) => `${r.time} ${r.slots[0].state} ${r.slots[0].reservationId ?? ""}`.trim())).toEqual([
    "08:00 R 900001", "09:00 S 900002", "10:00 P 900003", "11:00 C 900004", "12:00 U 900005", "13:00 B", "14:00 L", "15:00 R 900006", "16:00 S 900007",
  ]);
});

test("CONV-0005 TC-07 TC-08: la semana empieza el lunes y sin cancha muestra la 1", async ({ api }) => {
  for (const date of ["2027-01-13", "2027-01-10"]) {
    const w = await api.get<Schemas["WeekCalendar"]>(`/calendar/week?date=${date}`);
    expect([w.court.id, w.days[0], w.days.length, w.rows[0].time, w.rows.at(-1)!.time]).toEqual([1, "2027-01-11", 7, "08:00", "23:00"]);
  }
});
