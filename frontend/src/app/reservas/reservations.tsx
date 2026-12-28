"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ChooseDate } from "@/app/calendario/day";
import { CourtPicker, CustomerPicker, Picked } from "@/components/pickers";
import { Button, Dialog, DialogActions, Field, FormError, Notice, Page, useDebounced } from "@/components/ui";
import { api, ApiError, idempotent, unwrap, type Schemas } from "@/lib/api";
import { formatDate, formatMoney, paymentMethods, paymentStatus, reservationStatus, today } from "@/lib/format";
import { returnLink, returnTo } from "@/lib/return-to";
import { openReceipt } from "./details";
import { Payments } from "./payments";

type Reservation = Schemas["ReservationDetail"];
type Input = Schemas["ReservationInput"];
type Preset = { date: string; courtId: string; startTime: string };

/**
 * La dirección define qué se muestra: ?numero=123 abre una reserva; sin número es un alta,
 * que puede traer ?fecha=AAAA-MM-DD&cancha=2&hora=18:00 (BR-0095, desde el calendario).
 */
export function Reservations() {
  const router = useRouter();
  const params = useSearchParams();
  const id = Number(params.get("numero")) || undefined;
  const preset: Preset = { date: params.get("fecha") ?? "", courtId: params.get("cancha") ?? "", startTime: params.get("hora") ?? "" };
  const origin = returnLink(params.get("volver"));
  const back = origin ? returnTo(origin.href) : "";
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState<{ id: number; warnings: string[] }>();
  const [round, setRound] = useState(0); // reinicia el alta aunque la dirección no cambie

  return (
    <Page
      title={id ? `Reserva ${id}` : "Nueva reserva"}
      actions={
        <>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (Number(search) > 0) router.push(`/reservas?numero=${Number(search)}`);
            }}
          >
            <input aria-label="Número de reserva" placeholder="Número de reserva" inputMode="numeric" value={search} onChange={(e) => setSearch(e.target.value)} className="w-44 rounded border border-slate-300 bg-white px-2 py-1.5" />
            <Button type="submit">Abrir</Button>
          </form>
          <Button
            kind="primary"
            onClick={() => {
              setNotice(undefined);
              setRound((r) => r + 1);
              router.push("/reservas");
            }}
          >
            Nueva reserva
          </Button>
        </>
      }
    >
      {origin && (
        <Link href={origin.href} className="mb-3 inline-block text-emerald-800 underline">
          {origin.label}
        </Link>
      )}
      {notice && notice.id === id && (
        <>
          <Notice kind="info">Se grabó la reserva {id}</Notice>
          {notice.warnings.map((w) => (
            <Notice key={w} kind="warning">
              {w}
            </Notice>
          ))}
        </>
      )}
      {id ? (
        <EditReservation key={id} id={id} onSaving={() => setNotice(undefined)} onSaved={(r, warnings) => setNotice({ id: r.id, warnings })} />
      ) : (
        <NewReservation
          key={`${round}-${params}`}
          preset={preset}
          onSaved={(r, warnings) => {
            setNotice({ id: r.id, warnings });
            router.push(`/reservas?numero=${r.id}${back}`);
          }}
        />
      )}
    </Page>
  );
}

type OnSaved = (reservation: Reservation, warnings: string[]) => void;

function EditReservation({ id, onSaving, onSaved }: { id: number; onSaving: () => void; onSaved: OnSaved }) {
  const client = useQueryClient();
  const { data, error } = useQuery({
    queryKey: ["reservation", id],
    queryFn: ({ signal }) => unwrap(api.GET("/api/v1/reservations/{id}", { params: { path: { id } }, signal })),
    gcTime: 0,
    staleTime: Infinity,
  });
  if (error) return <Notice kind="error">{error.message}</Notice>;
  if (!data) return <p>Cargando…</p>;
  return (
    <ReservationForm
      key={data.version}
      reservation={data}
      onSaving={onSaving}
      onReload={() => client.invalidateQueries({ queryKey: ["reservation", id] })}
      onSaved={(r, warnings) => {
        client.setQueryData(["reservation", id], r);
        onSaved(r, warnings);
      }}
    />
  );
}

