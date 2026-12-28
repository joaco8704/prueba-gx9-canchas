import { booking, customer, day, expect, given, newLogs, payment, test, type Schemas } from "../support/test";

test("CONV-0013 TC-02 CA-1: cerrar con diferencia pregunta, y con Sí queda la línea en el log", async ({ app, api }) => {
  await given(customer(), booking({ id: 900001, price: 5000 }), payment({ booking: 900001, amount: 500 }));
  const { cash } = await api.get<Schemas["CashPreview"]>("/cash-closing/preview?counted=0");
  const lines = (await newLogs("CIE050")).length;
  await app.open("/cierre-caja", "Cierre de caja");
  await app.fill({ "Efectivo contado": String(cash - 50) });
  await app.click("Aceptar");
  await app.answer("Hay una diferencia de -50.00 en el efectivo. ¿Cierra igual?", "No");
  expect(await newLogs("CIE050")).toHaveLength(lines);
  await app.click("Aceptar");
  await app.answer("Hay una diferencia de -50.00 en el efectivo. ¿Cierra igual?", "Sí");
  await expect(app.text(/^Cierre .* dif -50\.00$/)).toBeVisible();
  const log = await newLogs("CIE050");
  expect(log).toHaveLength(lines + 1);
  expect(log.at(-1)![1]).toContain("dif -50.00");
});

test("CONV-0014 CA-1: cerrar un día con y sin saldo usando las tres decisiones", async ({ app, api }) => {
  const old = (id: number, balance: number, hour: number) => booking({ id, date: "2001-01-01", balance, start: `${hour}:00`, end: `${hour + 1}:00` }); // las más viejas salen primeras
  await given(customer({ debt: 3000 }), old(900001, 0, 10), old(900002, 1000, 11), old(900003, 1000, 12), old(900004, 1000, 13), booking({ id: 900005, date: day(), balance: 0 }));
  const { withBalance, withoutBalance } = await api.get<Schemas["ClosingSummary"]>("/daily-closing/summary");
  await app.open("/cierre-diario", "Cierre diario");
  await app.field("Cumplida 900002").check();
  await app.field("No vino 900003").check();
  await expect(app.field("Dejar 900004")).toBeChecked();
  await app.click("Procesar");
  await app.answer(`Pasan a Cumplida ${withoutBalance + 1} reservas y se cancelan 1 por «No vino». Quedan como están ${withBalance - 2}. ¿Procesa el cierre?`, "Sí");
  await expect(app.text(`Reservas procesadas: ${withBalance + withoutBalance}`)).toBeVisible();
  const status = await Promise.all([1, 2, 3, 4, 5].map(async (n) => (await api.reservation(900000 + n)).status));
  expect(status).toEqual(["U", "U", "C", "R", "R"]);
  expect((await api.reservation(900003)).cancelReason).toBe("No se presento");
});
