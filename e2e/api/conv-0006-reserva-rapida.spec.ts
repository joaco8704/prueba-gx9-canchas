import { block, booking, CLIENT, customer, day, expect, FREE, given, lastNumber, plus, setCourt, setNumber, test, type Schemas } from "../support/test";

const valid = { date: FREE, courtId: 1, startTime: "18:00", endTime: "19:00", customerId: CLIENT, contactPhone: "099", price: 1000, deposit: 0, method: 1, notes: "Obs" };
type Detail = Schemas["ReservationDetail"];

test("CONV-0006 TC-01: rechaza sin cliente, con horas invertidas, ocupada o bloqueada", async ({ api }) => {
  await given(customer(), setNumber("RES", 900100), booking({ id: 900001, start: "18:00", end: "19:00" }), block({ id: 900001, court: 2 }));
  await api.rejected("POST", "/reservations/quick", { ...valid, customerId: 0 }, "Falta el cliente");
  await api.rejected("POST", "/reservations/quick", { ...valid, endTime: "17:00" }, "La hora hasta debe ser mayor");
  await api.rejected("POST", "/reservations/quick", { ...valid, startTime: "18:30", endTime: "19:30" }, "El horario esta ocupado");
  await api.rejected("POST", "/reservations/quick", { ...valid, courtId: 2, startTime: "11:00", endTime: "13:00" }, "La cancha esta bloqueada en ese horario");
  expect(await lastNumber("RES")).toBe(900100);
});

test("CONV-0006 TC-02 TC-03: acepta cancha inactiva, fecha pasada y 07:00, y sin precio toma el de la cancha", async ({ api }) => {
  await given(customer(), setCourt(1, { price: 1000, status: "I" }));
  expect(await api.ok<Detail>("POST", "/reservations/quick", { ...valid, date: day(-1), startTime: "07:00", endTime: "08:00", price: 0 })).toMatchObject({ date: day(-1), startTime: "07:00", price: 1000 });
});

test("CONV-0006 TC-06 TC-07 TC-08: la seña crea el pago, y actualiza deuda, cantidad y última reserva", async ({ api }) => {
  await given(customer({ last: plus(FREE, 5) }));
  const quick = (startTime: string, endTime: string, deposit: number) => api.ok<Detail>("POST", "/reservations/quick", { ...valid, startTime, endTime, deposit });
  expect(await quick("18:00", "19:00", 300)).toMatchObject({ status: "S", paymentStatus: "P", paid: 300, balance: 700, payments: [{ line: 1, amount: 300, notes: "Seña" }] });
  expect(await api.get(`/customers/${CLIENT}`)).toMatchObject({ debt: 700, reservationCount: 1, lastReservationOn: FREE }); // pisa una fecha posterior
  expect(await quick("19:00", "20:00", 0)).toMatchObject({ status: "R", paymentStatus: "N", balance: 1000, payments: [] });
  expect(await quick("20:00", "21:00", 1000)).toMatchObject({ status: "S", paymentStatus: "P", balance: 0 });
});
