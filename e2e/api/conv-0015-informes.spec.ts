import { booking, customer, expect, given, payment, plus, setCourt, test, type Api, type Schemas } from "../support/test";

const wednesday = "2029-01-10";
const period = { from: wednesday, to: wednesday };
const query = `from=${wednesday}&to=${wednesday}`;
/** «texto=número1/número2/número3» de cada fila guardada. */
const current = async (api: Api) => (await api.all<Schemas["ReportLineRow"]>("/reports/current", 2)).map((r) => `${r.text1}=${r.number1}/${r.number2}/${r.number3}`);

test.beforeEach(() => given(customer()));

test("CONV-0015 TC-01 TC-05 TC-08: la ocupación usa 16 horas por día, incluye inactivas y se guarda igual que en pantalla", async ({ api }) => {
  await given(setCourt(2, { status: "I" }), booking({ id: 900001, date: wednesday, start: "08:00", end: "10:00" }), booking({ id: 900002, date: wednesday, start: "12:00", end: "14:00", status: "U" }), booking({ id: 900003, date: wednesday, start: "15:00", end: "16:00", status: "C" }));
  const screen = await api.get<Schemas["OccupancyReport"]>(`/reports/occupancy?${query}`);
  expect(screen.courts).toHaveLength(8);
  expect(screen.courts[0]).toMatchObject({ reservations: 2, hours: 4, available: 16, percent: 25 });
  await api.ok("POST", "/reports/occupancy", period);
  expect(await current(api)).toEqual(screen.courts.map((c) => `${c.courtName}=${c.hours}/${c.available}/${c.percent}`));
});

test("CONV-0015 TC-03 TC-04: un informe parametrizado ejecuta solo los programas previstos", async ({ api }) => {
  const add = (id: number, program: string) => api.ok("POST", "/report-definitions", { id, title: `Informe ${id}`, program });
  const run = async (id: number) => (await api.ok<Schemas["DefinitionRun"]>("POST", `/report-definitions/${id}/run`, period)).action;
  expect(await add(901, "RRES095")).toMatchObject({ id: 901, title: "Informe 901", program: "RRES095" });
  await add(902, "XYZ");
  await add(903, "");
  await add(904, "WINF011");
  expect(await run(901)).toBe("reservationList");
  expect(await run(902)).toBe("none");
  await api.rejected("POST", "/report-definitions/903/run", period, "El informe no esta configurado");
  expect(await run(904)).toBe("askPeriod");
});

test("CONV-0015 TC-06 TC-07: la demanda por día y por hora", async ({ api }) => {
  await given(booking({ id: 900001, date: wednesday }), booking({ id: 900002, date: wednesday, court: 2, start: "10:30", end: "11:30" }));
  const rows = async (q: string) => (await api.get<Schemas["DemandRow"][]>(`/reports/demand?${q}`)).filter((r) => r.count > 0);
  expect(await rows(`${query}&by=H`)).toEqual([{ text: "10:00", count: 1, percent: 50 }]); // la de 10:30 solo suma al total
  await given(booking({ id: 900003, date: "2029-01-08" }), booking({ id: 900004, date: "2029-01-11" }));
  expect((await rows("from=2029-01-07&to=2029-01-13&by=D"))[0]).toEqual({ text: "Lunes", count: 1, percent: 25 });
});

test("CONV-0015 TC-09 TC-10: la recaudación agrupa por día, semana, mes y medio de pago", async ({ api }) => {
  const pay = (line: number, amount: number, method: number, days = 0, voided = false) => payment({ booking: 900001, line, amount, method, date: plus(wednesday, days), voided });
  await given(booking({ id: 900001, date: wednesday }), pay(1, 500, 1), pay(2, 300, 2), pay(3, 999, 1, 0, true), pay(4, 100, 1, 4), pay(5, 50, 4, 25));
  const revenue = async (groupBy: string, days = 0) => {
    await api.ok("POST", "/reports/revenue", { from: wednesday, to: plus(wednesday, days), groupBy });
    return current(api);
  };
  expect(await revenue("P")).toEqual(["Efectivo=500/1/0", "Transferencia=300/1/0"]);
  expect(await revenue("D")).toEqual(["01/10/29=800/2/0"]); // mes/día, como el legado
  expect(await revenue("S", 30)).toEqual(["Semana del 01/07/29=800/2/0", "Semana del 01/14/29=100/1/0", "Semana del 02/04/29=50/1/0"]); // empieza el domingo
  expect(await revenue("M", 30)).toEqual(["1/2029=900/3/0", "2/2029=50/1/0"]);
  expect(await api.get("/reports/current/totals")).toEqual({ number1: 950, number2: 4 });
});

test("CONV-0015 TC-11: total reservado y pendiente sin las canceladas", async ({ api }) => {
  await given(booking({ id: 900001, date: wednesday, balance: 600 }), booking({ id: 900002, date: wednesday, court: 2, price: 500, status: "C" }));
  expect(await api.get(`/reports/reserved-totals?${query}`)).toEqual({ reserved: 1000, pending: 600 });
});
