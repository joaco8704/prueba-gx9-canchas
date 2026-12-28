import { block, booking, CLIENT, customer, day, debt, expect, FREE, given, lastNumber, newLogs, number, payment, setCourt, setNumber, test, type Api, type Schemas } from "../support/test";
import { lockCustomer } from "../support/db";

type Detail = Schemas["ReservationDetail"];
const valid = { date: FREE, courtId: 1, startTime: "18:00", endTime: "19:00", customerId: CLIENT, contactPhone: "099", price: 1000 as number | null, status: "R", cancelReason: null, notes: "Obs", payments: [] as object[] };
const create = async (api: Api, change: Partial<typeof valid> = {}) => (await api.ok<Schemas["ReservationSaved"]>("POST", "/reservations", { ...valid, ...change })).reservation;
const input = (r: Detail) => ({ date: r.date, courtId: r.courtId, startTime: r.startTime, endTime: r.endTime, customerId: r.customerId, contactPhone: r.contactPhone, price: r.price, status: r.status, cancelReason: r.cancelReason, notes: r.notes, payments: [] as object[] });
const update = async (api: Api, r: Detail, change: object = {}) => (await api.ok<Schemas["ReservationSaved"]>("PUT", `/reservations/${r.id}`, { reservation: { ...input(r), ...change }, version: r.version })).reservation;
const cash = (amount: number) => ({ line: null, date: null, amount, method: null, notes: null });

test("CONV-0003 TC-01 TC-21: un horario se superpone solo si hay minutos en común", async ({ api }) => {
  await given(customer(), booking({ id: 900001, start: "18:00", end: "19:00" }), block({ id: 900001, court: 2 }));
  const check = async (courtId: number, start: string, end: string, extra = "") => {
    const a = await api.get<Schemas["Availability"]>(`/availability?courtId=${courtId}&date=${FREE}&start=${start}&end=${end}${extra}`);
    return a.occupied ? "ocupado" : a.blocked ? "bloqueado" : "libre";
  };
  expect(await check(2, "11:00", "13:00")).toBe("bloqueado");
  expect(await check(2, "12:00", "13:00")).toBe("libre");
  expect(await check(1, "18:30", "19:30")).toBe("ocupado");
  expect(await check(1, "19:00", "20:00")).toBe("libre");
  expect(await check(1, "18:30", "19:30", "&reservationId=900001")).toBe("libre"); // no se pisa a sí misma
});

test("CONV-0003 TC-02: un numerador inexistente empieza en 1", async ({ api }) => {
  await given(customer(), "DELETE FROM NUM001 WHERE NumCod = 'RES';");
  // Las reservas 1 y 2 ya existen: el alta se rechaza, pero el número queda tomado.
  for (const n of [1, 2]) {
    expect((await api.send("POST", "/reservations", valid)).status).toBe(409);
    expect(await lastNumber("RES")).toBe(n);
  }
});

test("CONV-0003 TC-03: un número tomado y descartado no se reutiliza", async ({ api }) => {
  await given(customer(), setNumber("RES", 900100));
  const lost = await api.ok<Schemas["WizardSummary"]>("POST", "/reservations/wizard/prepare", { date: FREE, courtId: 1, startTime: "18:00", durationMinutes: 60, customerId: CLIENT, price: 1000, deposit: 0, method: 1 });
  expect(lost.id).toBe(900101);
  expect((await create(api)).id).toBe(900102);
});

test("CONV-0003 TC-04: el log guarda usuario, fecha y hora, y no queda si la operación falla", async ({ api }) => {
  await given(customer(), booking({ id: 900001, paid: 400, status: "S" }), payment({ booking: 900001, amount: 400 }));
  const before = (await newLogs("PAG051")).length;
  await api.rejected("POST", "/reservations/900001/payments/9/void", { pending: [], lastLine: 1 }, "El pago no existe", 404);
  expect(await newLogs("PAG051")).toHaveLength(before);
  await api.ok("POST", "/reservations/900001/payments/1/void", { pending: [], lastLine: 1 });
  expect((await newLogs("PAG051")).at(-1)).toEqual([api.user, "Anulado el pago 1 de la reserva 900001 por 400.00", day(), expect.stringMatching(/^\d\d:\d\d:\d\d$/)]);
});

