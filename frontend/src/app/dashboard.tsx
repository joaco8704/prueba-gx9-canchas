"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { menu } from "@/components/menu";
import { Button, FormError, List, Page } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { formatDate, formatMoney, reservationStatus } from "@/lib/format";
import { returnTo } from "@/lib/return-to";
import { useReservationDialogs } from "./reservas/actions";

/** WMEN000 */
export function Dashboard() {
  const indicators = useQuery({ queryKey: ["dashboard"], queryFn: ({ signal }) => unwrap(api.GET("/api/v1/dashboard", { signal })) });
  const query = useInfiniteQuery({
    queryKey: ["reservations", "upcoming"],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/reservations/upcoming", { params: { query: { cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const { refresh, showDetails, showPayments, dialogs } = useReservationDialogs({ cancelReason: "Cancelada desde el tablero", back: returnTo("/") });
  const d = indicators.data;
  return (
    <Page
      title="Gestión de turnos de canchas"
      actions={
        <Button onClick={refresh} disabled={indicators.isFetching || query.isFetching}>
          Actualizar
        </Button>
      }
    >
      <FormError error={indicators.error} />
      <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {(
          [
            ["Reservas del día", d?.reservations],
            ["Turnos libres", d?.free],
            ["Turnos ocupados", d?.occupied],
            ["Cobrado hoy", d && formatMoney(d.collected)],
            ["Pendiente de cobro", d && formatMoney(d.pending)],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="rounded border border-slate-200 bg-white px-4 py-3">
            <dt className="text-sm text-slate-600">{label}</dt>
            <dd className="text-2xl font-semibold">{value ?? "…"}</dd>
          </div>
        ))}
      </dl>
      <nav aria-label="Accesos" className="mb-6 grid gap-x-6 gap-y-4 rounded border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        {menu.map(({ title, items }) => (
          <section key={title}>
            <h2 className="mb-1 font-semibold">{title}</h2>
            <ul>
              {items.map(({ label, href }) => (
                <li key={label} className="py-0.5">
                  <Link href={href} className="text-emerald-800 underline underline-offset-2 hover:text-emerald-950">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
      <h2 className="mb-2 text-lg font-semibold">Próximas reservas</h2>
      <List
        query={query}
        rowKey={(r) => r.id}
        empty="No hay reservas desde hoy."
        columns={[
          { label: "Fecha", cell: (r) => formatDate(r.date) },
          { label: "Hora inicio", cell: (r) => r.startTime },
          { label: "Hora fin", cell: (r) => r.endTime },
          { label: "Nombre", cell: (r) => r.courtName },
          { label: "Nombre y apellido", cell: (r) => r.customerName },
          { label: "Estado", cell: (r) => reservationStatus[r.status] },
          { label: "Saldo", cell: (r) => formatMoney(r.balance), right: true },
          { label: "Reserva", cell: (r) => r.id, right: true },
        ]}
        actions={(r) => (
          <>
            <Button kind="link" aria-label={`Ver reserva ${r.id}`} onClick={() => showDetails(r.id)}>
              Ver reserva
            </Button>
            <Button kind="link" aria-label={`Cobrar reserva ${r.id}`} onClick={() => showPayments(r.id)}>
              Cobrar
            </Button>
          </>
        )}
      />
      {dialogs}
    </Page>
  );
}
