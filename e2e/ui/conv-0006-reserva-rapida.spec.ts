import { CLIENT, CLIENT_NAME, customer, debt, expect, FREE, given, test } from "../support/test";

test("CONV-0006 TC-04 CA-2: avisa la deuda al elegir el cliente", async ({ app }) => {
  await given(customer({ debt: 500 }));
  await app.open("/reserva-rapida", "Reserva rápida");
  await app.click("Buscar cliente");
  await app.pickCustomer(CLIENT_NAME);
  await expect(app.text("ATENCIÓN: el cliente debe 500.00")).toBeVisible();
});

test("CONV-0006 TC-05: cancelar el alta de un cliente elige el de mayor código", async ({ app }) => {
  await given(customer(), customer({ id: 999000, name: "El Mayor" }));
  await app.open("/reserva-rapida", "Reserva rápida");
  await app.click("Nuevo cliente");
  await app.dialog("Nuevo cliente").click("Cancelar");
  await expect(app.field("Cliente")).toHaveValue("999000 · El Mayor");
});

test("CONV-0006 TC-01 TC-06 CA-1: cargar una reserva con seña crea el pago, el estado y la deuda", async ({ app, api }) => {
  await given(customer());
  await app.open("/reserva-rapida", "Reserva rápida");
  await app.click("Grabar");
  await expect(app.text("Falta el cliente")).toBeVisible();
  await app.click("Buscar cancha");
  await app.pickCourt("Cancha 1");
  await app.click("Buscar cliente");
  await app.pickCustomer(CLIENT_NAME);
  await app.fill({ Fecha: FREE, "Hora desde": "18:00", "Hora hasta": "19:00", Precio: "1000", Seña: "300" });
  await app.click("¿Disponible?");
  await expect(app.text("El horario está libre")).toBeVisible();
  await app.click("Grabar");
  const saved = app.text(/Reserva \d+ grabada/);
  await expect(saved).toBeVisible();
  const id = Number(/\d+/.exec(await saved.innerText())![0]);
  expect(await api.reservation(id)).toMatchObject({ status: "S", paymentStatus: "P", balance: 700, payments: [{ line: 1, amount: 300, notes: "Seña" }] });
  expect(await debt(CLIENT)).toBe(700);
  await expect(app.field("Cliente")).toHaveValue("");
  await expect(app.field("Fecha")).toHaveValue(FREE);
});
