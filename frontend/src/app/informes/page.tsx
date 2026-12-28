import type { Metadata } from "next";
import { Suspense } from "react";
import { Reports } from "./reports";

export const metadata: Metadata = { title: "Informes" };

export default function Page() {
  // Depende de la dirección o de la fecha de hoy, que no se conocen al compilar.
  return (
    <Suspense fallback={<p className="p-6">Cargando…</p>}>
      <Reports />
    </Suspense>
  );
}
