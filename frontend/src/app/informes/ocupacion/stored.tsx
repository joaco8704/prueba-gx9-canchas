"use client";

import { useQuery } from "@tanstack/react-query";
import { PrintPage, ReportTable } from "@/components/report";
import { Notice } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { formatMoney } from "@/lib/format";

/** ROCU090. Imprime lo que haya en la tabla temporal del usuario: Informes la llena antes de abrirlo. */
export function OccupancyReport() {
  const { data, error } = useQuery({ queryKey: ["stored-report", "print"], queryFn: ({ signal }) => unwrap(api.GET("/api/v1/reports/current/all", { signal })), gcTime: 0 });
  return (
    <PrintPage title="Ocupación por cancha" ready={!!data}>
      {error && <Notice kind="error">{error.message}</Notice>}
      {!data && !error && <p>Cargando…</p>}
      {data && (
        <ReportTable
          rows={data.rows}
          columns={[
            { label: "Cancha", cell: (r) => r.text1 },
            { label: "Horas", cell: (r) => formatMoney(r.number1), right: true },
            { label: "Disponibles", cell: (r) => formatMoney(r.number2), right: true },
            { label: "%", cell: (r) => formatMoney(r.number3), right: true },
          ]}
        />
      )}
    </PrintPage>
  );
}
