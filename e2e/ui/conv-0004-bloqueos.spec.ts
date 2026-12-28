import { block, booking, CLIENT_NAME, customer, day, expect, FREE, given, plus, shown, test, type Schemas } from "../support/test";

test("CONV-0004 TC-03 TC-04 TC-05: el alta propone hoy y mantenimiento, y rechaza horas invertidas y fechas pasadas", async ({ app }) => {
  await app.open("/bloqueos", "Bloqueos de canchas");
  await app.click("Nuevo");
  const form = app.dialog("Nuevo bloqueo");
  await expect(form.field("Fecha")).toHaveValue(day());
  await expect(form.field("Motivo")).toHaveValue("1");
  await form.click("Elegir cancha");
  await app.pickCourt("Cancha 1");
  await form.fill({ "Hora desde": "10:00", "Hora hasta": "10:00" });
  await form.click("Confirmar");
  await expect(form.text("La hora hasta debe ser mayor a la hora desde")).toBeVisible();
  await form.fill({ Fecha: day(-1), "Hora hasta": "12:00" });
  await form.click("Confirmar");
  await expect(form.text("No se pueden bloquear fechas pasadas")).toBeVisible();
});

test("CONV-0004 TC-06 CA-1: bloquear sobre una reserva la muestra en el aviso y graba igual", async ({ app, api }) => {
  await given(customer(), booking({ id: 900001, start: "11:00", end: "12:00" }));
  await app.open("/bloqueos", "Bloqueos de canchas");
  await app.click("Nuevo");
  const form = app.dialog("Nuevo bloqueo");
  await form.click("Elegir cancha");
  await app.pickCourt("Cancha 1");
  await form.fill({ Fecha: FREE, "Hora desde": "10:00", "Hora hasta": "12:00", Motivo: "4" });
  await form.click("Confirmar");
  const affected = app.dialog("Atención: estas reservas quedan dentro del bloqueo");
  await expect(affected.rows()).toHaveCount(1);
  await expect(affected.row("900001")).toContainText(CLIENT_NAME);
  await affected.click("Aceptar");
  await app.noDialog();
  const blocks = await api.all<Schemas["BlockRow"]>(`/blocks?from=${FREE}`);
  expect(blocks).toMatchObject([{ date: FREE, startTime: "10:00", endTime: "12:00", reason: 4 }]);
});

test("CONV-0004 TC-07 TC-08: el filtro desde y la baja con No y con Sí", async ({ app }) => {
  await given(block({ id: 900001, date: plus(FREE, -1) }), block({ id: 900002 }));
  await app.open("/bloqueos", "Bloqueos de canchas");
  await expect(app.row("900001")).toBeVisible();
  await app.fill({ Desde: FREE });
  await expect(app.row("900001")).toHaveCount(0);
  await expect(app.row("900002")).toContainText(shown(FREE));
  await app.click("Eliminar bloqueo 900002");
  await app.answer("¿Elimina el bloqueo?", "No");
  await expect(app.row("900002")).toBeVisible();
  await app.click("Eliminar bloqueo 900002");
  await app.answer("¿Elimina el bloqueo?", "Sí");
  await expect(app.row("900002")).toHaveCount(0);
});

test("CONV-0004 CA-2 TC-13: reubicar tres reservas eligiendo mover, cancelar y dejar", async ({ app, api }) => {
  const at = (id: number, hour: number) => booking({ id, start: `${hour}:00`, end: `${hour + 1}:00` });
  await given(customer({ debt: 3000 }), block({ id: 900001, start: "10:00", end: "13:00" }), at(900001, 10), at(900002, 11), at(900003, 12));
  await app.open("/bloqueos", "Bloqueos de canchas");
  await app.click("Reubicar reservas del bloqueo 900001");
  const one = app.dialog("Reserva afectada por un bloqueo");
  await expect(one.text("Reserva 900001:")).toBeVisible();
  await one.click("Mover");
  await expect(one.text("La cancha no existe")).toBeVisible();
  await one.click("Buscar cancha");
  await app.pickCourt("Cancha 2");
  await one.click("Mover");
  await expect(one.text("Reserva 900002:")).toBeVisible();
  await one.click("Cancelar reserva");
  await expect(one.text("Reserva 900003:")).toBeVisible();
  await one.click("Dejar");
  await expect(app.dialog("Reubicar reservas").text("Se recorrieron todas las reservas afectadas (3).")).toBeVisible();
  expect(await api.reservation(900001)).toMatchObject({ courtId: 2, status: "R" });
  expect(await api.reservation(900002)).toMatchObject({ courtId: 1, status: "C", cancelReason: "Cancha bloqueada" });
  expect(await api.reservation(900003)).toMatchObject({ courtId: 1, status: "R" });
});
