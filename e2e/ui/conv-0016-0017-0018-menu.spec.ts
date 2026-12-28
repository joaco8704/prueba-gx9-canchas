import { booking, CLIENT_NAME, customer, expect, FREE, given, setCourt, test, type App } from "../support/test";

const options = (...rows: [string, string, number, string][]) =>
  `DELETE FROM MNU001; INSERT INTO MNU001 (MnuCod, MnuTit, MnuPgm, MnuOrd, MnuEst) ${rows.map(([title, program, order, active], i) => `SELECT ${i + 1}, '${title}', '${program}', ${order}, '${active}'`).join(" UNION ALL ")};`;
const run = async (app: App, title: string) => {
  await app.open("/menu", "Menú parametrizable");
  await app.click(`Ejecutar ${title}`);
};

test("CONV-0016 TC-03 CA-2: lista las activas por orden y un programa desconocido no hace nada", async ({ app }) => {
  await given(options(["Clientes", "WCLI020", 2, "S"], ["Rápida", "WRES010", 1, "S"], ["Oculta", "WCAN030", 1, "N"], ["Rara", "XYZ", 3, "S"]));
  await run(app, "Rara");
  await expect(app.title("Menú parametrizable")).toBeVisible();
  await expect(app.root.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(0);
  await expect(app.rows()).toHaveText([/^1Rápida/, /^2Clientes/, /^3Rara/]);
});

// Los 28 programas de umnu010.cs. PCOM055 es el respaldo, que no se convirtió (BR-0058); PCLI053 recalcula sin cambiar de pantalla.
const programs: Record<string, string> = {
  PRES060: "Cierre diario", PCIE050: "Cierre de caja", PCAN050: "Canchas", PCLI050: "Clientes", PCLI053: "Menú parametrizable", PCOM055: "Menú parametrizable",
  RREC090: "Recaudación por medio de pago", ROCU090: "Ocupación por cancha", WMEN000: "Gestión de turnos de canchas", WCLI020: "Clientes", WRES010: "Reserva rápida",
  WRES031: "Reservas del día", WRES101: "Asistente de reserva - Paso 1 de 4", WPAG020: "Reservas pendientes de cobro", WBLO010: "Bloqueos de canchas", WCAN030: "Canchas",
  WINF010: "Informes", WOCU010: "Ocupación por cancha", WOCU011: "Horarios y días de mayor demanda", WREC010: "Recaudación", TNUM001: "Numeradores", TPAR001: "Parámetros generales",
  TMNU001: "Opciones del menú parametrizable", TINF001: "Informes parametrizados", TLOG001: "Log de operaciones", TTMP001: "Tabla temporal de informes", TBLO001: "Bloqueos de canchas", TCAN001: "Canchas",
};
test("CONV-0016 CA-1: cada uno de los 28 programas abre su equivalente web", async ({ app }) => {
  test.setTimeout(180_000);
  const names = Object.keys(programs);
  expect(names).toHaveLength(28);
  await given(options(...names.map((p, i) => [p, p, i + 1, "S"] as [string, string, number, string])));
  const dialogs: Record<string, string> = { PCAN050: "Aumento de precios", PCLI050: "Importar clientes", TBLO001: "Nuevo bloqueo" };
  for (const name of names)
    await test.step(name, async () => {
      await run(app, name);
      await expect(app.title(programs[name])).toBeVisible();
      if (dialogs[name]) await expect(app.dialog(dialogs[name]).root).toBeVisible();
      if (name === "PCLI053") await expect(app.text(/Se recalculó la deuda de \d+ clientes/)).toBeVisible();
    });
});

test("Lo que se hace en una ventana abierta desde el menú deja su mensaje en la pantalla", async ({ app }) => {
  await given(customer(), booking({ id: 900001 }));
  await app.open("/canchas?abrir=aumento", "Canchas");
  await app.fill({ Porcentaje: "10" });
  await app.click("Aceptar");
  await app.answer(/Se aumentan todas las canchas/, "Sí");
  await expect(app.page).toHaveURL(/canchas$/);
  await expect(app.text(/Se aumentaron \d+ canchas/)).toBeVisible();

  await app.open("/bloqueos?abrir=nuevo", "Bloqueos de canchas");
  await app.click("Elegir cancha");
  await app.pickCourt("Cancha 1");
  await app.dialog("Nuevo bloqueo").fill({ Fecha: FREE, "Hora desde": "10:00", "Hora hasta": "12:00" });
  await app.click("Confirmar");
  await expect(app.page).toHaveURL(/bloqueos$/);
  await expect(app.dialog("Atención: estas reservas quedan dentro del bloqueo").row("900001")).toBeVisible();
});

test("CONV-0016 TC-01: el log no ofrece modificar ni eliminar", async ({ app }) => {
  await app.open("/menu/log", "Log de operaciones");
  await expect(app.rows().first()).toBeVisible();
  await expect(app.button(/^(Modificar|Eliminar)/)).toHaveCount(0);
});

test("CONV-0016 TC-02: una opción sin programa se rechaza, y nace activa", async ({ app }) => {
  await app.open("/menu/opciones", "Opciones del menú parametrizable");
  await app.click("Nueva");
  const form = app.dialog("Nueva opción");
  await expect(form.field("Activa")).toHaveValue("S");
  await form.fill({ Opción: "901", Título: "Opción PW", Orden: "1" });
  await form.click("Confirmar");
  await expect(form.text("Falta el programa")).toBeVisible();
  await form.fill({ Programa: "WCLI020" });
  await form.click("Confirmar");
  await app.noDialog();
  await expect(app.row("Opción PW")).toContainText("Sí");
});

test("CONV-0016 TC-04: la tabla temporal se abre desde el menú y muestra filas de todos los usuarios", async ({ app }) => {
  await given(options(["Temporal", "TTMP001", 1, "S"]), "DELETE FROM TMP001; INSERT INTO TMP001 SELECT 'BBB', 1, 'uno', '', 0, 0, 0 UNION SELECT 'AAA', 1, 'dos', '', 0, 0, 0;");
  await run(app, "Temporal");
  await expect(app.title("Tabla temporal de informes")).toBeVisible();
  await expect(app.rows()).toHaveText([/^AAA1dos/, /^BBB1uno/]);
});

test("CONV-0017 TC-03: sin parámetros, la pantalla propone 08:00, 24:00 y 6 canchas", async ({ app }) => {
  await given("DELETE FROM PAR001;");
  await app.open("/parametros", "Parámetros generales");
  await expect(app.field("Hora de apertura")).toHaveValue("08:00");
  await expect(app.field("Hora de cierre")).toHaveValue("24:00");
  await expect(app.field("Canchas en el calendario")).toHaveValue("6");
});

test("CONV-0017 CA-1: el porcentaje de seña que se cambia es el que usa el asistente", async ({ app }) => {
  await given(customer(), setCourt(1, { price: 1000, status: "A" }));
  await app.open("/parametros", "Parámetros generales");
  await app.fill({ "Porcentaje de seña": "45" });
  await app.click("Confirmar");
  await expect(app.text("Se guardaron los cambios")).toBeVisible();
  await app.open("/asistente", /Paso 1/);
  await app.click("Buscar cancha");
  await app.pickCourt("Cancha 1");
  await app.fill({ Fecha: FREE });
  await app.click("Siguiente >");
  await app.click("Buscar cliente");
  await app.pickCustomer(CLIENT_NAME);
  await app.page.getByRole("radio", { name: /^18:00 / }).check();
  await app.click("Siguiente >");
  await expect(app.field("Seña")).toHaveValue("450");
});

test("CONV-0018 TC-01 TC-08: la aplicación abre en el tablero, sin login, con todas las opciones y sin respaldo", async ({ app }) => {
  await app.open("/", "Gestión de turnos de canchas");
  const access = app.root.getByRole("navigation", { name: "Accesos" });
  await expect(access.getByRole("link")).toHaveText(menu.map(([label]) => label));
  await expect(app.root).not.toContainText(/respaldo/i);
  await expect(app.root.locator("input[type=password]")).toHaveCount(0);
  await app.open("/menu", "Menú parametrizable");
  await expect(app.root.locator("main").getByRole("button", { name: /^Respaldo/ })).toHaveCount(0);
});

const menu = [
  ["Calendario diario", "Calendario de turnos"], ["Calendario semanal", "Calendario semanal"], ["Nueva reserva", "Nueva reserva"], ["Reserva rápida", "Reserva rápida"],
  ["Asistente de reserva", "Asistente de reserva - Paso 1 de 4"], ["Reservas", "Reservas"], ["Reservas del día", "Reservas del día"], ["Canchas", "Canchas"], ["Clientes", "Clientes"], ["Bloqueos", "Bloqueos de canchas"],
  ["Pendientes de cobro", "Reservas pendientes de cobro"], ["Cierre de caja", "Cierre de caja"], ["Informes", "Informes"], ["Ocupación", "Ocupación por cancha"], ["Demanda", "Horarios y días de mayor demanda"], ["Recaudación", "Recaudación"],
  ["Cierre diario", "Cierre diario"], ["Aumento de precios", "Canchas"], ["Importar clientes", "Clientes"], ["Menú parametrizable", "Menú parametrizable"], ["Parámetros", "Parámetros generales"], ["Numeradores", "Numeradores"],
  ["Opciones de menú", "Opciones del menú parametrizable"], ["Informes parametrizados", "Informes parametrizados"],
];
test("CONV-0018 CA-2: todas las opciones del menú abren su pantalla", async ({ app }) => {
  test.setTimeout(180_000);
  for (const [label, title] of menu)
    await test.step(label, async () => {
      await app.open("/", "Gestión de turnos de canchas");
      await app.root.getByRole("navigation", { name: "Accesos" }).getByRole("link", { name: label, exact: true }).click();
      await expect(app.title(title)).toBeVisible();
    });
});
