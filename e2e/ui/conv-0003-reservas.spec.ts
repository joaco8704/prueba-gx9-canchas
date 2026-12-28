import { booking, CLIENT_NAME, customer, debt, expect, FREE, given, money, payment, setCourt, test } from "../support/test";

test("CONV-0003 TC-06 TC-08 CA-1: el alta viene cargada, crea la reserva y rechaza una superpuesta", async ({ app, api }) => {
  await given(customer(), setCourt(2, { price: 1000, status: "A" }));
  const create = async (start: string, end: string) => {
    await app.open(`/reservas?fecha=${FREE}&cancha=2&hora=${start}`, "Nueva reserva");
    await expect(app.field("Fecha")).toHaveValue(FREE);
    await expect(app.field("Cancha")).toHaveValue("2 · Cancha 2");
    await expect(app.field("Hora inicio")).toHaveValue(start);
    await expect(app.field("Precio acordado")).toHaveValue("1000"); // una hora, aunque dure más
    await expect(app.field("Precio acordado")).toBeEditable();
    await app.click("Elegir cliente");
    await app.pickCustomer(CLIENT_NAME);
    await app.fill({ "Hora fin": end });
  };
  await create("18:00", "20:00");
  await expect(app.text("Horario disponible")).toBeVisible();
  await app.click("Confirmar");
  await expect(app.text(/Se grabó la reserva \d+/)).toBeVisible();
  const id = Number(new URL(app.page.url()).searchParams.get("numero"));
  expect(await api.reservation(id)).toMatchObject({ status: "R", price: 1000, balance: 1000, courtId: 2, endTime: "20:00" });

  await create("19:00", "21:00");
  await expect(app.text("El horario está ocupado por otra reserva")).toBeVisible();
  await app.click("Confirmar");
  await expect(app.text("El horario esta ocupado por otra reserva")).toBeVisible();
});

test("CONV-0003 TC-16 TC-13 CA-2: cancelar pide el motivo, deja saldo y deuda en cero y bloquea la ficha", async ({ app, api }) => {
  await given(customer({ debt: 600 }), booking({ id: 900001, paid: 400, status: "S" }), payment({ booking: 900001, amount: 400 }));
  await app.open("/reservas?numero=900001", "Reserva 900001");
  await app.fill({ Estado: "C" });
  await app.click("Confirmar");
  await app.dialog("Cancelación de la reserva 900001").click("Aceptar"); // sin escribir motivo
  await expect(app.text("Reserva cancelada: Sin motivo. No se puede modificar.")).toBeVisible();
  await expect(app.value("Saldo")).toHaveText(money(0));
  await expect(app.button("Confirmar")).toBeDisabled();
  expect(await api.reservation(900001)).toMatchObject({ status: "C", cancelReason: "Sin motivo", paid: 400 });
  expect(await debt()).toBe(0);
});

test("CONV-0003 TC-17: un pago sin importe se rechaza; con importe queda de hoy y en efectivo", async ({ app, api }) => {
  await given(customer(), booking({ id: 900001 }));
  await app.open("/reservas?numero=900001", "Reserva 900001");
  await app.click("Agregar pago");
  await app.click("Confirmar");
  await expect(app.text("El importe del pago debe ser mayor a cero")).toBeVisible();
  await app.fill({ Importe: "400" });
  await app.click("Confirmar");
  await expect(app.value("Saldo")).toHaveText(money(600));
  await expect(app.value("Estado de pago")).toHaveText("Pago parcial");
  await expect(app.field("Estado")).toHaveValue("S");
  expect((await api.reservation(900001)).payments).toMatchObject([{ line: 1, method: 1, amount: 400 }]);
});
