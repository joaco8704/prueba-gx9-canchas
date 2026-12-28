import type { Metadata } from "next";
import { Suspense } from "react";
import { ReservationSearch } from "./search";

export const metadata: Metadata = { title: "Consulta de reservas" };

export default function Page() {
  // Depende de la dirección o de la fecha de hoy, que no se conocen al compilar.
  return (
    <Suspense fallback={<p className="p-6">Cargando…</p>}>
      <ReservationSearch />
    </Suspense>
  );
}
