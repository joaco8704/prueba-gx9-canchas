"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { PeriodForm, ReportTable, Totals } from "@/components/report";
import { FormError, Page } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { formatMoney } from "@/lib/format";
import { usePeriod } from "@/lib/use-period";

/** WOCU010 */
export function Occupancy() {
  const [period, setPeriod] = usePeriod();
  const [shown, setShown] = useState(period);
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["occupancy", shown],
    queryFn: ({ signal }) => unwrap(api.GET("/api/v1/reports/occupancy", { params: { query: shown }, signal })),
    placeholderData: keepPreviousData,
  });
  const refresh = () => (period === shown ? refetch() : setShown(period));
  return (
    <Page title="Ocupación por cancha">
      <PeriodForm period={period} onChange={setPeriod} action="Refrescar" busy={isFetching} onSubmit={refresh} />
      <FormError error={error} />
      <Totals
        items={[
          ["Horas alquiladas", data && formatMoney(data.hours)],
          ["Horas disponibles", data && formatMoney(data.available)],
          ["Ocupación total %", data && formatMoney(data.percent)],
        ]}
      />
      {data && (
        <ReportTable
          rows={data.courts}
          columns={[
            { label: "Detalle", cell: (c) => c.courtName },
            { label: "Cantidad", cell: (c) => c.reservations, right: true },
            // El legado titula «Importe» las dos columnas de horas.
            { label: "Importe", cell: (c) => formatMoney(c.hours), right: true },
            { label: "Importe", cell: (c) => formatMoney(c.available), right: true },
            { label: "%", cell: (c) => formatMoney(c.percent), right: true },
          ]}
        />
      )}
    </Page>
  );
}
