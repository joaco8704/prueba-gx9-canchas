"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useReservationDialogs } from "@/app/reservas/actions";
import { Button, FormError, List, Page } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { returnTo } from "@/lib/return-to";

/** WPAG020 */
export function PendingPayment() {
  const query = useInfiniteQuery({
    queryKey: ["reservations", "pending"],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/reservations/pending-payment", { params: { query: { cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const total = useQuery({ queryKey: ["reservations", "pending-summary"], queryFn: ({ signal }) => unwrap(api.GET("/api/v1/reservations/pending-payment/summary", { signal })) });
  const { showDetails, showPayments, dialogs } = useReservationDialogs({ cancelReason: "Cancelada desde pendientes de cobro", back: returnTo("/pendientes") });
  return (
    <Page wide title="Reservas pendientes de cobro">
      <FormError error={total.error} />
      <dl className="mb-4">
        <dt className="text-sm text-slate-600">Total pendiente</dt>
        <dd className="text-xl font-semibold tabular-nums">{total.data ? formatMoney(total.data.balance) : "…"}</dd>
        {total.data && <dd className="text-sm text-slate-600">{total.data.reservations} reservas</dd>}
      </dl>
      <List
        query={query}
        rowKey={(r) => r.id}
        empty="No hay reservas pendientes de cobro."
        columns={[
          { label: "Reserva", cell: (r) => r.id, right: true },
          { label: "Fecha", cell: (r) => formatDate(r.date) },
          { label: "Hora inicio", cell: (r) => r.startTime },
          { label: "Nombre", cell: (r) => r.courtName },
          { label: "Nombre y apellido", cell: (r) => r.customerName },
          { label: "Teléfono", cell: (r) => r.customerPhone },
          { label: "Precio acordado", cell: (r) => formatMoney(r.price), right: true },
          { label: "Pagado", cell: (r) => formatMoney(r.paid), right: true },
          { label: "Saldo", cell: (r) => formatMoney(r.balance), right: true },
        ]}
        actions={(r) => (
          <>
            <Button kind="link" aria-label={`Cobrar reserva ${r.id}`} onClick={() => showPayments(r.id)}>
              Cobrar
            </Button>
            <Button kind="link" aria-label={`Detalle de la reserva ${r.id}`} onClick={() => showDetails(r.id)}>
              Detalle
            </Button>
            {/* En el legado la llamada al marcador está comentada. */}
            <Button kind="link" aria-label={`Llamar por la reserva ${r.id}`} title="Sin función en el sistema actual">
              Llamar
            </Button>
          </>
        )}
      />
      {dialogs}
    </Page>
  );
}