function NewReservation({ preset, onSaved }: { preset: Preset; onSaved: OnSaved }) {
  const courtId = Number(preset.courtId) || undefined;
  const court = useQuery({
    queryKey: ["court", courtId],
    queryFn: ({ signal }) => unwrap(api.GET("/api/v1/courts/{id}", { params: { path: { id: courtId! } }, signal })),
    enabled: courtId !== undefined,
    gcTime: 0,
  });
  if (court.error) return <Notice kind="error">{court.error.message}</Notice>;
  if (courtId && !court.data) return <p>Cargando…</p>;
  return <ReservationForm preset={preset} presetCourt={court.data} onSaved={onSaved} />;
}

type PaymentRow = { key: string; line: number | null; date: string; amount: string; method: string; notes: string; voided: boolean; createdBy: string; voidedOn: string | null };
type Court = { id: number; name: string; price: number };

const fields = ["date", "courtId", "startTime", "endTime", "customerId", "contactPhone", "price", "status", "cancelReason", "notes"];

function ReservationForm({ reservation: r, preset, presetCourt, onSaving, onSaved, onReload }: { reservation?: Reservation; preset?: Preset; presetCourt?: Court; onSaving?: () => void; onSaved: OnSaved; onReload?: () => void }) {
  const [initial] = useState({
    date: r?.date ?? (preset?.date || today()),
    startTime: r?.startTime ?? preset?.startTime ?? "",
    endTime: r?.endTime ?? "",
    contactPhone: r?.contactPhone ?? "",
    price: String(r?.price ?? presetCourt?.price ?? ""),
    status: r?.status ?? "R",
    cancelReason: r?.cancelReason ?? "",
    notes: r?.notes ?? "",
  });
  const [form, setForm] = useState(initial);
  const [court, setCourt] = useState<Court | undefined>(r ? { id: r.courtId, name: r.courtName, price: r.courtPrice } : presetCourt);
  const [customer, setCustomer] = useState(r ? { id: r.customerId, name: r.customerName, phone: r.customerPhone } : undefined);
  const [payments, setPayments] = useState<PaymentRow[]>(() =>
    (r?.payments ?? []).map((p) => ({ key: String(p.line), line: p.line, date: p.date, amount: String(p.amount), method: String(p.method), notes: p.notes, voided: p.voided, createdBy: p.createdBy, voidedOn: p.voidedOn })),
  );
  const [key] = useState(() => crypto.randomUUID());
  const [open, setOpen] = useState<"court" | "customer" | "cancel" | "payments" | "calendar">();

  // Solo se envían los pagos nuevos o modificados; los errores vuelven con esa posición.
  const sent = payments.filter((p) => {
    const old = r?.payments.find((o) => o.line === p.line);
    return !old || old.date !== p.date || old.amount !== Number(p.amount) || String(old.method) !== p.method || old.notes !== p.notes;
  });
  const [chosenDate, setChosenDate] = useState<string>();
  const changed = sent.length > 0 || court?.id !== r?.courtId || customer?.id !== r?.customerId || JSON.stringify(form) !== JSON.stringify(initial);
  const cancelled = r?.status === "C";
  const save = useMutation({
    mutationFn: (cancelReason: string) => {
      const body: Input = {
        ...form,
        date: form.date || "0001-01-01", // vacía: la API responde «Falta la fecha» en el campo
        cancelReason,
        courtId: court?.id ?? 0,
        customerId: customer?.id ?? 0,
        price: form.price === "" ? null : Number(form.price),
        payments: sent.map((p) => ({ line: p.line, date: p.date || null, amount: Number(p.amount), method: Number(p.method), notes: p.notes })),
      };
      return unwrap(
        r
          ? api.PUT("/api/v1/reservations/{id}", { params: { path: { id: r.id } }, body: { reservation: body, version: r.version } })
          : api.POST("/api/v1/reservations", { body, headers: idempotent(key) }),
      );
    },
    onMutate: onSaving,
    onSuccess: (saved) => onSaved(saved.reservation, saved.warnings),
    onError: () => setOpen(undefined),
  });
  const set = (name: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [name]: value }));
  const field = (name: keyof typeof form) => ({ name, value: form[name], onChange: set(name), error: save.error, disabled: cancelled });
  const setPayment = (rowKey: string, change: Partial<PaymentRow>) => setPayments((rows) => rows.map((p) => (p.key === rowKey ? { ...p, ...change } : p)));
  const paid = r?.paid ?? 0;
  const conflict = save.error instanceof ApiError && save.error.status === 409 && onReload;

  // Los diálogos van fuera del formulario: si no, confirmar en ellos también enviaría la reserva.
  return (
    <>
      <form
        noValidate
        className="grid gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (r && form.status === "C" && !cancelled) setOpen("cancel");
          else save.mutate(form.cancelReason);
        }}
      >
        <div className="empty:hidden">
          {cancelled && <Notice kind="warning">Reserva cancelada: {r.cancelReason}. No se puede modificar.</Notice>}
          <FormError error={save.error} fields={[...fields, ...sent.flatMap((_, i) => ["amount", "method", "date", "notes"].map((n) => `payments[${i}].${n}`))]} />
          {chosenDate && chosenDate !== form.date && <Notice kind="info">Eligió el {formatDate(chosenDate)}. Cambie la fecha de la reserva y verifique el horario</Notice>}
          {conflict && <Button onClick={onReload}>Volver a abrir con los datos actuales</Button>}
        </div>

        <section className="grid gap-3 rounded border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Fecha" type="date" {...field("date")} />
          <Field label="Hora inicio" placeholder="HH:MM" maxLength={5} {...field("startTime")} />
          <Field label="Hora fin" placeholder="HH:MM" maxLength={5} {...field("endTime")} />
          <Field label="Estado" options={Object.entries(reservationStatus).map(([value, label]) => ({ value, label }))} {...field("status")} />
          <Picked label="Cancha" name="courtId" text={court ? `${court.id} · ${court.name}` : ""} error={save.error} disabled={cancelled} onOpen={() => setOpen("court")} />
          <Picked label="Cliente" name="customerId" text={customer ? `${customer.name} · ${customer.phone}` : ""} error={save.error} disabled={cancelled} onOpen={() => setOpen("customer")} />
          <Field label="Teléfono de contacto" maxLength={20} {...field("contactPhone")} />
          <Field label="Precio acordado" type="number" min={0} step="0.01" {...field("price")} />
          <Field label="Observaciones" maxLength={200} className="sm:col-span-2 lg:col-span-4" {...field("notes")} />
          <div className="sm:col-span-2 lg:col-span-4">{court && !cancelled && form.status !== "C" && <SlotCheck reservationId={r?.id} courtId={court.id} date={form.date} start={form.startTime} end={form.endTime} />}</div>
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Pagos</h2>
            <Button
              disabled={cancelled}
              onClick={() => setPayments((rows) => [...rows, { key: crypto.randomUUID(), line: null, date: today(), amount: "", method: "1", notes: "", voided: false, createdBy: "", voidedOn: null }])}
            >
              Agregar pago
            </Button>
          </div>
          {payments.length === 0 && <p className="text-slate-600">Sin pagos.</p>}
          <ul className="grid gap-2">
            {payments.map((p) => {
              const at = sent.indexOf(p);
              const cell = (name: "date" | "amount" | "method" | "notes") => ({ name: `payments[${at}].${name}`, value: p[name], onChange: (value: string) => setPayment(p.key, { [name]: value }), error: save.error, disabled: cancelled });
              return (
                <li key={p.key} aria-label={p.line ? `Pago ${p.line}` : "Pago nuevo"} className={`grid items-start gap-3 rounded border border-slate-200 p-3 sm:grid-cols-[4rem_1fr_1fr_1fr_2fr_7rem] ${p.voided ? "bg-slate-100" : "bg-white"}`}>
                  <div>
                    <p className="mb-1 text-sm font-medium">Pago</p>
                    <p className="py-1.5">{p.line ?? "Nuevo"}</p>
                  </div>
                  <Field label="Fecha" type="date" {...cell("date")} />
                  <Field label="Importe" type="number" min={0} step="0.01" {...cell("amount")} />
                  <Field label="Medio" options={Object.entries(paymentMethods).map(([value, label]) => ({ value, label }))} {...cell("method")} />
                  <Field label="Observaciones" maxLength={100} {...cell("notes")} />
                  <div className="text-sm sm:pt-7">
                    {p.line === null ? (
                      <Button kind="link" onClick={() => setPayments((rows) => rows.filter((x) => x.key !== p.key))}>
                        Quitar
                      </Button>
                    ) : p.voided ? (
                      `Anulado ${formatDate(p.voidedOn)}`
                    ) : (
                      p.createdBy
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          {(
            [
              ["Pagado", formatMoney(paid)],
              ["Saldo", formatMoney(cancelled ? r.balance : Number(form.price) - paid)],
              ["Estado de pago", paymentStatus[r?.paymentStatus ?? "N"]],
              ...(r ? ([["Usuario", r.createdBy], ["Fecha de alta", formatDate(r.createdOn)], ["Hora de alta", r.createdAtTime], ["Marca de proceso", r.flag]] as const) : []),
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dt className="text-slate-600">{label}</dt>
              <dd className="font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={() => setOpen("calendar")}>
            Disponibilidad
          </Button>
          <Button disabled={!r || changed || save.isPending} title={!r || changed ? "Primero confirme la reserva" : undefined} onClick={() => setOpen("payments")}>
            Cobrar
          </Button>
          <Button disabled={!r} title={r ? undefined : "Primero confirme la reserva"} onClick={() => r && openReceipt(r.id)}>
            Comprobante
          </Button>
          <Button kind="primary" type="submit" disabled={cancelled || save.isPending}>
            Confirmar
          </Button>
        </div>

      </form>
      {open === "court" && (
        <CourtPicker
          onClose={() => setOpen(undefined)}
          onPick={(c) => {
            setCourt(c);
            save.reset(); // los mensajes eran de los datos anteriores
            // El precio se copia de la cancha al crear, si todavía no se cargó otro (BR-0097).
            if (!r && (form.price === "" || Number(form.price) === 0 || Number(form.price) === court?.price)) set("price")(String(c.price));
            setOpen(undefined);
          }}
        />
      )}
      {open === "customer" && (
        <CustomerPicker
          onClose={() => setOpen(undefined)}
          onPick={(c) => {
            setCustomer(c);
            save.reset();
            setOpen(undefined);
          }}
        />
      )}
      {open === "calendar" && (
        <ChooseDate
          initial={form.date || today()}
          onChoose={(date) => {
            setChosenDate(date); // BR-0020: se avisa; la fecha la cambia el usuario
            setOpen(undefined);
          }}
        />
      )}
      {open === "payments" && r && (
        <Payments
          reservationId={r.id}
          onClose={() => {
            setOpen(undefined);
            onReload?.(); // recién al cerrar: recargar la ficha cerraría esta ventana
          }}
        />
      )}
      {open === "cancel" && r && <CancelReason id={r.id} busy={save.isPending} onClose={() => setOpen(undefined)} onAccept={(reason) => save.mutate(reason)} />}
    </>
  );
}

const time = /^\d{2}:\d{2}$/;

/** Aviso mientras se completa; al grabar, la API vuelve a controlar. */
function SlotCheck({ reservationId, courtId, date, start, end }: { reservationId?: number; courtId: number; date: string; start: string; end: string }) {
  const slot = useDebounced(`${date}|${start}|${end}`);
  const [d, s, e] = slot.split("|");
  const { data } = useQuery({
    queryKey: ["availability", reservationId, courtId, slot],
    queryFn: ({ signal }) => unwrap(api.GET("/api/v1/availability", { params: { query: { courtId, date: d, start: s, end: e, reservationId } }, signal })),
    enabled: d !== "" && time.test(s) && time.test(e) && e > s,
    gcTime: 0,
  });
  if (!data) return null;
  if (data.occupied) return <p className="text-amber-800">El horario está ocupado por otra reserva</p>;
  if (data.blocked) return <p className="text-amber-800">La cancha está bloqueada en ese horario</p>;
  return <p className="text-emerald-800">Horario disponible</p>;
}

/** WRES090 */
function CancelReason({ id, busy, onAccept, onClose }: { id: number; busy: boolean; onAccept: (reason: string) => void; onClose: () => void }) {
  const [reason, setReason] = useState("");
  return (
    <Dialog title={`Cancelación de la reserva ${id}`} onClose={onClose}>
      <Field label="Motivo de cancelación" name="reason" maxLength={100} autoFocus value={reason} onChange={setReason} />
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          Volver
        </Button>
        <Button kind="primary" disabled={busy} onClick={() => onAccept(reason)}>
          Aceptar
        </Button>
      </DialogActions>
    </Dialog>
  );
}
