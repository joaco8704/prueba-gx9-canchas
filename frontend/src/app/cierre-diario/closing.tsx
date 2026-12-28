"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Confirm, List, Notice, Page } from "@/components/ui";
import { api, idempotent, unwrap, type Schemas } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";

type Decision = Schemas["ClosingDecision"];
const decisions: Record<Decision, string> = { leave: "Dejar", fulfilled: "Cumplida", noShow: "No vino" };

/** PRES060 y WRES061: las decisiones se toman juntas y se procesan en una sola transacción. */
export function DailyClosing() {
  const client = useQueryClient();
  const [chosen, setChosen] = useState<Record<number, Decision>>({});
  const [confirming, setConfirming] = useState(false);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const summary = useQuery({ queryKey: ["closing", "summary"], queryFn: ({ signal }) => unwrap(api.GET("/api/v1/daily-closing/summary", { signal })) });
  const query = useInfiniteQuery({
    queryKey: ["closing", "pending"],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/daily-closing/pending", { params: { query: { cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const run = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/daily-closing", { body: { decisions: Object.entries(chosen).map(([id, decision]) => ({ reservationId: Number(id), decision })) }, headers: idempotent(key) })),
    onSuccess: () => {
      setConfirming(false);
      setChosen({});
      setKey(crypto.randomUUID());
      client.invalidateQueries({ queryKey: ["closing"] });
    },
  });
  const count = (d: Decision) => Object.values(chosen).filter((x) => x === d).length;
  const totals = summary.data;
  const nothing = totals && totals.withBalance + totals.withoutBalance === 0;
  return (
    <Page
      title="Cierre diario"
      actions={
        <Button
          kind="primary"
          disabled={!totals || nothing}
          onClick={() => {
            run.reset();
            setConfirming(true);
          }}
        >
          Procesar
        </Button>
      }
    >
      {run.data && <Notice kind="info">Reservas procesadas: {run.data.processed}</Notice>}
      {summary.error && <Notice kind="error">{summary.error.message}</Notice>}
      {totals && (
        <p className="mb-4">
          {nothing
            ? "No hay reservas anteriores a hoy para cerrar."
            : `Reservas anteriores a hoy: ${totals.withoutBalance} sin saldo, que pasan a Cumplida, y ${totals.withBalance} con saldo. Para cada una con saldo elija qué hacer; las que no toque quedan como están.`}
        </p>
      )}
      <List
        query={query}
        rowKey={(r) => r.id}
        empty="No hay reservas con saldo para decidir."
        columns={[
          { label: "Reserva", cell: (r) => r.id, right: true },
          { label: "Fecha", cell: (r) => formatDate(r.date) },
          { label: "Hora inicio", cell: (r) => r.startTime },
          { label: "Nombre y apellido", cell: (r) => r.customerName },
          { label: "Cancha", cell: (r) => r.courtName },
          { label: "Saldo", cell: (r) => formatMoney(r.balance), right: true },
        ]}
        actions={(r) => (
          <fieldset className="flex justify-end gap-3">
            <legend className="sr-only">Decisión para la reserva {r.id}</legend>
            {(Object.keys(decisions) as Decision[]).map((d) => (
              <label key={d} className="flex items-center gap-1">
                <input type="radio" name={`decision-${r.id}`} aria-label={`${decisions[d]} ${r.id}`} checked={(chosen[r.id] ?? "leave") === d} onChange={() => setChosen((c) => ({ ...c, [r.id]: d }))} />
                {decisions[d]}
              </label>
            ))}
          </fieldset>
        )}
      />
      {confirming && totals && (
        <Confirm
          text={`Pasan a Cumplida ${totals.withoutBalance + count("fulfilled")} reservas y se cancelan ${count("noShow")} por «No vino». Quedan como están ${totals.withBalance - count("fulfilled") - count("noShow")}. ¿Procesa el cierre?`}
          busy={run.isPending}
          error={run.error}
          onYes={() => run.mutate()}
          onNo={() => setConfirming(false)}
        />
      )}
    </Page>
  );
}
