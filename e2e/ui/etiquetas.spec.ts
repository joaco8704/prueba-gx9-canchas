import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { block, booking, CLIENT_NAME, customer, expect, FREE, given, payment, test, type App } from "../support/test";

/** Criterio «Las etiquetas respetan Description (source)»: compara la tabla Controls de cada especificación con la pantalla. */
const folder = join(import.meta.dirname, "../../docs/specs");
const controls = (file: string) =>
  [...readFileSync(join(folder, file), "utf8").matchAll(/^\| (.+?) \| (.+?) \| .*? \| \w+ \((\w+)\) \|/gm)].map(([, name, label, object]) => ({ name, label, object }));

const click = (name: string) => async (app: App) => {
  await app.click(name);
};
/** Pantalla web de cada objeto GeneXus: dirección, título y lo que hay que abrir en ella. */
const calendar = `/calendario?fecha=${FREE}`;
const details = async (app: App) => {
  await app.cell("Cancha 1", "10:00").click();
  await app.click("Ver turno");
};
const wizard = async (app: App, step: number) => {
  await app.click("Buscar cancha");
  await app.pickCourt("Cancha 2");
  await app.fill({ Fecha: FREE });
  await app.click("Siguiente >");
  if (step === 2) return;
  await app.click("Buscar cliente");
  await app.pickCustomer(CLIENT_NAME);
  await app.page.getByRole("radio", { name: /^18:00 / }).check();
  await app.click("Siguiente >");
  if (step === 3) return;
  await expect(app.field("Seña")).toBeVisible();
  await app.click("Siguiente >");
};
const screens: Record<string, [path: string, title: string | RegExp, open?: (app: App) => Promise<unknown>]> = {
  WCAN030: ["/canchas", "Canchas"],
  TCAN001: ["/canchas", "Canchas", click("Modificar Cancha 1")],
  WCAN010: ["/reserva-rapida", "Reserva rápida", click("Buscar cancha")],
  WCAN020: ["/canchas", "Canchas", async (app) => { await app.click("Modificar Cancha 1"); await app.fill({ "Precio por hora": "7777" }); await app.click("Confirmar"); }],
  WCAN051: ["/canchas", "Canchas", click("Aumento de precios")],
  WCLI020: ["/clientes", "Clientes"],
  TCLI001: ["/clientes", "Clientes", async (app) => { await app.fill({ Nombre: CLIENT_NAME }); await app.click(`Modificar ${CLIENT_NAME}`); }],
  WCLI010: ["/reservas", "Nueva reserva", click("Elegir cliente")],
  WCLI030: ["/clientes", "Clientes", async (app) => { await app.fill({ Nombre: CLIENT_NAME }); await app.click(`Historial de ${CLIENT_NAME}`); }],
  TRES001: ["/reservas?numero=900001", "Reserva 900001"],
  WRES090: ["/reservas?numero=900001", "Reserva 900001", async (app) => { await app.fill({ Estado: "C" }); await app.click("Confirmar"); }],
  WBLO010: ["/bloqueos", "Bloqueos de canchas"],
  TBLO001: ["/bloqueos", "Bloqueos de canchas", click("Modificar bloqueo 900001")],
  WBLO020: ["/bloqueos", "Bloqueos de canchas", async (app) => {
    await app.click("Nuevo");
    await app.click("Elegir cancha");
    await app.pickCourt("Cancha 1");
    await app.dialog("Nuevo bloqueo").fill({ Fecha: FREE, "Hora desde": "08:00", "Hora hasta": "12:00" });
    await app.click("Confirmar");
  }],
  WBLO061: ["/bloqueos", "Bloqueos de canchas", click("Reubicar reservas del bloqueo 900001")],
  WCAL010: [calendar, "Calendario de turnos"],
  WCAL020: [`/calendario/semana?fecha=${FREE}`, "Calendario semanal"],
  WRES010: ["/reserva-rapida", "Reserva rápida"],
  WRES101: ["/asistente", /Paso 1/],
  WRES102: ["/asistente", /Paso 1/, (app) => wizard(app, 2)],
  WRES103: ["/asistente", /Paso 1/, (app) => wizard(app, 3)],
  WRES104: ["/asistente", /Paso 1/, (app) => wizard(app, 4)],
  WRES020: [calendar, "Calendario de turnos", details],
  WRES030: [`/reservas/consulta?desde=${FREE}&hasta=${FREE}`, "Reservas"],
  WRES031: [`/reservas-del-dia?fecha=${FREE}`, "Reservas del día"],
  WPAG010: ["/reservas?numero=900001", "Reserva 900001", click("Cobrar")],
  WPAG020: ["/pendientes", "Reservas pendientes de cobro"],
  WCIE051: ["/cierre-caja", "Cierre de caja"],
  WRES061: ["/cierre-diario", "Cierre diario"],
  WINF010: ["/informes", "Informes"],
  WINF011: ["/informes/recaudacion", "Recaudación por medio de pago"],
  TINF001: ["/informes/parametrizados", "Informes parametrizados", click("Nuevo")],
  WREC010: ["/recaudacion", "Recaudación"],
  WOCU010: ["/ocupacion", "Ocupación por cancha"],
  WOCU011: ["/demanda", "Horarios y días de mayor demanda"],
  WMNU010: ["/menu", "Menú parametrizable"],
  TMNU001: ["/menu/opciones", "Opciones del menú parametrizable", click("Nueva")],
  TLOG001: ["/menu/log", "Log de operaciones"],
  TTMP001: ["/menu/temporal", "Tabla temporal de informes", click("Nueva")],
  TPAR001: ["/parametros", "Parámetros generales"],
  TNUM001: ["/numeradores", "Numeradores", click("Nuevo")],
  WMEN000: ["/", "Gestión de turnos de canchas"],
};

