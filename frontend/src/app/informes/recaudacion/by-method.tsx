"use client";

import { useMutation } from "@tanstack/react-query";
import { PeriodForm, PrintPage, ReportTable } from "@/components/report";
import { FormError } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { usePeriod } from "@/lib/use-period";

/** RREC090. BR-0093: pide su propio período. */
export function RevenueByMethod() {
  const [period, setPeriod] = usePeriod();
  const report = useMutation({
    mutationFn: async (p: typeof period) => {
      await unwrap(api.POST("/api/v1/reports/revenue", { body: { ...p, groupBy: "P" } }));
      return unwrap(api.GET("/api/v1/reports/current/all"));
    },
  });
  return (
    <PrintPage title="Recaudación por medio de pago" ready={!!report.data}>
      <div className="print:hidden">
        <PeriodForm period={period} onChange={setPeriod} action="Aceptar" busy={report.isPending} onSubmit={() => report.mutate(period)} />
        <FormError error={report.error} />
      </div>
      {report.data && report.variables && (
        <>
          <p className="mb-3">
            Desde {formatDate(report.variables.from)} · Hasta {formatDate(report.variables.to)}
          </p>
          <ReportTable
            rows={report.data.rows}
            columns={[
              { label: "Medio de pago", cell: (r) => r.text1 },
              { label: "Importe", cell: (r) => formatMoney(r.number1), right: true },
              { label: "Pagos", cell: (r) => formatMoney(r.number2), right: true },
            ]}
          />
          <p className="mt-3 font-semibold">Total cobrado: {formatMoney(report.data.number1)}</p>
        </>
      )}
    </PrintPage>
  );
}
