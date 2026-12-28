"use client";

import { keepPreviousData, useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { CustomerPicker, Picked } from "@/components/pickers";
import { Button, Confirm, Field, FormError, List, Page } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { formatDate, formatMoney, paymentStatus, reservationStatus, validDate } from "@/lib/format";
import { returnTo } from "@/lib/return-to";
import { useReservationDialogs } from "../actions";

/** WRES030. Los filtros van en la dirección: al volver de una reserva se conservan. */
export function ReservationSearch() {
  const router = useRouter();
  const params = useSearchParams();
  const [cancelling, setCancelling] = useState<number>();
  const [picking, setPicking] = useState(false);
  const from = validDate(params.get("desde"));
  const to = validDate(params.get("hasta"));
  const courtId = Number(params.get("cancha")) || undefined;
  const customerId = Number(params.get("cliente")) || undefined;
  const status = params.get("estado") ?? "";
  const filter = { from, to, courtId, customerId, status: status in reservationStatus ? status : undefined };

  // Sobre la dirección actual y al instante: dos cambios seguidos no se pisan.
  const set = (name: string, value: string) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(name, value);
    else next.delete(name);
    window.history.replaceState(null, "", `/reservas/consulta?${next}`);
  };
  // Mientras se escribe una fecha incompleta no se cambia el filtro.
  const setDate = (name: string) => (value: string) => (value === "" || validDate(value)) && set(name, value);

  const query = useInfiniteQuery({
    queryKey: ["reservations", "search", filter],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/reservations", { params: { query: { ...filter, cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
  const courts = useQuery({ queryKey: ["courts", "all"], queryFn: ({ signal }) => unwrap(api.GET("/api/v1/courts", { params: { query: { limit: 200 } }, signal })) });
  const customer = useQuery({
    queryKey: ["customers", "one", customerId],
    queryFn: ({ signal }) => unwrap(api.GET("/api/v1/customers/{id}", { params: { path: { id: customerId! } }, signal })),
    enabled: customerId !== undefined,
  });

  const back = returnTo(`/reservas/consulta?${params}`);
  // BR-0118: cancelar desde el detalle abierto acá no tiene efecto, por eso no se pasa un motivo.
  const { refresh, showDetails, showPayments, dialogs } = useReservationDialogs({ back });
  const cancel = useMutation({
    mutationFn: (id: number) => unwrap(api.POST("/api/v1/reservations/{id}/cancel", { params: { path: { id } }, body: { reason: "Cancelada desde la consulta" } })),
    onSuccess: () => {
      setCancelling(undefined);
      refresh();
    },
  });
  const exporting = useMutation({ mutationFn: () => unwrap(api.POST("/api/v1/reports/reservations", { body: { from: from ?? null, to: to ?? null } })) });
  const print = () => {
    const period = new URLSearchParams();
    if (from) period.set("desde", from);
    if (to) period.set("hasta", to);
    window.open(`/reservas/listado?${period}`, "_blank", "noopener");
  };

  return (
    <Page
      wide
      title="Reservas"
      actions={
        <>
          <Button title="Imprime todas las reservas del período. No usa los filtros de cancha, cliente y estado" onClick={print}>
            Imprimir
          </Button>
          <Button title="Como en el sistema actual, prepara los datos del período pero no genera ningún archivo" disabled={exporting.isPending} onClick={() => exporting.mutate()}>
            Exportar
          </Button>
        </>
      }
    >
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[10rem_10rem_1fr_2fr_10rem]">
        <Field label="Desde" name="from" type="date" value={from ?? ""} onChange={setDate("desde")} />
        <Field label="Hasta" name="to" type="date" value={to ?? ""} onChange={setDate("hasta")} />
        <Field
          label="Cancha"
          name="court"
          value={courtId ?? ""}
          onChange={(v) => set("cancha", v)}
          options={[{ value: "", label: "Todas" }, ...(courts.data?.items ?? (courtId ? [{ id: courtId, name: "", status: "A" }] : [])).map((c) => ({ value: c.id, label: `${c.id} · ${c.name}${c.status === "I" ? " (inactiva)" : ""}` }))]}
        />
        <div className="flex items-start gap-2">
          <Picked label="Cliente" name="customer" className="grow" text={customerId ? `${customerId} · ${customer.data?.name ?? ""}` : "Todos"} error={null} onOpen={() => setPicking(true)} />
          {customerId && (
            <Button className="mt-6" aria-label="Quitar cliente" onClick={() => set("cliente", "")}>
              Quitar
            </Button>
          )}
        </div>
        <Field label="Estado" name="status" value={status} onChange={(v) => set("estado", v)} options={[{ value: "", label: "Todos" }, ...Object.entries(reservationStatus).map(([value, label]) => ({ value, label }))]} />
      </div>
      <FormError error={exporting.error} />
      <List
        query={query}
        rowKey={(r) => r.id}
        empty="Ninguna reserva coincide con los filtros."
        columns={[
          { label: "Reserva", cell: (r) => r.id, right: true },
          { label: "Fecha", cell: (r) => formatDate(r.date) },
          { label: "Hora inicio", cell: (r) => r.startTime },
          { label: "Hora fin", cell: (r) => r.endTime },
          { label: "Nombre", cell: (r) => r.courtName },
          { label: "Nombre y apellido", cell: (r) => r.customerName },
          { label: "Precio acordado", cell: (r) => formatMoney(r.price), right: true },
          { label: "Saldo", cell: (r) => formatMoney(r.balance), right: true },
          { label: "Estado", cell: (r) => reservationStatus[r.status] },
          { label: "Estado de pago", cell: (r) => paymentStatus[r.paymentStatus] },
        ]}
        actions={(r) => (
          <>
            <Button kind="link" aria-label={`Detalle de la reserva ${r.id}`} onClick={() => showDetails(r.id)}>
              Detalle
            </Button>
            <Button kind="link" aria-label={`Modificar reserva ${r.id}`} onClick={() => router.push(`/reservas?numero=${r.id}${back}`)}>
              Modificar
            </Button>
            <Button
              kind="link"
              aria-label={`Cancelar reserva ${r.id}`}
              onClick={() => {
                cancel.reset();
                setCancelling(r.id);
              }}
            >
              Cancelar
            </Button>
            <Button kind="link" aria-label={`Cobrar reserva ${r.id}`} onClick={() => showPayments(r.id)}>
              Cobrar
            </Button>
          </>
        )}
      />
      {dialogs}
      {cancelling && <Confirm text="¿Cancela la reserva seleccionada?" busy={cancel.isPending} error={cancel.error} onYes={() => cancel.mutate(cancelling)} onNo={() => setCancelling(undefined)} />}
      {picking && (
        <CustomerPicker
          onClose={() => setPicking(false)}
          onPick={(c) => {
            set("cliente", String(c.id));
            setPicking(false);
          }}
        />
      )}
    </Page>
  );
}
