"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { groupings } from "@/app/informes/reports";
import { PeriodForm, Totals } from "@/components/report";
import { Button, Field, FormError, List, Page } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { formatMoney } from "@/lib/format";
import { usePeriod } from "@/lib/use-period";

/** WREC010. BR-0092: hasta calcular, la grilla muestra el último informe del usuario, sea el que sea. */
export function Revenue() {
  const client = useQueryClient();
  const [period, setPeriod] = usePeriod();
  const [shown, setShown] = useState(period);
  const [groupBy, setGroupBy] = useState("D");
  const rows = useInfiniteQuery({
    queryKey: ["stored-report", "rows"],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/reports/current", { params: { query: { cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const totals = useQuery({ queryKey: ["stored-report", "totals"], queryFn: ({ signal }) => unwrap(api.GET("/api/v1/reports/current/totals", { signal })) });
  const reserved = useQuery({ queryKey: ["reserved-totals", shown], queryFn: ({ signal }) => unwrap(api.GET("/api/v1/reports/reserved-totals", { params: { query: shown }, signal })) });
  const calculate = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/reports/revenue", { body: { ...period, groupBy } })),
    onSuccess: () => {
      setShown(period);
      client.invalidateQueries({ queryKey: ["reserved-totals"] });
      return client.invalidateQueries({ queryKey: ["stored-report"] });
    },
  });
  return (
    <Page title="Recaudación">
      <PeriodForm
        period={period}
        onChange={setPeriod}
        action="Calcular"
        busy={calculate.isPending}
        onSubmit={() => calculate.mutate()}
        extra={<Button title="Sin función en el sistema actual: no genera ningún archivo">Exportar</Button>}
      >
        <Field label="Agrupar por" name="groupBy" value={groupBy} onChange={setGroupBy} options={groupings} />
      </PeriodForm>
      <FormError error={calculate.error ?? totals.error ?? reserved.error} />
      <Totals
        items={[
          ["Total cobrado", totals.data && formatMoney(totals.data.number1)],
          ["Cantidad de pagos", totals.data && Math.trunc(totals.data.number2)],
          ["Total reservado", reserved.data && formatMoney(reserved.data.reserved)],
          ["Pendiente de cobro", reserved.data && formatMoney(reserved.data.pending)],
        ]}
      />
      <List
        query={rows}
        rowKey={(r) => r.line}
        empty="Sin datos."
        columns={[
          { label: "Texto 1", cell: (r) => r.text1 },
          { label: "Número 1", cell: (r) => formatMoney(r.number1), right: true },
          { label: "Número 2", cell: (r) => formatMoney(r.number2), right: true },
        ]}
      />
    </Page>
  );
}
