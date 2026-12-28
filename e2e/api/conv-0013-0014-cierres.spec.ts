import { booking, customer, day, debt, expect, given, legacyDate, newLogs, payment, test, type Schemas } from "../support/test";

test("CONV-0013 TC-01 TC-02 TC-03: calcula lo cobrado, exige aceptar la diferencia y deja cerrar dos veces", async ({ api }) => {
  const preview = (counted: number) => api.get<Schemas["CashPreview"]>(`/cash-closing/preview?counted=${counted}`);
  const before = await preview(0); // puede haber pagos de hoy en los datos cargados
  await given(customer(), booking({ id: 900001, price: 5000 }), payment({ booking: 900001, amount: 500 }), payment({ booking: 900001, line: 2, amount: 300, method: 2 }), payment({ booking: 900001, line: 3, amount: 200, voided: true }), payment({ booking: 900001, line: 4, amount: 999, date: day(-1) }));
  const counted = before.cash + 450;
  const p = await preview(counted);
  expect([p.cash, p.other, p.difference]).toEqual([before.cash + 500, before.other + 300, -50]);

  const lines = (await newLogs("CIE050")).length;
  await api.rejected("POST", "/cash-closing", { counted, acceptedDifference: null }, "Hay una diferencia de -50.00 en el efectivo", 409);
  expect(await newLogs("CIE050")).toHaveLength(lines);
  const text = `Cierre ${legacyDate(day())} efectivo ${p.cash.toFixed(2)} otros ${p.other.toFixed(2)} dif -50.00`;
  for (let i = 0; i < 2; i++) expect(await api.ok("POST", "/cash-closing", { counted, acceptedDifference: -50 })).toEqual({ text });
  expect((await newLogs("CIE050")).slice(lines).map((l) => l[1])).toEqual([text, text]);
});

test("CONV-0014 TC-01 TC-02 TC-03 TC-04: el cierre aplica cada decisión y registra todas", async ({ api }) => {
  await given(
    customer({ debt: 600 }),
    booking({ id: 900001, date: day(-1), balance: 0 }), booking({ id: 900002, date: day(-1), balance: 0, status: "U" }), booking({ id: 900003, date: day(), balance: 0 }),
    booking({ id: 900004, date: day(-1) }), booking({ id: 900005, date: day(-1), paid: 400, status: "S" }), booking({ id: 900006, date: day(-1) }),
  );
  const { withBalance, withoutBalance } = await api.get<Schemas["ClosingSummary"]>("/daily-closing/summary");
  expect((await api.all<Schemas["PendingRow"]>("/daily-closing/pending")).map((r) => r.id).filter((id) => id > 900000)).toEqual([900004, 900005, 900006]);
  const lines = (await newLogs("RES060")).length;
  const decisions = [{ reservationId: 900004, decision: "fulfilled" }, { reservationId: 900005, decision: "noShow" }, { reservationId: 900006, decision: "leave" }];
  expect(await api.ok("POST", "/daily-closing", { decisions })).toEqual({ processed: withBalance + withoutBalance });
  const status = await Promise.all([1, 2, 3, 4, 5, 6].map(async (n) => (await api.reservation(900000 + n)).status));
  expect(status).toEqual(["U", "U", "R", "U", "C", "R"]); // la 3 es de hoy
  expect(await api.reservation(900005)).toMatchObject({ cancelReason: "No se presento", balance: 600 });
  expect(await debt()).toBe(600);
  const log = (await newLogs("RES060")).slice(lines).map((l) => l[1]);
  expect(log).toHaveLength(withBalance + withoutBalance);
  expect(log).toContain("Reserva 900006 procesada en el cierre diario");
});
