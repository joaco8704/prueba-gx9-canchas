"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Confirm, Dialog, DialogActions, Field, FormError, Notice } from "@/components/ui";
import { api, idempotent, unwrap, type Schemas } from "@/lib/api";
import { formatDate, formatMoney, paymentMethods, today } from "@/lib/format";

type Pending = { amount: number; method: number; notes: string };

/** WPAG010. Los pagos agregados viven en la pantalla hasta confirmarlos; anular graba también los pendientes (BR-0083). */
export function Payments({ reservationId: id, onClose }: { reservationId: number; onClose: () => void }) {
  const { data, error } = useQuery({
    queryKey: ["payments", id],
    queryFn: ({ signal }) => unwrap(api.GET("/api/v1/reservations/{id}/payments", { params: { path: { id } }, signal })),
    gcTime: 0,
    staleTime: Infinity,
  });
  if (data) return <PaymentsForm data={data} onClose={onClose} />;
  return (
    <Dialog title={`Pagos de la reserva ${id}`} onClose={onClose} wide>
      {error ? <Notice kind="error">{error.message}</Notice> : <p>Cargando…</p>}
      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
}

function PaymentsForm({ data, onClose }: { data: Schemas["ReservationPayments"]; onClose: () => void }) {
  const id = data.reservationId;
  const client = useQueryClient();
  const [pending, setPending] = useState<Pending[]>([]);
  const [form, setForm] = useState({ amount: "", method: "1", notes: "" });
  const [message, setMessage] = useState<{ kind: "info" | "warning" | "error"; text: string }>();
  const [voiding, setVoiding] = useState<number>();
  const [closing, setClosing] = useState(false);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const lastLine = data.payments.at(-1)?.line ?? 0;
  const paid = data.paid + pending.reduce((sum, p) => sum + p.amount, 0);
  const balance = pending.length === 0 ? data.balance : data.price - paid;

  const saved = (result: Schemas["ReservationPayments"]) => {
    client.setQueryData(["payments", id], result);
    client.invalidateQueries({ queryKey: ["customers"] });
    setPending([]);
    setVoiding(undefined);
    setKey(crypto.randomUUID());
  };
  const confirm = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/reservations/{id}/payments", { params: { path: { id } }, body: { payments: pending }, headers: idempotent(key) })),
    onSuccess: saved,
  });
  const cancel = useMutation({
    mutationFn: (line: number) => unwrap(api.POST("/api/v1/reservations/{id}/payments/{line}/void", { params: { path: { id, line } }, body: { pending, lastLine }, headers: idempotent(key) })),
    onSuccess: saved,
  });
  const busy = confirm.isPending || cancel.isPending;

  const add = () => {
    const amount = Number(form.amount);
    if (!(amount > 0)) return setMessage({ kind: "error", text: "El importe debe ser mayor a cero" });
    setMessage(amount > balance ? { kind: "warning", text: "Atención: el pago supera el saldo" } : undefined);
    setPending((p) => [...p, { amount, method: Number(form.method), notes: form.notes }]);
    setForm((f) => ({ ...f, amount: "", notes: "" }));
    setKey(crypto.randomUUID()); // es otro lote
    confirm.reset();
  };
  const close = () => (pending.length > 0 ? setClosing(true) : onClose());
  const field = (name: keyof typeof form) => ({ name, value: form[name], onChange: (value: string) => setForm((f) => ({ ...f, [name]: value })) });
  const rows = [
    ...data.payments.map((p) => ({ ...p, pending: false })),
    ...pending.map((p, i) => ({ ...p, line: lastLine + i + 1, date: today(), voided: false, createdBy: "", pending: true })),
  ];

  return (
    <Dialog title={`Pagos de la reserva ${id}`} onClose={close} wide>
      <dl className="mb-4 flex gap-8 text-sm">
        {[["Precio", data.price] as const, ["Pagado", paid] as const, ["Saldo", balance] as const].map(([label, value]) => (
          <div key={label}>
            <dt className="text-slate-600">{label}</dt>
            <dd className="text-base font-semibold tabular-nums">{formatMoney(value)}</dd>
          </div>
        ))}
      </dl>
      {message && <Notice kind={message.kind}>{message.text}</Notice>}
      <FormError error={confirm.error} />
      <form
        noValidate
        className="mb-4 grid items-end gap-3 sm:grid-cols-[1fr_1fr_2fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <Field label="Importe" type="number" min={0} step="0.01" autoFocus {...field("amount")} />
        <Field label="Medio" options={Object.entries(paymentMethods).map(([value, label]) => ({ value, label }))} {...field("method")} />
        <Field label="Observaciones" maxLength={100} {...field("notes")} />
        <Button type="submit" disabled={busy}>
          Agregar pago
        </Button>
      </form>
      <div className="overflow-x-auto rounded border border-slate-200">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-left">
            <tr>
              {["Pago", "Fecha", "Importe", "Medio", "Observaciones", "Anulado", "Usuario"].map((h) => (
                <th key={h} scope="col" className={`px-3 py-2 font-semibold ${h === "Importe" ? "text-right" : ""}`}>
                  {h}
                </th>
              ))}
              <th scope="col" className="px-3 py-2">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.line} className={`border-t border-slate-200 ${p.pending ? "bg-amber-50" : ""}`}>
                <td className="px-3 py-2">{p.line}</td>
                <td className="px-3 py-2">{formatDate(p.date)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatMoney(p.amount)}</td>
                <td className="px-3 py-2">{paymentMethods[p.method]}</td>
                <td className="px-3 py-2">{p.notes}</td>
                <td className="px-3 py-2">{p.voided ? "Sí" : "No"}</td>
                <td className="px-3 py-2">{p.pending ? "Sin confirmar" : p.createdBy}</td>
                <td className="px-3 py-2 text-right">
                  <Button
                    kind="link"
                    aria-label={`Anular pago ${p.line}`}
                    disabled={busy}
                    onClick={() => {
                      cancel.reset();
                      setMessage(undefined);
                      setVoiding(p.line);
                    }}
                  >
                    Anular pago
                  </Button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-slate-600">
                  Sin pagos.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <DialogActions>
        <Button
          disabled={busy || pending.length === 0}
          onClick={() => {
            setPending([]);
            setMessage(undefined);
            confirm.reset();
          }}
        >
          Descartar
        </Button>
        <Button kind="primary" disabled={busy || pending.length === 0} onClick={() => confirm.mutate(undefined, { onSuccess: () => setMessage({ kind: "info", text: "Pagos confirmados" }) })}>
          Confirmar
        </Button>
        <Button disabled={busy} onClick={close}>
          Cerrar
        </Button>
      </DialogActions>
      {voiding !== undefined && (
        <Confirm
          text={`¿Anula el pago seleccionado?${pending.length > 0 ? " También se graban los pagos sin confirmar." : ""}`}
          busy={busy}
          error={cancel.error}
          onYes={() => cancel.mutate(voiding)}
          onNo={() => setVoiding(undefined)}
        />
      )}
      {closing && (
        // Escape vuelve a los pagos: no debe perder lo cargado.
        <Dialog title="Confirmar" onClose={() => setClosing(false)}>
          <p>Hay cambios sin confirmar. ¿Los confirma?</p>
          <FormError error={confirm.error} />
          <DialogActions>
            <Button disabled={busy} onClick={onClose}>
              No
            </Button>
            <Button kind="primary" disabled={busy} autoFocus onClick={() => confirm.mutate(undefined, { onSuccess: onClose })}>
              Sí
            </Button>
          </DialogActions>
        </Dialog>
      )}
    </Dialog>
  );
}
