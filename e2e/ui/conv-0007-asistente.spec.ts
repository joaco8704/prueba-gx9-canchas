import { booking, CLIENT_NAME, customer, day, debt, expect, FREE, given, setCourt, setNumber, test, type App } from "../support/test";

const step = (n: number) => `Asistente de reserva - Paso ${n} de 4`;
const next = (app: App) => app.click("Siguiente >");
const slot = (app: App, time: string) => app.page.getByRole("radio", { name: new RegExp(`^${time} `) }).check();

async function toStep4(app: App) {
  // La API recuerda 10 minutos cada número confirmado y no lo graba dos veces: cada corrida usa números nuevos.
  await given(setNumber("RES", 1_000_000 + (Math.floor(Date.now() / 1000) % 8_000_000)));
  await app.open("/asistente", step(1));
  await app.click("Buscar cancha");
  await app.pickCourt("Cancha 1");
  await app.fill({ Fecha: FREE });
  await next(app);
  await expect(app.title(step(2))).toBeVisible();
  await app.click("Buscar cliente");
  await app.pickCustomer(CLIENT_NAME);
  await slot(app, "18:00");
  await next(app);
  await expect(app.title(step(3))).toBeVisible();
  await app.fill({ Precio: "1000", Seña: "300" });
  await next(app);
  await expect(app.title(step(4))).toBeVisible();
  return Number(await app.value("Reserva").innerText());
}

test("CONV-0007 TC-01 TC-02: cada paso exige sus datos", async ({ app }) => {
  await given(customer(), booking({ id: 900001, date: day(700), start: "19:00", end: "20:00" }));
  await app.open("/asistente", step(1));
  await app.fill({ Fecha: day() });
  await next(app);
  await expect(app.text("Elija una cancha y una fecha valida")).toBeVisible();
  await app.click("Buscar cancha");
  await app.pickCourt("Cancha 1");
  await app.fill({ Fecha: day(-1) });
  await next(app);
  await expect(app.text("Elija una cancha y una fecha valida")).toBeVisible();
  await app.fill({ Fecha: day(700) });
  await next(app);
  await expect(app.title(step(2))).toBeVisible();
  await app.click("Buscar cliente");
  await app.pickCustomer(CLIENT_NAME);
  await slot(app, "19:00"); // ocupado
  await next(app);
  await expect(app.text("Elija un turno libre y un cliente")).toBeVisible();
});

test("CONV-0007 TC-04: la seña sugerida se redondea", async ({ app }) => {
  await given(customer(), setCourt(1, { price: 1005 }), "UPDATE PAR001 SET ParPorSen = 30;");
  await app.open("/asistente", step(1));
  await app.click("Buscar cancha");
  await app.pickCourt("Cancha 1");
  await app.fill({ Fecha: FREE });
  await next(app);
  await app.click("Buscar cliente");
  await app.pickCustomer(CLIENT_NAME);
  await slot(app, "18:00");
  await next(app);
  await expect(app.field("Precio")).toHaveValue("1005");
  await expect(app.field("Seña")).toHaveValue("302");
});

test("CONV-0007 CA-1: completar los cuatro pasos y ver la reserva", async ({ app, api }) => {
  await given(customer());
  const id = await toStep4(app);
  await expect(app.value("Detalle")).toContainText("18:00 a 19:00");
  await app.click("Confirmar");
  await expect(app.text(`Reserva ${id} confirmada`)).toBeVisible();
  expect(await api.reservation(id)).toMatchObject({ status: "S", balance: 700, startTime: "18:00", endTime: "19:00", notes: "Asistente" });
  await app.link("Abrir la reserva").click();
  await expect(app.title(`Reserva ${id}`)).toBeVisible();
});

test("CONV-0007 TC-06 CA-2: volver o cerrar en el paso 4 no deja nada grabado", async ({ app, api }) => {
  await given(customer());
  const exists = async (id: number) => (await api.send("GET", `/reservations/${id}`)).status !== 404;
  const first = await toStep4(app);
  await app.click("< Volver");
  await expect(app.title(step(3))).toBeVisible();
  await next(app);
  await expect(app.value("Reserva")).toHaveText(String(first + 1)); // el número anterior se pierde
  await app.page.goto("about:blank"); // cerrar la ventana
  expect([await exists(first), await exists(first + 1), await debt()]).toEqual([false, false, 0]);
});
