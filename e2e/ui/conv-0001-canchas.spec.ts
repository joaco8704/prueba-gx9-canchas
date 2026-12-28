import { booking, customer, day, expect, given, money, setCourt, shown, test, type Schemas } from "../support/test";

test("CONV-0001 TC-02: el alta propone activa, 60 minutos y hoy, y no deja tocar fecha ni usuario de alta", async ({ app }) => {
  await app.open("/canchas", "Canchas");
  await app.click("Nueva");
  const form = app.dialog("Nueva cancha");
  await expect(form.field("Estado")).toHaveValue("A");
  await expect(form.field("Duración del turno (min)")).toHaveValue("60");
  await expect(form.field("Fecha de alta")).toHaveValue(shown(day()));
  await expect(form.field("Fecha de alta")).toBeDisabled();
  await expect(form.field("Usuario de alta")).toBeDisabled();
});

test("CONV-0001 CA-1: crear, modificar e inactivar una cancha", async ({ app }) => {
  await app.open("/canchas", "Canchas");
  await app.click("Nueva");
  const create = app.dialog("Nueva cancha");
  await create.click("Confirmar");
  await expect(create.text("Falta el nombre de la cancha")).toBeVisible();
  await expect(create.text("El precio debe ser mayor a cero")).toBeVisible();
  await create.fill({ Nombre: "Cancha Playwright", "Tipo (jugadores)": "7", "Precio por hora": "1500" });
  await create.click("Confirmar");
  await app.noDialog();
  await expect(app.row("Cancha Playwright")).toContainText(money(1500));

  await app.click("Modificar Cancha Playwright");
  const edit = app.dialog(/^Cancha \d+$/);
  await edit.fill({ Nombre: "Cancha Cambiada", Estado: "I" });
  await edit.click("Confirmar");
  await app.noDialog();
  await expect(app.row("Cancha Cambiada")).toContainText("Inactiva");
});

test("CONV-0001 TC-08: solo el cambio de precio pregunta por las reservas futuras", async ({ app, api }) => {
  await given(customer(), setCourt(1, { price: 1000 }), booking({ id: 900001, date: day(1) }));
  await app.open("/canchas", "Canchas");
  const form = app.dialog("Cancha 1");
  await app.click("Modificar Cancha 1");
  await form.fill({ "Precio por hora": "1200" });
  await form.click("Confirmar");
  const question = app.dialog("Cambio de precio de la cancha");
  await expect(question.value("Reservas futuras sin pagos")).toHaveText(/^[1-9]\d*$/);
  await question.click("Actualizar reservas");
  await app.noDialog();
  expect(await api.reservation(900001)).toMatchObject({ price: 1200, balance: 1200 });

  await app.click("Modificar Cancha 1");
  await form.fill({ Nombre: "Otro nombre" });
  await form.click("Confirmar");
  await app.noDialog(); // grabó sin preguntar
  await expect(app.row("Otro nombre")).toBeVisible();
});

test("CONV-0001 TC-09: Elegir foto no hace nada", async ({ app }) => {
  await given("UPDATE CAN001 SET CanFot = 'una-foto.jpg' WHERE CanCod = 1;");
  await app.open("/canchas", "Canchas");
  await app.click("Modificar Cancha 1");
  const form = app.dialog("Cancha 1");
  await form.click("Elegir foto");
  await expect(form.field("Foto (archivo)")).toHaveValue("una-foto.jpg");
  await expect(app.page.locator("dialog[open]")).toHaveCount(1);
});

test("CONV-0001 CA-2 TC-13: un aumento del 10% cambia canchas y reservas, y con No no cambia nada", async ({ app, api }) => {
  await given(customer(), setCourt(1, { price: 1005, status: "A" }), booking({ id: 900001, date: day(5) }));
  const price = async () => (await api.get<Schemas["CourtDetail"]>("/courts/1")).price;
  const increase = async (answer: "Sí" | "No") => {
    await app.click("Aumento de precios");
    const form = app.dialog("Aumento de precios");
    await form.fill({ Porcentaje: "10" });
    await form.click("Aceptar");
    await app.answer("Se aumentan todas las canchas un 10.00 por ciento. ¿Continúa?", answer);
    await app.noDialog();
  };
  await app.open("/canchas", "Canchas");
  await increase("No");
  expect(await price()).toBe(1005);
  await increase("Sí");
  await expect(app.text(/Se aumentaron \d+ canchas y \d+ reservas/)).toBeVisible();
  expect(await price()).toBe(1106);
  expect(await api.reservation(900001)).toMatchObject({ price: 1100, balance: 1100 });
});
