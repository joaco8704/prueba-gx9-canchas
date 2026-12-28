import type { Metadata } from "next";
import { Suspense } from "react";
import { Reservations } from "./reservations";

export const metadata: Metadata = { title: "Reservas" };

export default function Page() {
  // La reserva a mostrar viene en la dirección, que no se conoce al compilar.
  return (
    <Suspense fallback={<p className="p-6">Cargando…</p>}>
      <Reservations />
    </Suspense>
  );
}
