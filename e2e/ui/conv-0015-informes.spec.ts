import { booking, customer, day, expect, FREE, given, money, payment, setCourt, shown, test, type Schemas } from "../support/test";

test("CONV-0015 TC-02: Informes propone del primero del mes a hoy", async ({ app }) => {
  await app.page.clock.setFixedTime(new Date(2026, 11, 28, 12));
  await app.open("/informes", "Informes");
  await expect(app.field("Desde")).toHaveValue("2026-12-01");
  await expect(app.field("Hasta")).toHaveValue("2026-12-28");
});

test("CONV-0015 TC-03: el informe parametrizado abre el listado, no hace nada o avisa", async ({ app }) => {
  await given("INSERT INTO INF001 (InfCod, InfTit, InfPgm) SELECT 901, 'a', 'RRES095' UNION SELECT 902, 'b', 'XYZ' UNION SELECT 903, 'c', '';");
  await app.open("/informes", "Informes");
  await app.fill({ Desde: FREE, Hasta: FREE });
  const run = async (id: string) => {
    await app.fill({ Informe: id });
    const [response] = await Promise.all([app.page.waitForResponse(/report-definitions/), app.click("Informe parametrizado")]);
    return response;
  };
  await app.fill({ Informe: "901" });
  const list = await app.newTab(() => app.click("Informe parametrizado"), "Listado de reservas");
  expect(list.page.url()).toContain(`desde=${FREE}&hasta=${FREE}`);
  await list.page.close();
  expect((await run("902")).ok()).toBe(true);
  await expect(app.button("Informe parametrizado")).toBeEnabled();
  await app.noDialog();
  expect(app.page.context().pages()).toHaveLength(1);
  await run("903");
  await expect(app.text("El informe no esta configurado")).toBeVisible();
});

test("CONV-0015 TC-01: exportar ocupación guarda los datos sin archivo ni aviso", async ({ app, api }) => {
  await given(customer(), setCourt(1, { status: "A" }), booking({ id: 900001, start: "08:00", end: "12:00" }));
  let downloads = 0;
  app.page.on("download", () => downloads++);
  await app.open("/informes", "Informes");
  await app.fill({ Desde: FREE, Hasta: FREE });
  await Promise.all([app.page.waitForResponse(/reports\/occupancy/), app.click("Exportar ocupación")]);
  await expect(app.button("Exportar ocupación")).toBeEnabled();
  await expect(app.root.locator("main").getByRole("status")).toHaveCount(0);
  const rows = await api.all<Schemas["ReportLineRow"]>("/reports/current");
  expect(rows[0]).toMatchObject({ number1: 4, number2: 16, number3: 25 });
  expect([downloads, app.page.context().pages().length]).toEqual([0, 1]);
});

test("CONV-0015 TC-12 TC-09: Recaudación muestra el informe anterior hasta calcular", async ({ app }) => {
  await given(customer(), booking({ id: 900001, start: "08:00", end: "12:00" }), payment({ booking: 900001, amount: 500, date: FREE }), payment({ booking: 900001, line: 2, amount: 300, method: 2, date: FREE }));
  await app.open("/informes", "Informes");
  await app.fill({ Desde: FREE, Hasta: FREE });
  await Promise.all([app.page.waitForResponse(/reports\/occupancy/), app.click("Exportar ocupación")]);
  await app.open("/recaudacion", "Recaudación");
  await expect(app.row("Cancha 1")).toContainText(money(4));
  await app.fill({ Desde: FREE, Hasta: FREE, "Agrupar por": "P" });
  await app.click("Calcular");
  await expect(app.rows()).toHaveText([`Efectivo${money(500)}${money(1)}`, `Transferencia${money(300)}${money(1)}`]);
  await expect(app.value("Total cobrado")).toHaveText(money(800));
  await app.fill({ "Agrupar por": "D" });
  await app.click("Calcular");
  await expect(app.rows()).toHaveCount(1);
  await expect(app.rows()).toContainText(`${money(800)}${money(2)}`);
});

test("CONV-0015 TC-13: Recaudación por medio de pago pide su propio período", async ({ app }) => {
  await given(customer(), booking({ id: 900001 }), payment({ booking: 900001, amount: 500, date: FREE }));
  await app.open("/informes", "Informes");
  await app.fill({ Desde: "2026-12-01", Hasta: "2026-12-31" });
  const report = await app.newTab(() => app.click("Recaudación"), "Recaudación por medio de pago");
  await expect(report.field("Desde")).toHaveValue(`${day().slice(0, 8)}01`);
  await expect(report.rows()).toHaveCount(0);
  await report.fill({ Desde: FREE, Hasta: FREE });
  await report.click("Aceptar");
  await expect(report.text(`Desde ${shown(FREE)} · Hasta ${shown(FREE)}`)).toBeVisible();
  await expect(report.text(`Total cobrado: ${money(500)}`)).toBeVisible();
});

test("CONV-0015 TC-05 TC-06: ocupación y demanda en pantalla", async ({ app }) => {
  const monday = "2029-01-08";
  await given(customer(), booking({ id: 900001, date: monday, start: "08:00", end: "12:00" }));
  await app.open("/ocupacion", "Ocupación por cancha");
  await app.fill({ Desde: monday, Hasta: monday });
  await app.click("Refrescar");
  await expect(app.row("Cancha 1")).toHaveText(`Cancha 11${money(4)}${money(16)}${money(25)}`);
  await app.open("/demanda", "Horarios y días de mayor demanda");
  await app.fill({ Desde: monday, Hasta: monday, "Ver por": "D" });
  await app.click("Refrescar");
  await expect(app.row("Lunes")).toHaveText(`Lunes1${money(100)}`);
});
