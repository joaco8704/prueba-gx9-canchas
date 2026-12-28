import { day, expect, given, test, type Schemas } from "../support/test";

test("CONV-0016 TC-01: el log se puede agregar pero no modificar ni borrar", async ({ api }) => {
  const line = await api.ok<Schemas["LogRow"]>("POST", "/logs", { date: day(), time: "10:00:00", user: "PRUEBA", program: "PW", text: "línea" });
  await api.rejected("PUT", `/logs/${line.id}`, {}, "El log no se modifica");
  await api.rejected("DELETE", `/logs/${line.id}`, undefined, "El log no se modifica");
  expect((await api.get<{ items: object[] }>("/logs?limit=1")).items).toEqual([line]);
});

test("CONV-0016 TC-02: una opción necesita programa y nace activa", async ({ api }) => {
  await api.rejected("POST", "/menu-options", { id: 901, title: "Sin programa", program: " ", order: 1 }, "Falta el programa");
  expect(await api.ok("POST", "/menu-options", { id: 901, title: "Con programa", program: "WCLI020", order: 1 })).toMatchObject({ id: 901, active: true });
});

test("CONV-0016 TC-03: lista las activas por orden", async ({ api }) => {
  await given("DELETE FROM MNU001; INSERT INTO MNU001 (MnuCod, MnuTit, MnuPgm, MnuOrd, MnuEst) SELECT 1, 'a', 'WCLI020', 2, 'S' UNION SELECT 2, 'b', 'WRES010', 1, 'S' UNION SELECT 3, 'c', 'WCAN030', 1, 'N' UNION SELECT 4, 'd', 'XYZ', 3, 'S';");
  expect((await api.all<Schemas["MenuEntry"]>("/menu-options/active", 2)).map((m) => m.program)).toEqual(["WRES010", "WCLI020", "XYZ"]);
});

test("CONV-0016 TC-04: la tabla temporal muestra las filas de todos los usuarios", async ({ api }) => {
  await given("DELETE FROM TMP001; INSERT INTO TMP001 SELECT 'BBB', 1, '', '', 0, 0, 0 UNION SELECT 'AAA', 2, '', '', 0, 0, 0 UNION SELECT 'AAA', 1, '', '', 0, 0, 0;");
  expect((await api.all<Schemas["ReportRowDetail"]>("/report-rows", 2)).map((r) => `${r.user}${r.line}`)).toEqual(["AAA1", "AAA2", "BBB1"]);
});

test("CONV-0017 TC-01: un numerador necesita descripción", async ({ api }) => {
  await api.rejected("POST", "/numerators", { code: "ZZZ", description: "", lastNumber: 0 }, "Falta la descripcion");
  expect(await api.ok("POST", "/numerators", { code: "ZZZ", description: "Prueba", lastNumber: 5 })).toMatchObject({ code: "ZZZ", lastNumber: 5 });
});

test("CONV-0017 TC-02 TC-04: los parámetros son una sola fila y se graban", async ({ api }) => {
  const { parameters, version } = await api.get<Schemas["ParametersDetail"]>("/parameters");
  await api.rejected("PUT", "/parameters", { parameters: { ...parameters, id: 2 }, version }, "El codigo de parametros es siempre 1");
  const changed = { ...parameters, openingTime: "09:00", closingTime: "23:00", calendarCourts: 4 };
  await api.ok("PUT", "/parameters", { parameters: changed, version });
  expect((await api.get<Schemas["ParametersDetail"]>("/parameters")).parameters).toEqual(changed);
  const calendar = await api.get<Schemas["DayCalendar"]>(`/calendar/day?date=${day()}`); // el calendario no los usa
  expect([calendar.rows[0].time, calendar.rows.length, calendar.courts.length]).toEqual(["08:00", 16, 7]);
});

test("CONV-0017 TC-03: sin fila propone 08:00, 24:00 y 6 canchas", async ({ api }) => {
  await given("DELETE FROM PAR001;");
  expect((await api.get<Schemas["ParametersDetail"]>("/parameters")).parameters).toMatchObject({ openingTime: "08:00", closingTime: "24:00", calendarCourts: 6 });
});