test("CONV-0003 TC-05 TC-07 TC-20: el alta toma el número siguiente, sin pagos y sin cambiar la deuda", async ({ api }) => {
  await given(customer(), setNumber("RES", 900100));
  const r = await create(api);
  expect(r).toMatchObject({ id: 900101, status: "R", paymentStatus: "N", price: 1000, paid: 0, balance: 1000, createdBy: api.user, createdOn: day(), flag: "N", contactPhone: "099", notes: "Obs" });
  expect(r.createdAtTime).toMatch(/^\d\d:\d\d:\d\d$/);
  expect(await api.get(`/customers/${CLIENT}`)).toMatchObject({ debt: 0, reservationCount: 0, lastReservationOn: FREE }); // BR-0109
});

test("CONV-0003 TC-08 TC-09: propone el precio de una hora y el saldo sigue al precio", async ({ api }) => {
  await given(customer(), setCourt(1, { price: 1000 }));
  let r = await create(api, { endTime: "20:00", price: null });
  expect(r.price).toBe(1000);
  r = await update(api, r, { payments: [cash(400)] });
  expect(r).toMatchObject({ price: 1000, paid: 400, balance: 600 });
  expect(await update(api, r, { price: 1500 })).toMatchObject({ price: 1500, paid: 400, balance: 1100 });
});

test("CONV-0003 TC-10: una cancha inactiva impide el alta pero no la modificación", async ({ api }) => {
  await given(customer());
  const r = await create(api);
  await given(setCourt(1, { status: "I" }));
  await api.rejected("POST", "/reservations", { ...valid, startTime: "20:00", endTime: "21:00" }, "La cancha esta inactiva");
  expect((await update(api, r, { notes: "Otra" })).notes).toBe("Otra");
});

test("CONV-0003 TC-11: el inicio va de 08:00 a 23:30", async ({ api }) => {
  await given(customer());
  for (const startTime of ["07:59", "23:31"]) await api.rejected("POST", "/reservations", { ...valid, startTime, endTime: "24:00" }, "Hora de inicio fuera del horario del complejo");
  expect(await create(api, { startTime: "08:00", endTime: "09:00" })).toMatchObject({ startTime: "08:00" });
  expect(await create(api, { startTime: "23:30", endTime: "24:00" })).toMatchObject({ startTime: "23:30", endTime: "24:00" });
});

test("CONV-0003 TC-12 TC-14 TC-15 CA-1: rechaza horarios inválidos u ocupados y permite fechas pasadas", async ({ api }) => {
  await given(customer(), setNumber("RES", 900100), block({ id: 900001, court: 2 }));
  await create(api);
  await api.rejected("POST", "/reservations", { ...valid, endTime: "18:00" }, "La hora de fin debe ser mayor a la de inicio");
  await api.rejected("POST", "/reservations", { ...valid, startTime: "18:30", endTime: "19:30" }, "El horario esta ocupado por otra reserva");
  await api.rejected("POST", "/reservations", { ...valid, courtId: 2, startTime: "11:00", endTime: "13:00" }, "La cancha esta bloqueada en ese horario");
  expect(await lastNumber("RES")).toBe(900101); // los rechazos no gastan números
  expect((await create(api, { date: day(-1), startTime: "08:00", endTime: "09:00" })).date).toBe(day(-1));
});

