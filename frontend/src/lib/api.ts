import createClient from "openapi-fetch";
import type { components, paths } from "./api-types";

export type Schemas = components["schemas"];

// La API está en la misma dirección que la web: el navegador envía la identidad de Windows directamente.
// El encabezado es obligatorio en las escrituras (ver Program.cs del backend).
export const api = createClient<paths>({
  baseUrl: "/",
  headers: { "X-Canchas-Client": "web" },
});

/** Error de la API: el mensaje es el del legado y `fields` lo reparte por campo. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields: Record<string, string[]> = {},
  ) {
    super(message);
  }
}

type Problem = { title?: string; errors?: Record<string, string[]> };

/** Devuelve los datos de una respuesta o lanza ApiError. */
export async function unwrap<T>(request: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  let result;
  try {
    result = await request;
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ApiError("No se pudo conectar con el servidor.", 0);
  }
  if (result.response.ok) return result.data as T;
  const problem = (result.error ?? {}) as Problem;
  throw new ApiError(problem.title ?? "Ocurrió un error inesperado.", result.response.status, problem.errors);
}

/** Una clave por formulario abierto: un doble clic o un reintento no graban dos veces. */
export const idempotent = (key: string) => ({ "Idempotency-Key": key });
