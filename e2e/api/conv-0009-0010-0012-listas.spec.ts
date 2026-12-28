import { booking, CLIENT, customer, day, expect, FREE, given, legacyDate, number, plus, test, type Schemas } from "../support/test";

type Row = Schemas["ReservationRow"];

test("CONV-0009 TC-01: los filtros son opcionales y se combinan", async ({ api }) => {
  await given(customer(), booking({ id: 900001, court: 2, date: plus(FREE, 1) }), booking({ id: 900002, court: 2 }), booking({ id: 900003, court: 2, status: "C" }), booking({ id: 900004 }));
  const ids = async (query: string) => (await api.all<Row>(`/reservations?customerId=${CLIENT}${query}`, 2)).map((r) => r.id);
  expect(await ids("&courtId=2&status=R")).toEqual([900002, 900001]);
  expect(await ids("")).toEqual([900002, 900003, 900004, 900001]);
  expect(await api.all("/reservations")).toHaveLength(await number("SELECT COUNT(*) FROM RES001"));
});

test("CONV-0009 TC-04: exportar guarda todas las reservas del período, también las canceladas", async ({ api }) => {
  await given(customer(), "UPDATE CAN001 SET CanNom = 'Cancha 1' WHERE CanCod = 1;", booking({ id: 900001 }), booking({ id: 900002, court: 2, price: 500, status: "C" }), booking({ id: 900003, date: plus(FREE, 1) }));
  expect(await api.ok("POST", "/reports/reservations", { from: FREE, to: FREE })).toEqual({ rows: 2 });
  const rows = await api.all<Schemas["ReportLineRow"]>("/reports/current");
  expect(rows).toMatchObject([{ line: 1, number1: 1000, number2: 0, number3: 1000 }, { line: 2, number1: 500, number3: 0 }]);
  expect(rows[0].text1).toBe(`${legacyDate(FREE)} 10:00 Cancha 1`);
});

test("CONV-0009 TC-05: el listado incluye las canceladas en filas y totales", async ({ api }) => {
  await given(customer(), booking({ id: 900001 }), booking({ id: 900002, court: 2, price: 500, status: "C" }));
  const r = await api.get<Schemas["ReservationReport"]>(`/reservations/report?from=${FREE}&to=${FREE}`);
  expect([r.rows.length, r.price, r.balance]).toEqual([2, 1500, 1000]);
});

test("CONV-0010 TC-01: marcar cumplidas cambia el estado aunque tengan saldo", async ({ api }) => {
  await given(customer(), booking({ id: 900001, start: "12:00", end: "13:00", balance: 500 }), booking({ id: 900002, court: 2, start: "09:00", paid: 1000, status: "P" }), booking({ id: 900003, court: 3, status: "C" }));
  expect((await api.all<Row>(`/reservations/day?date=${FREE}`, 1)).map((r) => r.id)).toEqual([900002, 900001]);
  expect(await api.ok("POST", "/reservations/complete", { ids: [900001, 900002] })).toEqual({ completed: 2 });
  expect(await api.reservation(900001)).toMatchObject({ status: "U", balance: 500 });
  expect((await api.reservation(900002)).status).toBe("U");
});

test("CONV-0012 TC-01: pendientes lista solo las activas con saldo, y el total coincide", async ({ api }) => {
  const summary = () => api.get<Schemas["PendingSummary"]>("/reservations/pending-payment/summary");
  const before = await summary();
  await given(customer(), booking({ id: 900001, balance: 600 }), booking({ id: 900002, court: 2, paid: 1000, status: "P" }), booking({ id: 900003, court: 3, balance: 300, status: "C" }));
  const after = await summary();
  expect([after.reservations - before.reservations, after.balance - before.balance]).toEqual([1, 600]);
  const rows = await api.all<Row>("/reservations/pending-payment");
  expect(rows.filter((r) => r.id > 900000).map((r) => r.id)).toEqual([900001]);
  expect([rows.length, rows.reduce((sum, r) => sum + r.balance, 0)]).toEqual([after.reservations, after.balance]);
});

test("CONV-0018 TC-02 TC-03 TC-04 TC-05: los indicadores del día", async ({ api }) => {
  const today = `'${day().replaceAll("-", "")}'`;
  await given(
    `UPDATE RES001 SET ResEst = 'C' WHERE ResFec = ${today};`, `UPDATE RES001PAGO SET PagAnu = 'S' WHERE PagFec = ${today};`,
    "UPDATE CLI001 SET CliDeu = CASE CliCod WHEN 1 THEN 200 ELSE 0 END;", "UPDATE CAN001 SET CanEst = CASE WHEN CanCod <= 3 THEN 'A' ELSE 'I' END;",
    customer({ debt: 300 }), booking({ id: 900001, date: day(), balance: 900 }), booking({ id: 900002, court: 2, date: day() }), booking({ id: 900003, court: 3, date: day(), status: "C" }),
    `INSERT INTO RES001PAGO SELECT 900001, n, ${today}, imp, 1, '', anu, 'PRUEBA', '17530101' FROM (SELECT 1 n, 500 imp, 'N' anu UNION SELECT 2, 200, 'S') x;`,
  );
  // 3 canchas × 16 turnos − 2 ocupados; el pendiente es la suma de deudas de clientes.
  expect(await api.get("/dashboard")).toEqual({ reservations: 2, free: 46, occupied: 2, collected: 500, pending: 500 });
});

test("CONV-0018 TC-06: el tablero lista desde hoy y sin canceladas", async ({ api }) => {
  await given(customer(), booking({ id: 900001, date: day(-1) }), booking({ id: 900002, date: day() }), booking({ id: 900003, date: day(1), status: "C" }));
  expect((await api.all<Row>("/reservations/upcoming")).map((r) => r.id).filter((id) => id > 900000)).toEqual([900002]);
});
