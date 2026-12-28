import { booking, CLIENT_NAME, customer, expect, given, money, number, test } from "../support/test";

const search = async (app: import("../support/test").App, name = CLIENT_NAME) => {
  await app.open("/clientes", "Clientes");
  await app.fill({ Nombre: name });
  await expect(app.rows()).toHaveCount(1);
  await expect(app.row(name)).toBeVisible();
};

test("CONV-0002 CA-1: crear un cliente y ver el rechazo de un teléfono repetido", async ({ app }) => {
  await given(customer({ phone: "PW-1" }));
  await app.open("/clientes", "Clientes");
  await app.click("Nuevo");
  const form = app.dialog("Nuevo cliente");
  await form.fill({ "Nombre y apellido": "Cliente Nuevo PW", Teléfono: "PW-1" });
  await form.click("Confirmar");
  await expect(form.text("Ya existe un cliente con ese telefono")).toBeVisible();
  await form.fill({ Teléfono: "PW-2" });
  await form.click("Confirmar");
  await app.noDialog();
  await expect(app.text("Se creó el cliente")).toBeVisible();
  await app.fill({ Nombre: "Cliente Nuevo PW" });
  await expect(app.row("PW-2")).toBeVisible();
});

test("CONV-0002 TC-04 TC-05 TC-07: la ficha avisa la deuda, protege los datos calculados y Llamar no hace nada", async ({ app }) => {
  await given(customer({ debt: 500, count: 3 }));
  await search(app);
  await app.click(`Modificar ${CLIENT_NAME}`);
  const form = app.dialog("Cliente 900001");
  await expect(form.text("El cliente tiene deuda")).toBeVisible();
  for (const label of ["Deuda", "Última reserva", "Cantidad de reservas", "Fecha de alta"]) await expect(form.field(label)).toBeDisabled();
  await expect(form.field("Deuda")).toHaveValue(money(500));
  await form.click("Llamar");
  await expect(app.page.locator("dialog[open]")).toHaveCount(1);
  await form.fill({ Observaciones: "Cambio" });
  await form.click("Confirmar"); // el aviso no impide grabar
  await app.noDialog();
});

test("CONV-0002 TC-09 TC-10: con una reserva cancelada no se elimina, y el historial la muestra sin sumarla", async ({ app }) => {
  await given(customer(), booking({ id: 900001, paid: 400, status: "S" }), booking({ id: 900002, price: 500, status: "C" }));
  await search(app);
  await app.click(`Eliminar ${CLIENT_NAME}`);
  const confirm = app.dialog("Confirmar");
  await confirm.click("Sí");
  await expect(confirm.text("El cliente tiene reservas, no se puede eliminar")).toBeVisible();
  await confirm.click("No");
  await app.click(`Historial de ${CLIENT_NAME}`);
  const history = app.dialog(`Historial de reservas del cliente: ${CLIENT_NAME}`);
  await expect(history.rows()).toHaveCount(2);
  await expect(history.value("Total reservado")).toHaveText(money(1000));
  await expect(history.value("Total pagado")).toHaveText(money(400));
  await expect(history.value("Saldo")).toHaveText(money(600));
});

test("CONV-0002 CA-2: recalcular deudas las iguala a la suma de saldos", async ({ app }) => {
  await given(customer({ debt: 9999 }), booking({ id: 900001, price: 600 }));
  await app.open("/clientes", "Clientes");
  await app.click("Recalcular deudas");
  await expect(app.text(/Se recalculó la deuda de \d+ clientes/)).toBeVisible();
  expect(await number("SELECT SUM(CliDeu) FROM CLI001")).toBe(await number("SELECT SUM(ResSal) FROM RES001 WHERE ResEst <> 'C'"));
  await app.fill({ Nombre: CLIENT_NAME });
  await expect(app.row(CLIENT_NAME)).toContainText(money(600));
});

test("CONV-0002 TC-12 TC-13: importar un CSV muestra la vista previa y graba al confirmar", async ({ app }) => {
  await given(customer({ phone: "PW-1" }));
  const count = () => number("SELECT COUNT(*) FROM CLI001");
  const before = await count();
  await app.open("/clientes?abrir=importar", "Clientes");
  const dialog = app.dialog("Importar clientes");
  await dialog.field("Archivo").setInputFiles({ name: "clientes.csv", mimeType: "text/csv", buffer: Buffer.from("Nombre;Teléfono;Email;Observaciones\nImportado Ñandú;PW-9;;\nRepetido;PW-1;;\n;PW-8;;\n") });
  await expect(dialog.text("Todavía no se grabó nada. Nuevos: 1 · Ya existían: 1 · Con error: 1")).toBeVisible();
  await expect(dialog.rows()).toHaveCount(3);
  expect(await count()).toBe(before);
  await dialog.click("Importar (1)");
  await expect(dialog.text("Importación terminada. Altas: 1")).toBeVisible();
  expect(await count()).toBe(before + 1);
  await dialog.click("Cerrar");
  await app.fill({ Nombre: "Importado" });
  await expect(app.row("Importado Ñandú")).toContainText("PW-9");
  // Desde la misma pantalla, el menú la vuelve a abrir.
  await app.root.getByRole("button", { name: "Administración" }).click();
  await app.link("Importar clientes").click();
  await expect(dialog.root).toBeVisible();
});
