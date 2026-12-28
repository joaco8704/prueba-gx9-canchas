"use client";

import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useReservationDialogs } from "@/app/reservas/actions";
import { Button, Field, FormError, List, Notice, Page } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { formatMoney, reservationStatus, today, validDate } from "@/lib/format";
import { returnTo } from "@/lib/return-to";

/** WRES031 */
export function DayReservations() {
  const router = useRouter();
  const date = validDate(useSearchParams().get("fecha")) ?? today();
  const [marked, setMarked] = useState<ReadonlySet<number>>(new Set());
  const [message, setMessage] = useState("");
  const query = useInfiniteQuery({
    queryKey: ["reservations", "day", date],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/reservations/day", { params: { query: { date, cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  // BR-0118: cancelar desde el detalle abierto acá no tiene efecto, por eso no se pasa un motivo.
  const { refresh, showDetails, showPayments, dialogs } = useReservationDialogs({ back: returnTo(`/reservas-del-dia?fecha=${date}`) });
  // Solo las que siguen a la vista: si otro canceló una mientras tanto, ya no está en la lista.
  const selected = (query.data?.pages.flatMap((p) => p.items) ?? []).filter((r) => marked.has(r.id)).map((r) => r.id);
  const complete = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/reservations/complete", { body: { ids: selected } })),
    onMutate: () => setMessage(""),
    onSuccess: ({ completed }) => {
      setMessage(`Se marcaron ${completed} reservas como cumplidas`);
      setMarked(new Set());
      refresh();
    },
  });
  return (
    <Page
      title="Reservas del día"
      actions={
        <Button kind="primary" disabled={complete.isPending || query.isPending} onClick={() => complete.mutate()}>
          Marcar cumplidas
        </Button>
      }
    >
      <Field
        label="Fecha"
        name="date"
        type="date"
        className="mb-4 max-w-48"
        value={date}
        onChange={(v) => {
          if (!validDate(v)) return;
          setMarked(new Set());
          setMessage("");
          router.replace(`/reservas-del-dia?fecha=${v}`);
        }}
      />
      {message && <Notice kind="info">{message}</Notice>}
      <FormError error={complete.error} />
      <List
        query={query}
        rowKey={(r) => r.id}
        empty="No hay reservas en esa fecha."
        columns={[
          {
            label: "Sel",
            cell: (r) => (
              <input
                type="checkbox"
                className="size-4"
                aria-label={`Seleccionar reserva ${r.id}`}
                checked={marked.has(r.id)}
                onChange={(e) => {
                  const next = new Set(marked);
                  if (e.target.checked) next.add(r.id);
                  else next.delete(r.id);
                  setMarked(next);
                }}
              />
            ),
          },
          { label: "Hora inicio", cell: (r) => r.startTime },
          { label: "Hora fin", cell: (r) => r.endTime },
          { label: "Nombre", cell: (r) => r.courtName },
          { label: "Nombre y apellido", cell: (r) => r.customerName },
          { label: "Teléfono de contacto", cell: (r) => r.contactPhone },
          { label: "Saldo", cell: (r) => formatMoney(r.balance), right: true },
          { label: "Estado", cell: (r) => reservationStatus[r.status] },
          { label: "Reserva", cell: (r) => r.id, right: true },
        ]}
        actions={(r) => (
          <>
            <Button kind="link" aria-label={`Cobrar reserva ${r.id}`} onClick={() => showPayments(r.id)}>
              Cobrar
            </Button>
            <Button kind="link" aria-label={`Detalle de la reserva ${r.id}`} onClick={() => showDetails(r.id)}>
              Detalle
            </Button>
          </>
        )}
      />
      {dialogs}
    </Page>
  );
}
