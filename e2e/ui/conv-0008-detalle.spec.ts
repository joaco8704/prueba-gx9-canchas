import { booking, CLIENT_NAME, customer, expect, FREE, given, money, payment, plus, shown, test, type App } from "../support/test";

const week = (n: number) => plus(FREE, 7 * n);
const details = async (app: App) => {
  await app.open(`/calendario?fecha=${FREE}`, "Calendario de turnos");
  await app.cell("Cancha 1", "18:00").click();
  await app.click("Ver turno");
  await expect(app.dialog("Reserva 900001").value("Cliente")).toHaveText(CLIENT_NAME);
  return app.dialog("Reserva 900001");
};

test("CONV-0008 TC-01: pedir cancelar pregunta si está activa y avisa si ya está cancelada", async ({ app }) => {
  await given(customer(), booking({ id: 900001, start: "18:00", end: "19:00" }));
  const dialog = await details(app);
  await dialog.click("Cancelar reserva");
  await app.answer("¿Cancela la reserva 900001?", "Sí");
  await app.noDialog();
  await expect(app.cell("Cancha 1", "18:00")).toHaveText("Cancelado 900001");
  await app.click("Ver turno");
  await dialog.click("Cancelar reserva");
  await expect(dialog.text("La reserva ya está cancelada")).toBeVisible();
});

test("CONV-0008 TC-03 CA-1: el turno fijo avisa la semana ocupada, genera las otras y abre la última", async ({ app }) => {
  await given(customer(), booking({ id: 900001, start: "18:00", end: "19:00" }), booking({ id: 900002, date: week(2), start: "18:30", end: "19:30" }));
  await (await details(app)).click("Turno fijo semanal");
  const result = app.dialog("Turno fijo semanal");
  await expect(result.text(`El ${shown(week(2))} ya está ocupado, no se generó el turno`)).toBeVisible();
  await expect(result.root.getByRole("listitem")).toHaveText([1, 3, 4].map((n) => new RegExp(`: ${shown(week(n))}$`)));
  await result.click("Revisar la última");
  await expect(app.title(/^Reserva \d+$/)).toBeVisible();
  await expect(app.field("Fecha")).toHaveValue(week(4));
  await expect(app.value("Marca de proceso")).toHaveText("F");
});

test("CONV-0008 TC-05 CA-2: el comprobante muestra e imprime la reserva con sus pagos", async ({ app }) => {
  await given(customer(), booking({ id: 900001, start: "18:00", end: "19:00", paid: 400, status: "S" }), payment({ booking: 900001, amount: 400 }), payment({ booking: 900001, line: 2, amount: 100, method: 2, voided: true }));
  const dialog = await details(app);
  const receipt = await app.newTab(() => dialog.click("Comprobante"), "Comprobante de reserva");
  await expect(receipt.value("Reserva")).toHaveText("900001");
  await expect(receipt.value("Fecha")).toHaveText(`${shown(FREE)} · 18:00 a 19:00`);
  await expect(receipt.value("Precio")).toHaveText(money(1000));
  await expect(receipt.value("Pagado")).toHaveText(money(400));
  await expect(receipt.value("Saldo")).toHaveText(money(600));
  await expect(receipt.rows()).toHaveText([/400,00Efectivo\s*No/, /100,00Transferencia\s*Sí/]);
  await receipt.expectPrint();
});
