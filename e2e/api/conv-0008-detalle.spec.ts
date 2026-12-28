import { block, booking, CLIENT, CLIENT_NAME, customer, expect, FREE, given, payment, plus, setNumber, test, type Schemas } from "../support/test";

const week = (n: number) => plus(FREE, 7 * n);
const slot = { start: "18:00", end: "19:00" };
const generate = "/reservations/900001/weekly";
type Weekly = Schemas["WeeklyResult"];

test.beforeEach(() => given(customer(), setNumber("RES", 900100), booking({ id: 900001, ...slot, paid: 400, status: "S" })));

test("CONV-0008 TC-02: el turno fijo copia las cuatro semanas siguientes, sin pagos y con marca F", async ({ api }) => {
  const w = await api.ok<Weekly>("POST", generate);
  expect(w).toEqual({ occupied: [], generated: [1, 2, 3, 4].map((n) => ({ id: 900100 + n, date: week(n) })) });
  expect(await api.reservation(900101)).toMatchObject({ date: week(1), startTime: "18:00", endTime: "19:00", price: 1000, paid: 0, balance: 1000, status: "R", flag: "F", payments: [] });
});

test("CONV-0008 TC-03 TC-04 CA-1: saltea la semana ocupada, no mira bloqueos y no cambia al cliente", async ({ api }) => {
  await given(booking({ id: 900002, date: week(2), start: "18:30", end: "19:30" }), block({ id: 900001, date: week(1), start: "08:00", end: "24:00" }));
  const w = await api.ok<Weekly>("POST", generate);
  expect(w.occupied).toEqual([week(2)]);
  expect(w.generated.map((g) => g.date)).toEqual([week(1), week(3), week(4)]);
  expect(await api.get(`/customers/${CLIENT}`)).toMatchObject({ debt: 0, reservationCount: 0 });
});

test("CONV-0008 TC-05: el comprobante incluye los pagos anulados", async ({ api }) => {
  await given(payment({ booking: 900001, amount: 400 }), payment({ booking: 900001, line: 2, amount: 100, method: 2, voided: true }));
  expect(await api.get("/reservations/900001/receipt")).toMatchObject({ customerName: CLIENT_NAME, contactPhone: "099", price: 1000, paid: 400, balance: 600, payments: [{ amount: 400, voided: false }, { amount: 100, voided: true }] });
});
