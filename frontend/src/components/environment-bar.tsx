"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { components } from "@/lib/api-types";

type SystemInfo = components["schemas"]["SystemInfo"];

/** Ambiente, base y usuario, siempre a la vista (AGENTS.md, principio 6). */
export function EnvironmentBar() {
  const [info, setInfo] = useState<SystemInfo>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    api
      .GET("/api/v1/system", { signal: abort.signal })
      .then(({ data }) => (data ? setInfo(data) : setFailed(true)))
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, []);

  if (failed)
    return (
      <p role="alert" className="bg-red-700 px-4 py-1 text-sm text-white">
        No se pudo conectar con el servidor.
      </p>
    );
  if (!info) return <p className="bg-neutral-200 px-4 py-1 text-sm text-neutral-700">Conectando…</p>;

  const production = info.environment === "Production";
  return (
    <p className={`print:hidden px-4 py-1 text-sm ${production ? "bg-neutral-800 text-white" : "bg-amber-300 text-black"}`}>
      {production ? "Producción" : "Pruebas"} · Base {info.database} · Usuario {info.user}
    </p>
  );
}
