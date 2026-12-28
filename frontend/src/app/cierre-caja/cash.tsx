"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Confirm, Field, FormError, Notice, Page } from "@/components/ui";
import { api, idempotent, unwrap } from "@/lib/api";
import { today } from "@/lib/format";

/** PCIE050 y WCIE051: primero se cuenta el efectivo; el calculado se conoce recién al comparar. */
export function CashClosing() {
  const [counted, setCounted] = useState("");
  const [difference, setDifference] = useState<number>();
  const run = useMutation({
    mutationFn: ({ accepted, key }: { accepted: number | null; key: string }) => unwrap(api.POST("/api/v1/cash-closing", { body: { counted: Number(counted), acceptedDifference: accepted }, headers: idempotent(key) })),
    onSuccess: () => {
      setDifference(undefined);
      setCounted("");
    },
  });
  const close = (accepted: number | null) => run.mutate({ accepted, key: crypto.randomUUID() });
  const preview = useMutation({
    mutationFn: () => unwrap(api.GET("/api/v1/cash-closing/preview", { params: { query: { counted: Number(counted) } } })),
    onMutate: () => run.reset(),
    onSuccess: (p) => (p.difference === 0 ? close(null) : setDifference(p.difference)),
  });
  const busy = preview.isPending || run.isPending;
  return (
    <Page title="Cierre de caja">
      {run.data && <Notice kind="info">{run.data.text}</Notice>}
      <FormError error={preview.error ?? (difference === undefined ? run.error : null)} fields={["counted"]} />
      <form
        noValidate
        className="grid max-w-sm gap-3 rounded border border-slate-200 bg-white p-4"
        onSubmit={(e) => {
          e.preventDefault();
          preview.mutate();
        }}
      >
        <Field label="Fecha" name="date" type="date" value={today()} disabled />
        <Field label="Efectivo contado" name="counted" type="number" min={0} step="0.01" autoFocus value={counted} onChange={setCounted} error={preview.error} />
        <div className="text-right">
          <Button kind="primary" type="submit" disabled={busy}>
            Aceptar
          </Button>
        </div>
      </form>
      {difference !== undefined && (
        <Confirm
          text={`Hay una diferencia de ${difference.toFixed(2)} en el efectivo. ¿Cierra igual?`}
          busy={busy}
          error={run.error}
          onYes={() => close(difference)}
          onNo={() => setDifference(undefined)}
        />
      )}
    </Page>
  );
}
