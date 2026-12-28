import { booking, customer, day, expect, given, money, newLogs, payment, shown, test, type App, type Schemas } from "../support/test";

const open = async (app: App) => {
  await app.open("/reservas?numero=900001", "Reserva 900001");
  await app.click("Cobrar");
  return app.dialog("Pagos de la reserva 900001");
};
type Payments = Schemas["ReservationPayments"];
const url = "/reservations/900001/payments";

test("CONV-0011 TC-01 TC-02 CA-1: agregar dos pagos y descartar no graba; confirmar sí, y cerrar pregunta", async ({ app, api }) => {
  await given(customer({ debt: 1000 }), booking({ id: 900001 }));
  const dialog = await open(app);
  const add = async (amount: string, rows: number) => {
    await dialog.fill({ Importe: amount });
    await dialog.click("Agregar pago");
    await expect(dialog.row("Sin confirmar")).toHaveCount(rows);
  };
  await dialog.click("Agregar pago");
  await expect(dialog.text("El importe debe ser mayor a cero")).toBeVisible();
  await add("1200", 1);
  await expect(dialog.text("Atención: el pago supera el saldo")).toBeVisible();
  await add("100", 2);
  await dialog.click("Descartar");
  await expect(dialog.row("Sin confirmar")).toHaveCount(0);
  expect((await api.get<Payments>(url)).payments).toEqual([]);

  await add("400", 1);
  await dialog.click("Confirmar");
  await expect(dialog.text("Pagos confirmados")).toBeVisible();
  await expect(dialog.value("Saldo")).toHaveText(money(600));

  await add("50", 1);
  await dialog.click("Cerrar");
  await app.answer("Hay cambios sin confirmar. ¿Los confirma?", "No");
  await app.noDialog();
  expect(await api.get<Payments>(url)).toMatchObject({ paid: 400 });
});

test("CONV-0011 TC-07 TC-08 CA-2: anular un pago graba también el que estaba sin confirmar", async ({ app, api }) => {
  await given(customer({ debt: 600 }), booking({ id: 900001, paid: 400, status: "S" }), payment({ booking: 900001, amount: 400 }));
  const dialog = await open(app);
  await dialog.fill({ Importe: "250", Medio: "3" });
  await dialog.click("Agregar pago");
  await dialog.click("Anular pago 1");
  await app.answer("¿Anula el pago seleccionado? También se graban los pagos sin confirmar.", "Sí");
  await expect(dialog.row("Sin confirmar")).toHaveCount(0);
  await expect(dialog.button("Descartar")).toBeDisabled(); // ya no hay nada que descartar
  await expect(dialog.rows()).toHaveText([new RegExp(`^1.*${money(400)}Efectivo.*Sí`), new RegExp(`^2${shown(day())}${money(250)}Mercado Pago.*No`)]);
  expect(await api.get<Payments>(url)).toMatchObject({ paid: 250, balance: 750, payments: [{ voided: true, voidedOn: day() }, { voided: false, amount: 250 }] });
  expect((await newLogs("PAG051")).at(-1)![1]).toBe("Anulado el pago 1 de la reserva 900001 por 400.00");
});

test("CONV-0011 TC-03: una reserva cancelada también se puede cobrar, sin aviso", async ({ app, api }) => {
  await given(customer(), booking({ id: 900001, status: "C", reason: "X" }));
  const dialog = await open(app);
  await dialog.fill({ Importe: "400" });
  await dialog.click("Agregar pago");
  await dialog.click("Confirmar");
  await expect(dialog.text("Pagos confirmados")).toBeVisible();
  expect((await api.reservation(900001)).status).toBe("S");
});
