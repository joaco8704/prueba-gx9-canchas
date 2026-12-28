import { test as base, expect, type Locator, type Page } from "@playwright/test";
import { Api, type Schemas } from "./api";
import { database, disconnect, restore } from "./db";

export { expect };
export { number } from "./db";
export * from "./api";
export * from "./data";

/** Los elementos de una pantalla o de un diálogo, por el nombre que lee el usuario. */
export class Area {
  constructor(readonly root: Locator) {}
  // Next deja montadas y ocultas las pantallas visitadas: siempre se busca entre lo visible.
  button = (name: string | RegExp) => this.root.getByRole("button", { name, exact: true }).filter({ visible: true });
  link = (name: string | RegExp) => this.root.getByRole("link", { name, exact: true }).filter({ visible: true });
  field = (label: string) => this.root.getByLabel(label, { exact: true }).filter({ visible: true });
  text = (text: string | RegExp) => this.root.getByText(text).filter({ visible: true }).first();
  rows = () => this.root.locator("tbody tr").filter({ visible: true });
  row = (text: string | RegExp) => this.rows().filter({ hasText: text });
  headers = () => this.root.locator("thead th").filter({ visible: true });
  /** Valor de un dato que se muestra con su nombre arriba. */
  value = (label: string) => this.root.locator(`dt:text-is("${label}") + dd`).filter({ visible: true });
  click = (name: string) => this.button(name).click();
  fill = async (values: Record<string, string>) => {
    for (const [label, value] of Object.entries(values)) {
      const field = this.field(label);
      if (await field.evaluate((e) => e.tagName === "SELECT")) await field.selectOption(value);
      else await field.fill(value);
    }
  };
}

export class App extends Area {
  constructor(readonly page: Page) {
    super(page.locator("body"));
  }
  async open(path: string, title: string | RegExp) {
    await this.page.goto(path);
    await this.ready(title);
  }
  /** Espera el título y el nombre de la base, que aparece cuando la página ya responde. */
  async ready(title: string | RegExp) {
    await expect(this.title(title)).toBeVisible();
    await expect(this.text(database)).toBeVisible();
  }
  /** Ejecuta una acción que abre otra pestaña y la devuelve. */
  async newTab(action: () => Promise<void>, title: string | RegExp) {
    const [page] = await Promise.all([this.page.context().waitForEvent("page"), action()]);
    const tab = new App(page);
    await tab.ready(title);
    return tab;
  }
  /** Comprueba que Imprimir llama a la impresión del navegador. */
  async expectPrint() {
    await this.page.evaluate(() => void (window.print = () => (document.title = "impreso")));
    await this.click("Imprimir");
    await expect(this.page).toHaveTitle("impreso");
  }
  /** Celda del calendario, por cancha o día y hora. */
  cell = (column: string, time: string) => this.button(new RegExp(`^${column}, ${time}:`));
  title = (title: string | RegExp) => this.page.getByRole("heading", { level: 1, name: title, exact: true }).filter({ visible: true });
  /** El diálogo abierto con ese título. */
  dialog = (title: string | RegExp) => new Area(this.page.getByRole("dialog", { name: title, exact: true }));
  /** Pregunta de sí o no. */
  async answer(question: string | RegExp, answer: "Sí" | "No") {
    const confirm = this.dialog("Confirmar");
    await expect(confirm.text(question)).toBeVisible();
    await confirm.click(answer);
    await expect(confirm.root).toBeHidden();
  }
  noDialog = () => expect(this.page.locator("dialog[open]")).toHaveCount(0);
  async pickCourt(name: string) {
    await this.dialog("Seleccionar cancha").click(`Seleccionar ${name}`);
    await expect(this.dialog("Seleccionar cancha").root).toBeHidden();
  }
  async pickCustomer(name: string) {
    const picker = this.dialog("Seleccionar cliente");
    await picker.fill({ Nombre: name });
    await picker.click(`Seleccionar ${name}`);
    await expect(picker.root).toBeHidden();
  }
}

export const test = base.extend<{ app: App; restored: void }, { api: Api }>({
  api: [
    async ({ browser }, use, info) => {
      const context = await browser.newContext({ baseURL: info.project.use.baseURL });
      const page = await context.newPage();
      await page.goto("/api/v1/system");
      const api = new Api(page);
      const system = await api.get<Schemas["SystemInfo"]>("/system");
      expect(system.database, "La aplicación abierta usa otra base").toBe(database);
      api.user = system.user;
      await use(api);
      disconnect();
      await context.close();
    },
    { scope: "worker" },
  ],
  restored: [
    async ({ api: _ }, use) => {
      await use();
      await restore();
    },
    { auto: true },
  ],
  app: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && !/status of 4\d\d/.test(m.text())) errors.push(m.text());
    });
    await use(new App(page));
    expect(errors, "Errores en la consola del navegador").toEqual([]);
  },
});
