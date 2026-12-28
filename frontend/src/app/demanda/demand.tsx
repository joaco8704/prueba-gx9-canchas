"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { PeriodForm, ReportTable } from "@/components/report";
import { Field, FormError, Page } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { formatMoney } from "@/lib/format";
import { usePeriod } from "@/lib/use-period";

/** WOCU011 */
export function Demand() {
  const [period, setPeriod] = usePeriod();
  const [by, setBy] = useState("H");
  const [shown, setShown] = useState({ ...period, by });
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["demand", shown],
    queryFn: ({ signal }) => unwrap(api.GET("/api/v1/reports/demand", { params: { query: shown }, signal })),
    placeholderData: keepPreviousData,
  });
  const refresh = () => {
    if (shown.from === period.from && shown.to === period.to && shown.by === by) refetch();
    else setShown({ ...period, by });
  };
  return (
    <Page title="Horarios y días de mayor demanda">
      <PeriodForm period={period} onChange={setPeriod} action="Refrescar" busy={isFetching} onSubmit={refresh}>
        <Field
          label="Ver por"
          name="by"
          value={by}
          onChange={setBy}
          options={[
            { value: "H", label: "Horario" },
            { value: "D", label: "Día de la semana" },
          ]}
        />
      </PeriodForm>
      <FormError error={error} />
      {data && (
        <ReportTable
          rows={data}
          columns={[
            { label: "Detalle", cell: (r) => r.text },
            { label: "Cantidad", cell: (r) => r.count, right: true },
            { label: "%", cell: (r) => formatMoney(r.percent), right: true },
          ]}
        />
      )}
    </Page>
  );
}