/** Diferencias con el legado, declaradas en la sección 5 de cada especificación o en web-platform.md: «objeto etiqueta» → motivo. */
const each = (objects: string, labels: string[], reason: string) => Object.fromEntries(objects.split(" ").flatMap((o) => labels.map((l) => [`${o} ${l}`, reason])));
const accepted: Record<string, string> = {
  ...each("WCAN030 WCLI020 WBLO010 WCAL010 WRES010 WRES030 WRES031 WPAG020 WINF010 WREC010 WOCU010 WOCU011 WMNU010", ["Cerrar"], "Era una ventana y ahora es una página: se sale por el menú"),
  ...each("WMEN000", ["Salir"], "Alcanza con cerrar la pestaña"),
  ...each("WMEN000", ["Respaldo"], "No se convierte (BR-0058)"),
  ...each("WCAN030", ["Nueva / Modificar"], "Un botón para cada acción"),
  ...each("WCAL010 WCAL020", ["C1", "C2", "C3", "C4", "C5", "C6", "C7"], "Las columnas llevan el nombre de la cancha o el día"),
  ...each("WCAL010", ["Elegir fecha"], "Aparece al abrirlo desde una reserva: lo prueba CONV-0005 TC-06"),
  ...each("WRES010", ["Disponible?"], "Se escribe «¿Disponible?»"),
  ...each("WRES102", ["Hora", "Detalle"], "Los turnos se eligen de una lista, sin títulos de columna"),
  ...each("TRES001", ["Reserva"], "El número está en el título"),
  ...each("TRES001", ["Nombre", "Nombre y apellido", "Teléfono"], "Se muestran dentro de Cancha y de Cliente"),
  ...each("TRES001", ["Precio por hora"], "Se copia en Precio acordado al elegir la cancha"),
  ...each("TRES001", ["Motivo de cancelación"], "Se pide al cancelar y después está en el aviso de la ficha"),
  ...each("TRES001", ["Anulado", "Fecha de anulación"], "Los pagos anulados dicen «Anulado» y la fecha"),
};

for (const file of readdirSync(folder).filter((f) => /^CONV-\d+\.md$/.test(f))) {
  test(`${file.slice(0, 9)}: las etiquetas de sus pantallas son las del legado`, async ({ app }) => {
    test.setTimeout(120_000);
    await given(customer(), booking({ id: 900001, date: FREE }), booking({ id: 900002, date: "2001-01-01" }), payment({ booking: 900001, amount: 100 }), block({ id: 900001, start: "10:00", end: "11:00" }));
    const rows = controls(file);
    expect(rows.length).toBeGreaterThan(0);
    const missing: string[] = [];
    for (const object of new Set(rows.map((r) => r.object))) {
      const [path, title, open] = screens[object];
      const wanted = rows.filter((r) => r.object === object).map((r) => r.label);
      await app.open(path, title);
      await open?.(app);
      const absent = async () => {
        // Rótulos de campos, columnas, datos, botones y enlaces visibles.
        const texts = await app.page.locator("label, legend, th, dt, button, a, li p").filter({ visible: true }).allInnerTexts();
        const shownLabels = new Set(texts.map((t) => t.trim()));
        return wanted.filter((label) => !shownLabels.has(label) && !accepted[`${object} ${label}`]);
      };
      await expect.poll(absent, { timeout: 5_000 }).toEqual([]).catch(async () => missing.push(...(await absent()).map((label) => `${object} ${label}`)));
    }
    expect(missing).toEqual([]);
  });
}
