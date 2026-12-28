import type { Metadata } from "next";
import { Suspense } from "react";
import { DailyClosing } from "./closing";

export const metadata: Metadata = { title: "Cierre diario" };

export default function Page() {
  // Usa valores propios de cada visita (fecha de hoy, clave del envío), que no deben fijarse al compilar.
  return (
    <Suspense fallback={<p className="p-6">Cargando…</p>}>
      <DailyClosing />
    </Suspense>
  );
}
