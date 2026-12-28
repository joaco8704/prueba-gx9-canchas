import { booking, CLIENT, customer, day, debt, expect, given, lastNumber, setCourt, setNumber, test, type Api, type Schemas } from "../support/test";

const valid = { name: "Cancha nueva", type: 7, description: "Techada", price: 1000, slotMinutes: 60, status: "A", photo: "" };
const court = (api: Api, id: number) => api.get<Schemas["CourtDetail"]>(`/courts/${id}`);
const input = ({ name, type, description, price, slotMinutes, status, photo }: Schemas["CourtDetail"]) => ({ name, type, description, price, slotMinutes, status, photo });
const amounts = async (api: Api, id: number) => {
  const { price, balance } = await api.reservation(id);
  return [price, balance];
};

test("CONV-0001 TC-01: el alta toma el número siguiente, la fecha y el usuario", async ({ api }) => {
  await given(setNumber("CAN", 20));
  const { court: saved } = await api.ok<Schemas["CourtSaved"]>("POST", "/courts", valid);
  expect(saved).toMatchObject({ ...valid, id: 21, createdOn: day(), createdBy: api.user });
  expect(await court(api, 21)).toEqual(saved);
});

test("CONV-0001 TC-03 TC-04 TC-05: rechaza datos incorrectos sin gastar número", async ({ api }) => {
  const before = await lastNumber("CAN");
  await api.rejected("POST", "/courts", { ...valid, name: " " }, "Falta el nombre de la cancha");
  await api.rejected("POST", "/courts", { ...valid, type: 6 }, "Tipo de cancha incorrecto");
  await api.rejected("POST", "/courts", { ...valid, price: 0 }, "El precio debe ser mayor a cero");
  expect(await lastNumber("CAN")).toBe(before);
  await api.ok("POST", "/courts", valid); // el tipo 7 se acepta
});

test("CONV-0001 TC-06: una duración no habitual avisa y graba", async ({ api }) => {
  const saved = await api.ok<Schemas["CourtSaved"]>("POST", "/courts", { ...valid, slotMinutes: 75 });
  expect(saved.warnings).toEqual(["Atencion: la duracion no es la habitual (60 o 90)"]);
  expect((await court(api, saved.court.id)).slotMinutes).toBe(75);
});

test("CONV-0001 TC-07: las canchas no se borran", async ({ api }) => {
  await api.rejected("DELETE", "/courts/1", undefined, "Las canchas no se borran, se pasan a Inactiva");
  expect((await court(api, 1)).id).toBe(1);
});

test("CONV-0001 TC-08 TC-11 TC-12: el cambio de precio alcanza a las reservas futuras sin pagos solo si se acepta", async ({ api }) => {
  await given(
    customer({ debt: 700 }), setCourt(1, { price: 1000 }),
    booking({ id: 900001, date: day(1) }), booking({ id: 900002, date: day(1), status: "C" }), booking({ id: 900003, date: day(-1) }), booking({ id: 900004, date: day(1), paid: 300, status: "S" }), booking({ id: 900005, date: day(1), court: 2 }),
  );
  let c = await court(api, 1);
  const save = async (change: object, updateFutureReservations: boolean) => {
    const r = await api.ok<Schemas["CourtSaved"]>("PUT", "/courts/1", { court: { ...input(c), ...change }, version: c.version, updateFutureReservations });
    c = r.court;
    return r.updatedReservations;
  };
  expect(await save({ price: 1100 }, false)).toBe(0);
  expect(await amounts(api, 900001)).toEqual([1000, 1000]);
  expect(await save({ name: "Otro nombre" }, true)).toBe(0); // sin cambio de precio no se tocan reservas
  expect(await save({ price: 1200 }, true)).toBeGreaterThanOrEqual(2);
  expect(await amounts(api, 900001)).toEqual([1200, 1200]);
  expect(await amounts(api, 900002)).toEqual([1200, 1200]); // también la cancelada (BR-0034)
  expect(await amounts(api, 900003)).toEqual([1000, 1000]); // pasada
  expect(await amounts(api, 900004)).toEqual([1000, 700]); // con pagos
  expect(await amounts(api, 900005)).toEqual([1000, 1000]); // otra cancha
  expect(await debt(CLIENT)).toBe(700);
});

test("CONV-0001 TC-10: el selector lista solo las activas", async ({ api }) => {
  await given(setCourt(2, { status: "I" }));
  const ids = async (query: string) => (await api.all<Schemas["CourtRow"]>(`/courts${query}`, 3)).map((c) => c.id);
  expect(await ids("")).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(await ids("?active=true")).toEqual([1, 3, 4, 5, 6, 7]);
});

test("CONV-0001 TC-13 TC-14 TC-15: el aumento redondea y no toca canchas inactivas ni reservas con pagos", async ({ api }) => {
  await given(
    customer({ debt: 700 }), setCourt(1, { price: 1005, status: "A" }), setCourt(2, { price: 1000, status: "I" }),
    booking({ id: 900001, date: day(5) }), booking({ id: 900002, date: day(5), paid: 300, status: "S" }), booking({ id: 900003, date: day(1) }),
  );
  const increase = (percent: number) => api.ok("POST", "/courts/price-increase", { percent, from: day(5) });
  await increase(0);
  expect((await court(api, 1)).price).toBe(1005);
  await increase(10);
  expect([(await court(api, 1)).price, (await court(api, 2)).price]).toEqual([1106, 1000]); // 1105,50 → 1106
  expect(await amounts(api, 900001)).toEqual([1100, 1100]);
  expect(await amounts(api, 900002)).toEqual([1000, 700]);
  expect(await amounts(api, 900003)).toEqual([1000, 1000]); // anterior a la fecha pedida
  expect(await debt(CLIENT)).toBe(700);
});

test("Un cambio ajeno en el medio no se pisa, y repetir un envío no aumenta dos veces", async ({ api }) => {
  const c = await court(api, 2);
  await given(setCourt(2, { price: 4321 })); // GeneXus graba en el medio
  await api.rejected("PUT", "/courts/2", { court: { ...input(c), name: "X" }, version: c.version, updateFutureReservations: false }, "Otro usuario modificó este dato", 409);
  await given(setCourt(1, { price: 1000 }));
  const key = `aumento-${Date.now()}`;
  await Promise.all([1, 2].map(() => api.ok("POST", "/courts/price-increase", { percent: 10, from: day() }, { key })));
  expect((await court(api, 1)).price).toBe(1100);
});
