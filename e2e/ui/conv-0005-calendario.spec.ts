import { block, booking, customer, expect, FREE, given, plus, setCourt, shown, test } from "../support/test";

const at = (id: number, hour: number, status: string) => booking({ id, status, start: `${String(hour).padStart(2, "0")}:00`, end: `${String(hour + 1).padStart(2, "0")}:00` });

test("CONV-0005 TC-03: texto y color de cada estado", async ({ app }) => {
  await given(customer(), at(900001, 8, "R"), at(900002, 9, "S"), at(900003, 10, "P"), at(900004, 11, "C"), at(900005, 12, "U"), block({ id: 900001, start: "13:00", end: "14:00" }));
  await app.open(`/calendario?fecha=${FREE}`, "Calendario de turnos");
  // Los RGB de WCAL010.
  const expected = [
    ["08:00", "Reservado 900001", "rgb(255, 255, 128)"],
    ["09:00", "Seña 900002", "rgb(255, 200, 120)"],
    ["10:00", "Pagado 900003", "rgb(150, 230, 150)"],
    ["11:00", "Cancelado 900004", "rgb(200, 200, 200)"],
    ["12:00", "Cumplido 900005", "rgb(170, 200, 255)"],
    ["13:00", "BLOQUEADO", "rgb(255, 140, 140)"],
    ["14:00", "Libre", "rgb(255, 255, 255)"],
  ];
  for (const [time, text, color] of expected) {
    await expect(app.cell("Cancha 1", time)).toHaveText(text);
    await expect(app.cell("Cancha 1", time).locator("..")).toHaveCSS("background-color", color);
  }
});

test("CONV-0005 TC-01 CA-3: la cancha 7 aparece en el calendario diario, y la inactiva no", async ({ app }) => {
  await given(setCourt(7, { status: "A" }), setCourt(8, { status: "I" }));
  await app.open(`/calendario?fecha=${FREE}`, "Calendario de turnos");
  await expect(app.headers()).toHaveText(["Hora", ...[1, 2, 3, 4, 5, 6, 7].map((n) => `Cancha ${n}`)]);
  await expect(app.rows()).toHaveCount(16);
});

test("CONV-0005 TC-04 CA-2: se reserva en un turno libre o cancelado, y no en uno pagado", async ({ app }) => {
  await given(customer(), at(900001, 10, "P"), at(900002, 11, "C"));
  await app.open(`/calendario?fecha=${FREE}`, "Calendario de turnos");
  await app.click("Reservar");
  await expect(app.text("Elija un turno del calendario")).toBeVisible();
  await app.cell("Cancha 1", "10:00").click();
  await app.click("Reservar");
  await expect(app.text("El turno no está libre")).toBeVisible();
  for (const [court, time] of [["1", "11:00"], ["2", "15:00"]]) {
    await app.cell(`Cancha ${court}`, time).click();
    await app.click("Reservar");
    await expect(app.title("Nueva reserva")).toBeVisible();
    await expect(app.field("Fecha")).toHaveValue(FREE);
    await expect(app.field("Hora inicio")).toHaveValue(time);
    await expect(app.field("Cancha")).toHaveValue(`${court} · Cancha ${court}`);
    await app.link(/Volver al calendario/).click();
    await expect(app.title("Calendario de turnos")).toBeVisible();
  }
});

test("CONV-0005 TC-05: cancelar desde Ver turno graba el motivo del calendario", async ({ app, api }) => {
  await given(customer(), at(900001, 10, "R"));
  await app.open(`/calendario?fecha=${FREE}`, "Calendario de turnos");
  await app.cell("Cancha 1", "10:00").click();
  await app.click("Ver turno");
  await app.dialog("Reserva 900001").click("Cancelar reserva");
  await app.answer("¿Cancela la reserva 900001?", "Sí");
  await app.noDialog();
  await expect(app.cell("Cancha 1", "10:00")).toHaveText("Cancelado 900001");
  expect(await api.reservation(900001)).toMatchObject({ status: "C", cancelReason: "Cancelada desde el calendario" });
});

test("CONV-0005 TC-06: elegir fecha desde una reserva avisa que hay que cambiarla a mano", async ({ app }) => {
  await app.open(`/reservas?fecha=${FREE}&cancha=1&hora=10:00`, "Nueva reserva");
  await app.click("Disponibilidad");
  for (const n of [0, 1]) await app.dialog(`Calendario de turnos: ${shown(plus(FREE, n))}`).click("Día siguiente >");
  await app.dialog(`Calendario de turnos: ${shown(plus(FREE, 2))}`).click("Elegir fecha");
  await expect(app.text(`Eligió el ${shown(plus(FREE, 2))}. Cambie la fecha de la reserva y verifique el horario`)).toBeVisible();
  await expect(app.field("Fecha")).toHaveValue(FREE);
});

test("CONV-0005 TC-07 TC-08: la semana empieza el lunes y sin cancha muestra la 1", async ({ app }) => {
  const days = ["Lun 11/01", "Mar 12/01", "Mié 13/01", "Jue 14/01", "Vie 15/01", "Sáb 16/01", "Dom 17/01"];
  for (const date of ["2027-01-13", "2027-01-10"]) {
    await app.open(`/calendario/semana?fecha=${date}`, "Calendario semanal");
    await expect(app.headers()).toHaveText(["Hora", ...days]);
    await expect(app.field("Cancha")).toHaveValue("1");
    await expect(app.rows()).toHaveCount(16);
  }
});
