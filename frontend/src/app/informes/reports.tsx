"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { PeriodForm } from "@/components/report";
import { Button, Dialog, Field, FormError, Page } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { validDate } from "@/lib/format";
import { usePeriod } from "@/lib/use-period";

export const groupings = [
  { value: "D", label: "Día" },
  { value: "S", label: "Semana" },
  { value: "M", label: "Mes" },
  { value: "P", label: "Medio de pago" },
];
const openTab = (url: string) => window.open(url, "_blank", "noopener");
const noFile = "Como en el sistema actual, prepara los datos pero no genera ningún archivo";

/** WINF010 */
export function Reports() {
  const [period, setPeriod] = usePeriod();
  const [groupBy, setGroupBy] = useState("D");
  const [definition, setDefinition] = useState("0");
  const [asking, setAsking] = useState(false);

  const list = () => openTab(`/reservas/listado?desde=${period.from}&hasta=${period.to}`);
  const occupancy = useMutation({ mutationFn: () => unwrap(api.POST("/api/v1/reports/occupancy", { body: period })) });
  const revenue = useMutation({ mutationFn: () => unwrap(api.POST("/api/v1/reports/revenue", { body: { ...period, groupBy } })) });
  const run = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/report-definitions/{id}/run", { params: { path: { id: Number(definition) } }, body: period })),
    onSuccess: ({ action }) => {
      if (action === "reservationList") list();
      if (action === "askPeriod") setAsking(true);
    },
  });
  const busy = occupancy.isPending || revenue.isPending || run.isPending;
  const disabled = busy || !validDate(period.from) || !validDate(period.to);
  return (
    <Page title="Informes">
      <FormError error={occupancy.error ?? revenue.error ?? run.error} />
      <div className="grid max-w-3xl gap-5 rounded border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-3">
          <Field label="Desde" name="from" type="date" value={period.from} onChange={(from) => setPeriod({ ...period, from })} />
          <Field label="Hasta" name="to" type="date" value={period.to} onChange={(to) => setPeriod({ ...period, to })} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={disabled} onClick={list}>
            Listado de reservas
          </Button>
          <Button title="Por medio de pago. Pide su propio período" onClick={() => openTab("/informes/recaudacion")}>
            Recaudación
          </Button>
          <Button disabled={disabled} onClick={() => occupancy.mutate(undefined, { onSuccess: () => openTab("/informes/ocupacion") })}>
            Ocupación
          </Button>
          <Button disabled={disabled} title={noFile} onClick={() => occupancy.mutate()}>
            Exportar ocupación
          </Button>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Agrupar recaudación" name="groupBy" value={groupBy} onChange={setGroupBy} options={groupings} />
          <Button disabled={disabled} title={noFile} onClick={() => revenue.mutate()}>
            Exportar recaudación
          </Button>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Field
            label="Informe"
            name="definition"
            type="number"
            min={0}
            max={999}
            value={definition}
            onChange={(value) => {
              setDefinition(value);
              run.reset();
            }}
          />
          <Button disabled={disabled} onClick={() => run.mutate()}>
            Informe parametrizado
          </Button>
        </div>
      </div>
      {asking && <AskPeriod onClose={() => setAsking(false)} />}
    </Page>
  );
}

/** WINF011 ejecutado como informe: pide un período que nadie usa (BR-0064). */
function AskPeriod({ onClose }: { onClose: () => void }) {
  const [period, setPeriod] = usePeriod();
  return (
    <Dialog title="Pedir período" onClose={onClose}>
      <PeriodForm period={period} onChange={setPeriod} action="Aceptar" onSubmit={onClose} />
    </Dialog>
  );
}
