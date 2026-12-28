import { block, booking, CLIENT, CLIENT_NAME, customer, day, debt, expect, FREE, given, lastNumber, plus, setNumber, test, type Schemas } from "../support/test";

const valid = { date: FREE as string | null, courtId: 1, startTime: "10:00", endTime: "12:00", reason: 2 as number | null, notes: "Obs" };
type Block = Schemas["BlockDetail"];

test("CONV-0004 TC-01 TC-02 TC-03: número siguiente, usuario, y por defecto hoy y mantenimiento", async ({ api }) => {
  await given(setNumber("BLO", 900007));
  expect(await api.ok<Block>("POST", "/blocks", { ...valid, id: 5, createdBy: "OTRO" })).toMatchObject({ id: 900008, createdBy: api.user, reason: 2, notes: "Obs" });
  expect(await api.ok<Block>("POST", "/blocks", { ...valid, date: null, reason: null })).toMatchObject({ id: 900009, date: day(), reason: 1 });
});

test("CONV-0004 TC-04 TC-05: rechaza horas invertidas y altas pasadas, pero deja modificar un bloqueo viejo", async ({ api }) => {
  await given(setNumber("BLO", 900007), block({ id: 900001, date: day(-1) }));
  await api.rejected("POST", "/blocks", { ...valid, endTime: "10:00" }, "La hora hasta debe ser mayor a la hora desde");
  await api.rejected("POST", "/blocks", { ...valid, date: day(-1) }, "No se pueden bloquear fechas pasadas");
  expect(await lastNumber("BLO")).toBe(900007);
  const { version } = await api.get<Block>("/blocks/900001");
  expect((await api.ok<Block>("PUT", "/blocks/900001", { block: { ...valid, date: day(-1), notes: "Cambio" }, version })).notes).toBe("Cambio");
});

test("CONV-0004 TC-06 TC-09: informa las reservas activas que se superponen y graba igual", async ({ api }) => {
  await given(customer(), booking({ id: 900001, start: "09:00", end: "10:00" }), booking({ id: 900002, start: "11:30", end: "12:30" }), booking({ id: 900003, start: "11:00", end: "12:00", status: "C" }));
  const { id } = await api.ok<Block>("POST", "/blocks", valid);
  expect(await api.all(`/blocks/${id}/affected-reservations`)).toMatchObject([{ id: 900002, customerName: CLIENT_NAME, status: "R" }]);
});

test("CONV-0004 TC-07: filtra desde una fecha", async ({ api }) => {
  await given(block({ id: 900001, date: plus(FREE, -1) }), block({ id: 900002 }));
  const ids = async (query = "") => (await api.all<Schemas["BlockRow"]>(`/blocks${query}`, 5)).map((b) => b.id).filter((id) => id > 900000);
  expect(await ids(`?from=${FREE}`)).toEqual([900002]);
  expect(await ids()).toEqual([900001, 900002]);
});

test("CONV-0004 TC-08: eliminar borra la fila", async ({ api }) => {
  await given(block({ id: 900001 }));
  await api.ok("DELETE", "/blocks/900001");
  expect((await api.send("GET", "/blocks/900001")).status).toBe(404);
});

test("CONV-0004 TC-10 TC-11 TC-12 TC-13: cada reubicación se graba por separado", async ({ api }) => {
  await given(
    customer({ debt: 1000 }), block({ id: 900001 }),
    booking({ id: 900001 }), booking({ id: 900002, start: "11:00", end: "12:00" }), booking({ id: 900009, court: 2 }),
  );
  const decide = (reservationId: number, decision: string, courtId: number | null = null) => ["/blocks/900001/relocations", { reservationId, decision, courtId }] as const;
  await api.rejected("POST", ...decide(900001, "move"), "La cancha no existe"); // BR-0014
  expect((await api.reservation(900001)).courtId).toBe(1);
  await api.ok("POST", ...decide(900001, "move", 2)); // ocupada: cambia igual, sin tocar el precio
  expect(await api.reservation(900001)).toMatchObject({ courtId: 2, price: 1000, status: "R" });
  expect(await api.reservation(900002)).toMatchObject({ courtId: 1, status: "R" });
  await api.ok("POST", ...decide(900002, "cancel"));
  expect(await api.reservation(900002)).toMatchObject({ status: "C", cancelReason: "Cancha bloqueada", balance: 1000 });
  expect(await debt(CLIENT)).toBe(1000);
});
