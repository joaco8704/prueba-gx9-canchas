import type { Metadata } from "next";
import { Suspense } from "react";
import { QuickReservation } from "./quick";

export const metadata: Metadata = { title: "Reserva rápida" };

export default function Page() {
  // Usa valores propios de cada visita (fecha de hoy, clave del envío), que no deben fijarse al compilar.
  return (
    <Suspense fallback={<p className="p-6">Cargando…</p>}>
      <QuickReservation />
    </Suspense>
  );
}
