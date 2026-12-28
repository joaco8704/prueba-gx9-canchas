import { expect, type Page } from "@playwright/test";
import type { components } from "../../frontend/src/lib/api-types";

export type Schemas = components["schemas"];
export type Method = "GET" | "POST" | "PUT" | "DELETE";
type Options = { key?: string; file?: string };

/** Llama a la API desde el navegador: es quien se identifica con la sesión de Windows. */
export class Api {
  user = "";
  constructor(private page: Page) {}

  send(method: Method, path: string, body?: unknown, { key, file }: Options = {}) {
    return this.page.evaluate(
      async ({ method, path, body, key, file }) => {
        const headers: Record<string, string> = { "X-Canchas-Client": "playwright", "Idempotency-Key": key ?? crypto.randomUUID() };
        let content: BodyInit | undefined;
        if (file !== undefined) {
          content = new FormData();
          content.append("file", new Blob([file], { type: "text/csv" }), "clientes.csv");
        } else if (body !== undefined) {
          headers["Content-Type"] = "application/json";
          content = JSON.stringify(body);
        }
        const r = await fetch(`/api/v1${path}`, { method, headers: method === "GET" ? {} : headers, body: content });
        const text = await r.text();
        return { status: r.status, body: text ? JSON.parse(text) : null };
      },
      { method, path, body, key, file },
    );
  }

  async ok<T>(method: Method, path: string, body?: unknown, options?: Options): Promise<T> {
    const r = await this.send(method, path, body, options);
    expect(r.status, `${method} ${path}: ${JSON.stringify(r.body)}`).toBeLessThan(300);
    return r.body as T;
  }
  get = <T>(path: string) => this.ok<T>("GET", path);

  async rejected(method: Method, path: string, body: unknown, message: string, status = 422) {
    const r = await this.send(method, path, body);
    expect(r.status, `${method} ${path}: ${JSON.stringify(r.body)}`).toBe(status);
    expect(JSON.stringify(r.body)).toContain(message);
  }

  /** Todas las filas de una lista paginada. */
  async all<T>(path: string, limit = 200) {
    const rows: T[] = [];
    for (let cursor: string | null = ""; cursor !== null;) {
      const page: { items: T[]; nextCursor: string | null } = await this.get(`${path}${path.includes("?") ? "&" : "?"}limit=${limit}${cursor && `&cursor=${cursor}`}`);
      rows.push(...page.items);
      cursor = page.nextCursor;
    }
    return rows;
  }

  reservation = (id: number) => this.get<Schemas["ReservationDetail"]>(`/reservations/${id}`);
}
