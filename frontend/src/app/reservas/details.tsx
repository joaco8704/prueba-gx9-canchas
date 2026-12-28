"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Confirm, Dialog, DialogActions, FormError, Notice } from "@/components/ui";
import { api, idempotent, unwrap } from "@/lib/api";
import { formatDate, formatMoney, reservationStatus } from "@/lib/format";
import { Payments } from "./payments";

export const openReceipt = (id: number) => window.open(`/comprobante?numero=${id}`, "_blank", "noopener");

/**
 * WRES020. En el legado cancelar vuelve a la pantalla que abrió el detalle y esa pone el motivo (BR-0115):
 * por eso el motivo lo recibe de afuera. Sin motivo, la pantalla que lo abrió ignora el pedido: solo se cierra (BR-0118).
 */
export function ReservationDetails({ id, cancelReason, back = "", onChange, onClose }: { id: number; cancelReason?: string; back?: string; onChange: () => void; onClose: () => void }) {
  const router = useRouter();
  const { data: r, error, refetch } = useQuery({
    queryKey: ["reservation-details", id],
    queryFn: ({ signal }) => unwrap(api.GET("/api/v1/reservations/{id}", { params: { path: { id } }, signal })),
    gcTime: 0,
  });
  const [open, setOpen] = useState<"payments" | "cancel">();
  const [message, setMessage] = useState("");
  const [key] = useState(() => crypto.randomUUID());
  const cancel = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/reservations/{id}/cancel", { params: { path: { id } }, body: { reason: cancelReason ?? null } })),
    onSuccess: onClose,
  });
  const weekly = useMutation({ mutationFn: () => unwrap(api.POST("/api/v1/reservations/{id}/weekly", { params: { path: { id } }, headers: idempotent(key) })), onSuccess: onChange });

  if (weekly.data) {
    const { generated, occupied } = weekly.data;
    const last = generated.at(-1);
    return (
      <Dialog title="Turno fijo semanal" onClose={onClose}>
        {occupied.map((d) => (
          <Notice key={d} kind="warning">
            El {formatDate(d)} ya está ocupado, no se generó el turno
          </Notice>
        ))}
        {generated.length > 0 && (
          <ul className="list-disc pl-5">
            {generated.map((g) => (
              <li key={g.id}>
                Reserva {g.id}: {formatDate(g.date)}
              </li>
            ))}
          </ul>
        )}
        <DialogActions>
          <Button onClick={onClose}>Cerrar</Button>
          {last && (
            <Button
              kind="primary"
              autoFocus
              onClick={() => {
                onClose(); // si no, el aviso reaparece al volver
                router.push(`/reservas?numero=${last.id}${back}`);
              }}
            >
              Revisar la última
            </Button>
          )}
        </DialogActions>
      </Dialog>
    );
  }
  return (
    <Dialog title={`Reserva ${id}`} onClose={onClose}>
      {error && <Notice kind="error">{error.message}</Notice>}
      {!r && !error && <p>Cargando…</p>}
      {message && <Notice kind="warning">{message}</Notice>}
      <FormError error={weekly.error} />
      {r && (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          {[
            ["Reserva", r.id],
            ["Fecha", formatDate(r.date)],
            ["Cancha", r.courtName],
            ["Horario", `${r.startTime} a ${r.endTime}`],
            ["Cliente", r.customerName],
            ["Teléfono", r.contactPhone],
            ["Precio", formatMoney(r.price)],
            ["Pagado", formatMoney(r.paid)],
            ["Saldo", formatMoney(r.balance)],
            ["Estado", reservationStatus[r.status]],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-slate-600">{label}</dt>
              <dd className="font-medium">{value || "—"}</dd>
            </div>
          ))}
        </dl>
      )}
      <DialogActions>
        <Button disabled={!r} onClick={() => setOpen("payments")}>
          Cobrar
        </Button>
        <Button disabled={!r} onClick={() => router.push(`/reservas?numero=${id}${back}`)}>
          Modificar
        </Button>
        <Button disabled={!r || weekly.isPending} onClick={() => weekly.mutate()}>
          Turno fijo semanal
        </Button>
        <Button disabled={!r} onClick={() => openReceipt(id)}>
          Comprobante
        </Button>
        <Button disabled={!r} onClick={() => (r?.status === "C" ? setMessage("La reserva ya está cancelada") : cancelReason ? setOpen("cancel") : onClose())}>
          Cancelar reserva
        </Button>
        <Button autoFocus onClick={onClose}>
          Cerrar
        </Button>
      </DialogActions>
      {open === "payments" && (
        <Payments
          reservationId={id}
          onClose={() => {
            setOpen(undefined);
            refetch();
            onChange();
          }}
        />
      )}
      {open === "cancel" && <Confirm text={`¿Cancela la reserva ${id}?`} busy={cancel.isPending} error={cancel.error} onYes={() => cancel.mutate()} onNo={() => setOpen(undefined)} />}
    </Dialog>
  );
}
