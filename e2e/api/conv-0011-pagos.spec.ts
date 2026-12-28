import { booking, customer, day, debt, expect, given, newLogs, payment, test, type Api, type Schemas } from "../support/test";

const url = "/reservations/900001/payments";
type Payments = Schemas["ReservationPayments"];
const pay = (api: Api, ...amounts: number[]) => api.ok<Payments>("POST", url, { payments: amounts.map((amount) => ({ amount, method: 1, notes: null })) });
const status = async (api: Api) => {
  const r = await api.reservation(900001);
  return `${r.status} ${r.paymentStatus} ${r.balance}`;
};

test("CONV-0011 TC-01 TC-06: el importe debe ser positivo, puede superar el saldo y baja la deuda", async ({ api }) => {
  await given(customer({ debt: 1000 }), booking({ id: 900001 }));
  await api.rejected("POST", url, { payments: [{ amount: 100, method: 1 }, { amount: 0, method: 1 }] }, "El importe debe ser mayor a cero");
  expect((await api.get<Payments>(url)).payments).toEqual([]); // o todos o ninguno
  await pay(api, 400);
  expect(await debt()).toBe(600);
  expect(await pay(api, 1200)).toMatchObject({ paid: 1600, balance: -600 });
});

test("CONV-0011 TC-04: el pago nuevo sigue la numeración, con fecha de hoy y usuario", async ({ api }) => {
  await given(customer(), booking({ id: 900001, paid: 300, status: "S" }), payment({ booking: 900001, amount: 100, date: day(-3) }), payment({ booking: 900001, line: 2, amount: 200, date: day(-3) }));
  expect((await pay(api, 400)).payments.at(-1)).toMatchObject({ line: 3, date: day(), createdBy: api.user, voided: false });
});

for (const initial of ["R", "C"])
  test(`CONV-0011 TC-03 TC-05: pagar una reserva en ${initial} la pasa a Seña y a Pagada`, async ({ api }) => {
    await given(customer({ debt: 1000 }), booking({ id: 900001, status: initial }));
    await pay(api, 400);
    expect(await status(api)).toBe("S P 600");
    await pay(api, 600);
    expect(await status(api)).toBe("P T 0");
  });

test("CONV-0011 TC-07: anular marca el pago, escribe el log y recalcula", async ({ api }) => {
  await given(customer({ debt: 600 }), booking({ id: 900001, paid: 400, status: "S" }), payment({ booking: 900001, amount: 400 }));
  expect(await api.ok<Payments>("POST", `${url}/1/void`, { pending: [], lastLine: 1 })).toMatchObject({ paid: 0, balance: 1000, payments: [{ voided: true, voidedOn: day() }] });
  expect(await status(api)).toBe("R N 1000");
  expect(await debt()).toBe(1000);
  expect((await newLogs("PAG051")).at(-1)![1]).toBe("Anulado el pago 1 de la reserva 900001 por 400.00");
});

test("CONV-0011 TC-08: anular también graba los pagos sin confirmar", async ({ api }) => {
  await given(customer({ debt: 600 }), booking({ id: 900001, paid: 400, status: "S" }), payment({ booking: 900001, amount: 400 }));
  expect(await api.ok<Payments>("POST", `${url}/1/void`, { pending: [{ amount: 250, method: 3, notes: "Nuevo" }], lastLine: 1 })).toMatchObject({ paid: 250, balance: 750, payments: [{ voided: true }, { voided: false, amount: 250 }] });
});

test("Pagos simultáneos se suman todos y repetir un envío no cobra dos veces", async ({ api }) => {
  await given(customer({ debt: 1000 }), booking({ id: 900001 }));
  await Promise.all(Array.from({ length: 5 }, () => pay(api, 100)));
  const key = `cobro-${Date.now()}`;
  for (let i = 0; i < 2; i++) await api.ok("POST", url, { payments: [{ amount: 50, method: 1 }] }, { key });
  expect(await api.get(url)).toMatchObject({ paid: 550, balance: 450 });
  expect(await debt()).toBe(450);
});
