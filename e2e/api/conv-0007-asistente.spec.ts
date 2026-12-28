import { block, booking, CLIENT, customer, day, debt, expect, FREE, given, setCourt, setNumber, test, type Api, type Schemas } from "../support/test";

const url = "/reservations/wizard";
const valid = { date: FREE, courtId: 1, startTime: "18:00", durationMinutes: 60, customerId: CLIENT, price: 1000, deposit: 300, method: 1 };
const prepare = (api: Api, change = {}) => api.ok<Schemas["WizardSummary"]>("POST", `${url}/prepare`, { ...valid, ...change });
const confirm = (api: Api, id: number, change = {}) => api.ok<Schemas["ReservationDetail"]>("POST", `${url}/confirm`, { id, reservation: { ...valid, ...change } });

test.beforeEach(() => given(customer(), setNumber("RES", 900100)));

test("CONV-0007 TC-01: el paso 1 exige cancha y una fecha desde hoy", async ({ api }) => {
  await api.rejected("GET", `${url}/slots?courtId=0&date=${day()}`, undefined, "Elija una cancha y una fecha valida");
  await api.rejected("GET", `${url}/slots?courtId=1&date=${day(-1)}`, undefined, "Elija una cancha y una fecha valida");
  expect(await api.get<object[]>(`${url}/slots?courtId=1&date=${day()}`)).toHaveLength(16);
});

test("CONV-0007 TC-02: ofrece los turnos libres y calcula el fin", async ({ api }) => {
  await given(booking({ id: 900001 }), booking({ id: 900002, start: "11:00", end: "12:00", status: "C" }), block({ id: 900001, start: "13:00", end: "14:00" }));
  const slots = await api.get<Schemas["WizardSlot"][]>(`${url}/slots?courtId=1&date=${FREE}`);
  expect(slots.filter((s) => !s.free).map((s) => s.time)).toEqual(["10:00", "13:00"]); // el cancelado está libre
  await api.rejected("POST", `${url}/prepare`, { ...valid, startTime: "" }, "Elija un turno libre y un cliente");
  expect(await prepare(api)).toMatchObject({ id: 900101, startTime: "18:00", endTime: "19:00", balance: 700 });
});

test("CONV-0007 TC-03: solo controla el inicio, así que puede quedar superpuesta", async ({ api }) => {
  await given(booking({ id: 900001, start: "19:00", end: "20:00" }));
  const { id } = await prepare(api, { durationMinutes: 120 });
  expect(await confirm(api, id, { durationMinutes: 120 })).toMatchObject({ startTime: "18:00", endTime: "20:00", status: "S" });
});

test("CONV-0007 TC-04: la seña sugerida se redondea sin decimales", async ({ api }) => {
  await given(setCourt(1, { price: 1005 }), "UPDATE PAR001 SET ParPorSen = 30;");
  expect(await api.get(`${url}/price?courtId=1`)).toEqual({ price: 1005, deposit: 302 });
});

test("CONV-0007 TC-05: un turno ocupado en el medio se graba igual", async ({ api }) => {
  const { id } = await prepare(api);
  await given(booking({ id: 900050, start: "18:00", end: "19:00" }));
  expect((await confirm(api, id)).id).toBe(id);
});

test("CONV-0007 TC-06: hasta confirmar no queda nada grabado", async ({ api }) => {
  const { id } = await prepare(api);
  expect((await api.send("GET", `/reservations/${id}`)).status).toBe(404);
  expect(await debt()).toBe(0);
  expect(await confirm(api, id)).toMatchObject({ id, status: "S", balance: 700, notes: "Asistente", payments: [{ amount: 300, notes: "Seña" }] });
  expect(await debt()).toBe(700);
});
