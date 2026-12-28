import type { Metadata } from "next";
import { Suspense } from "react";
import { RevenueByMethod } from "./by-method";

export const metadata: Metadata = { title: "Recaudación por medio de pago" };

export default function Page() {
  // Depende de la dirección o de la fecha de hoy, que no se conocen al compilar.
  return (
    <Suspense fallback={<p className="p-6">Cargando…</p>}>
      <RevenueByMethod />
    </Suspense>
  );
}
