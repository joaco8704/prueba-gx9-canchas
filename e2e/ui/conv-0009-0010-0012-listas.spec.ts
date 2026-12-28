import { booking, CLIENT, CLIENT_NAME, customer, day, expect, FREE, given, money, test, type Schemas } from "../support/test";

const query = `/reservas/consulta?desde=${FREE}&hasta=${FREE}`;

test("CONV-0009 TC-01: los filtros se combinan y se pueden quitar", async ({ app }) => {
  await given(customer(), booking({ id: 900001, court: 2 }), booking({ id: 900002, court: 2, start: "12:00", end: "13:00", status: "C" }), booking({ id: 900003, court: 3 }));
  await app.open(query, "Reservas");
  await expect(app.rows()).toHaveCount(3);
  await app.fill({ Cancha: "2" });
  await expect(app.rows()).toHaveCount(2);
  await app.fill({ Estado: "R" });
  await expect(app.rows()).toHaveCount(1);
  await expect(app.row("900001")).toBeVisible();
  await app.fill({ Cancha: "", Estado: "" });
  await expect(app.rows()).toHaveCount(3);
});

test("CONV-0009 TC-02: cancelar desde la consulta, con No y con Sí", async ({ app, api }) => {
  await given(customer(), booking({ id: 900001 }));
  await app.open(query, "Reservas");
  await app.click("Cancelar reserva 900001");
  await app.answer("¿Cancela la reserva seleccionada?", "No");
  expect((await api.reservation(900001)).status).toBe("R");
  await app.click("Cancelar reserva 900001");
  await app.answer("¿Cancela la reserva seleccionada?", "Sí");
  await expect(app.row("900001")).toContainText("Cancelada");
  expect(await api.reservation(900001)).toMatchObject({ status: "C", cancelReason: "Cancelada desde la consulta" });
});

test("CONV-0009 TC-03: cancelar desde el detalle no tiene efecto en la consulta ni en reservas del día", async ({ app, api }) => {
  await given(customer(), booking({ id: 900001 }));
  for (const [path, title] of [[query, "Reservas"], [`/reservas-del-dia?fecha=${FREE}`, "Reservas del día"]]) {
    await app.open(path, title);
    await app.click("Detalle de la reserva 900001");
    await app.dialog("Reserva 900001").click("Cancelar reserva");
    await app.noDialog();
    expect((await api.reservation(900001)).status).toBe("R");
  }
});

test("CONV-0009 TC-05 CA-2: el listado de un período incluye las canceladas y se imprime", async ({ app }) => {
  await given(customer(), booking({ id: 900001 }), booking({ id: 900002, court: 2, price: 500, status: "C" }));
  await app.open(query, "Reservas");
  const list = await app.newTab(() => app.click("Imprimir"), "Listado de reservas");
  await expect(list.row("900001")).toBeVisible();
  await expect(list.row("900002")).toBeVisible();
  await expect(list.root.locator("tr", { hasText: "Totales:" })).toContainText(`${money(1500)}${money(1000)}`);
  await list.expectPrint();
});

test("CONV-0010 TC-01 CA-1: marcar dos reservas como cumplidas de una vez", async ({ app, api }) => {
  await given(customer(), booking({ id: 900001, balance: 500 }), booking({ id: 900002, court: 2, paid: 1000, status: "P" }));
  await app.open(`/reservas-del-dia?fecha=${FREE}`, "Reservas del día");
  for (const id of [900001, 900002]) await app.field(`Seleccionar reserva ${id}`).check();
  await app.click("Marcar cumplidas");
  await expect(app.text("Se marcaron 2 reservas como cumplidas")).toBeVisible();
  expect(await api.reservation(900001)).toMatchObject({ status: "U", balance: 500 });
  expect((await api.reservation(900002)).status).toBe("U");
});

test("CONV-0012 TC-01 TC-02: pendientes muestra el total y cancela con su motivo", async ({ app, api }) => {
  await given(customer({ debt: 1000 }), booking({ id: 900001, date: "2001-01-01" })); // la más vieja sale primera
  const total = async () => money((await api.get<Schemas["PendingSummary"]>("/reservations/pending-payment/summary")).balance);
  await app.open("/pendientes", "Reservas pendientes de cobro");
  await expect(app.value("Total pendiente")).toHaveText(await total());
  await app.click("Detalle de la reserva 900001");
  await app.dialog("Reserva 900001").click("Cancelar reserva");
  await app.answer("¿Cancela la reserva 900001?", "Sí");
  await expect(app.row("900001")).toHaveCount(0);
  await expect(app.value("Total pendiente")).toHaveText(await total());
  expect(await api.reservation(900001)).toMatchObject({ status: "C", cancelReason: "Cancelada desde pendientes de cobro" });
});

test("CONV-0018 TC-06 TC-07: el tablero lista desde hoy y cancela con su motivo", async ({ app, api }) => {
  await given(customer(), booking({ id: 900001, date: day(-1), start: "06:00", end: "07:00" }), booking({ id: 900002, date: day(), start: "06:00", end: "07:00" }));
  await app.open("/", "Gestión de turnos de canchas");
  await expect(app.row("900002")).toContainText(CLIENT_NAME);
  await expect(app.row("900001")).toHaveCount(0);
  await app.click("Ver reserva 900002");
  await app.dialog("Reserva 900002").click("Cancelar reserva");
  await app.answer("¿Cancela la reserva 900002?", "Sí");
  await expect(app.row("900002")).toHaveCount(0);
  expect(await api.reservation(900002)).toMatchObject({ status: "C", cancelReason: "Cancelada desde el tablero", customerId: CLIENT });
});