test("CONV-0003 TC-13 TC-16 TC-25 CA-2: cancelar pide motivo, conserva los pagos y baja la deuda", async ({ api }) => {
  await given(customer({ debt: 600 }), booking({ id: 900001, paid: 400, status: "S" }), payment({ booking: 900001, amount: 400 }));
  const r = await update(api, await api.reservation(900001), { status: "C", cancelReason: "" });
  expect(r).toMatchObject({ status: "C", cancelReason: "Sin motivo", balance: 0, paid: 400 });
  expect(r.payments).toMatchObject([{ amount: 400, voided: false }]);
  expect(await debt()).toBe(0);
  await api.rejected("PUT", "/reservations/900001", { reservation: { ...input(r), notes: "x" }, version: r.version }, "No se puede modificar una reserva cancelada");
});

test("CONV-0003 TC-17 TC-18: un pago necesita importe, por defecto es de hoy y en efectivo, y no se borra", async ({ api }) => {
  await given(customer());
  const r = await create(api);
  await api.rejected("PUT", `/reservations/${r.id}`, { reservation: { ...input(r), payments: [cash(0)] }, version: r.version }, "El importe del pago debe ser mayor a cero");
  const { payments } = await update(api, r, { payments: [cash(300)] });
  expect(payments).toMatchObject([{ line: 1, date: day(), method: 1, amount: 300, voided: false, createdBy: api.user, voidedOn: null }]);
  for (const path of ["", "/payments/1"]) await api.rejected("DELETE", `/reservations/${r.id}${path}`, undefined, "No se borra: las reservas se cancelan y los pagos se anulan");
});

test("CONV-0003 TC-19: si falla el recálculo, la reserva queda grabada y se avisa", async ({ api }) => {
  await given(customer({ debt: 50 }));
  const release = await lockCustomer(CLIENT); // GeneXus tiene tomado al cliente
  try {
    const saved = await api.ok<Schemas["ReservationSaved"]>("POST", "/reservations", { ...valid, payments: [cash(400)] });
    expect(saved.warnings).toEqual([expect.stringContaining("La reserva se grabó")]);
    expect(saved.reservation).toMatchObject({ balance: 1000, paid: 0, status: "R", payments: [{ amount: 400 }] });
  } finally {
    release();
  }
  expect(await debt()).toBe(50);
});

test("CONV-0003 TC-22 TC-24: el recálculo ignora los pagos anulados y ajusta la deuda por la diferencia", async ({ api }) => {
  await given(customer({ debt: 1000, last: day(-300) }), booking({ id: 900001 }), payment({ booking: 900001, amount: 400 }), payment({ booking: 900001, line: 2, amount: 100, voided: true }));
  let r = await update(api, await api.reservation(900001), { notes: "recalcula" });
  expect(r).toMatchObject({ paid: 400, balance: 600, status: "S", paymentStatus: "P" });
  expect(await api.get(`/customers/${CLIENT}`)).toMatchObject({ debt: 600, lastReservationOn: FREE });
  r = await update(api, r, { status: "C" });
  expect(r.balance).toBe(0);
});

for (const [status, paid, expected, paymentStatus] of [["R", 0, "R", "N"], ["R", 400, "S", "P"], ["S", 1000, "P", "T"], ["U", 400, "U", "P"]] as const)
  test(`CONV-0003 TC-23: en ${status} con ${paid} pagado queda en ${expected}`, async ({ api }) => {
    await given(customer(), booking({ id: 900001, status }), ...(paid ? [payment({ booking: 900001, amount: paid })] : []));
    expect(await update(api, await api.reservation(900001), { notes: "recalcula" })).toMatchObject({ status: expected, paymentStatus, balance: 1000 - paid });
  });

test("Seis altas simultáneas del mismo turno graban una sola", async ({ api }) => {
  await given(customer());
  const results = await Promise.all(Array.from({ length: 6 }, () => api.send("POST", "/reservations", valid)));
  expect(results.map((r) => r.status).sort()).toEqual([200, 422, 422, 422, 422, 422]);
  expect(await number(`SELECT COUNT(*) FROM RES001 WHERE CliCod = ${CLIENT}`)).toBe(1);
});
