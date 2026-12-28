import type { Metadata } from "next";
import { Suspense } from "react";
import { Receipt } from "./receipt";

export const metadata: Metadata = { title: "Comprobante de reserva" };

export default function Page() {
  // Depende de la dirección o de la fecha de hoy, que no se conocen al compilar.
  return (
    <Suspense fallback={<p className="p-6">Cargando…</p>}>
      <Receipt />
    </Suspense>
  );
}
