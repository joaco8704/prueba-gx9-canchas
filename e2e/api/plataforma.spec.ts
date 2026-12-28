import { expect, test } from "../support/test";

test("Sin sesión de Windows la API responde 401", async ({ baseURL }) => {
  expect((await fetch(`${baseURL}/api/v1/system`)).status).toBe(401);
});

test("Una escritura sin el encabezado propio se rechaza", async ({ page }) => {
  await page.goto("/api/v1/system");
  expect(await page.evaluate(async () => (await fetch("/api/v1/customers/recalculate-debt", { method: "POST" })).status)).toBe(403);
});

test("Una dirección inexistente de la API responde 404", async ({ api }) => {
  expect(await api.send("GET", "/nada")).toMatchObject({ status: 404, body: { title: "La dirección no existe." } });
});

test("Ninguna lista devuelve más de 200 filas, y un cursor roto se rechaza", async ({ api }) => {
  expect((await api.get<{ items: object[] }>("/reservations?limit=5000")).items).toHaveLength(200);
  expect((await api.send("GET", "/reservations?cursor=roto")).status).toBe(400);
});
