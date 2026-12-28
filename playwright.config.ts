import { defineConfig } from "@playwright/test";

/** Aplicación y base que se prueban. La base la elige la conexión de la API: acá se indica cuál se espera. */
export default defineConfig({
  testDir: "e2e",
  outputDir: "e2e/.results/traces",
  reporter: [["list"], ["html", { outputFolder: "e2e/.results/report", open: "never" }]],
  globalSetup: "./e2e/support/setup.ts",
  globalTeardown: "./e2e/support/teardown.ts",
  workers: 1, // todas comparten la base, y cada una la deja como estaba
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.E2E_URL ?? "http://localhost:5200",
    channel: "msedge", // el navegador del complejo; así no hay que descargar otro
    locale: "es-UY",
    viewport: { width: 1280, height: 900 },
    // La sesión de Windows se envía sola, como en las PC del complejo.
    launchOptions: { args: ["--auth-server-allowlist=localhost"] },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "api", testMatch: ["api/*.spec.ts", "coverage.spec.ts"] },
    { name: "ui", testMatch: "ui/*.spec.ts" },
  ],
  // Si la aplicación ya está abierta se usa esa; si no, se levanta y se cierra al terminar.
  webServer: { command: "npm run dev", url: "http://localhost:5200/canchas", reuseExistingServer: true, timeout: 120_000 },
});
