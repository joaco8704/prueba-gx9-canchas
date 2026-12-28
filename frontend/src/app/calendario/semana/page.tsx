import type { Metadata } from "next";
import { Suspense } from "react";
import { WeekCalendar } from "./week";

export const metadata: Metadata = { title: "Calendario semanal" };

export default function Page() {
  // Depende de la dirección o de la fecha de hoy, que no se conocen al compilar.
  return (
    <Suspense fallback={<p className="p-6">Cargando…</p>}>
      <WeekCalendar />
    </Suspense>
  );
}
