"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { CourtPicker, CustomerPicker, Picked } from "@/components/pickers";
import { Button, Field, FormError, Notice, Page } from "@/components/ui";
import { api, idempotent, unwrap, type Schemas } from "@/lib/api";
import { formatDate, formatMoney, paymentMethods, today } from "@/lib/format";

/** WRES101 a WRES104. Salir de la pantalla descarta lo cargado, como cerrar las ventanas del legado. */
export function ReservationWizard() {
  const [round, setRound] = useState(0);
  // Next conserva las páginas visitadas: al ocultarse, el asistente vuelve a empezar.
  useEffect(() => () => setRound((r) => r + 1), []);
  return <Steps key={round} />;
}

type Court = { id: number; name: string };

function Steps() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [open, setOpen] = useState<"court" | "customer">();
  const [message, setMessage] = useState("");
  const [date, setDate] = useState(today);
  const [court, setCourt] = useState<Court>();
  const [time, setTime] = useState("");
  const [duration, setDuration] = useState("60");
  const [customer, setCustomer] = useState<{ id: number; name: string }>();
  const [money, setMoney] = useState({ price: "", deposit: "", method: "1" });
  const [key, setKey] = useState(() => crypto.randomUUID());

  const slots = useQuery({
    queryKey: ["wizard-slots", court?.id, date],
    queryFn: ({ signal }) => unwrap(api.GET("/api/v1/reservations/wizard/slots", { params: { query: { courtId: court!.id, date } }, signal })),
    enabled: step === 2,
    gcTime: 0,
  });
  const suggested = useMutation({
    mutationFn: () => unwrap(api.GET("/api/v1/reservations/wizard/price", { params: { query: { courtId: court!.id } } })),
    onSuccess: (p) => {
      setMoney({ price: String(p.price), deposit: String(p.deposit), method: "1" });
      setStep(3);
    },
  });
  const input: Schemas["WizardInput"] = {
    date,
    courtId: court?.id ?? 0,
    startTime: time,
    durationMinutes: Math.trunc(Number(duration)),
    customerId: customer?.id ?? 0,
    price: Number(money.price),
    deposit: Number(money.deposit),
    method: Number(money.method),
  };
  const prepare = useMutation({ mutationFn: () => unwrap(api.POST("/api/v1/reservations/wizard/prepare", { body: input, headers: idempotent(key) })), onSuccess: () => setStep(4) });
  const summary = prepare.data;
  const confirm = useMutation({
    mutationFn: (id: number) => unwrap(api.POST("/api/v1/reservations/wizard/confirm", { body: { id, reservation: input }, headers: idempotent(`asistente-${id}`) })),
    onSuccess: () => setStep(5),
  });

  // En el legado «Anterior» cierra todo el asistente: el paso previo termina apenas vuelve del siguiente.
  const leave = () => router.push("/");
  const next = () => {
    setMessage("");
    if (step === 1) {
      if (!court || !date || date < today()) return setMessage("Elija una cancha y una fecha valida"); // BR-0139
      setStep(2);
    } else if (step === 2) {
      if (!customer || !slots.data?.some((s) => s.time === time && s.free)) return setMessage("Elija un turno libre y un cliente"); // BR-0140
      suggested.mutate();
    } else if (step === 3) prepare.mutate();
    else if (step === 4 && summary) confirm.mutate(summary.id);
  };
  const busy = suggested.isPending || prepare.isPending || confirm.isPending;
  const amount = (name: keyof typeof money) => ({ name, value: money[name], error: prepare.error, onChange: (value: string) => setMoney((m) => ({ ...m, [name]: value })) });

  if (step === 5 && summary)
    return (
      <Page title="Asistente de reserva">
        <Notice kind="info">Reserva {summary.id} confirmada</Notice>
        <div className="flex gap-4">
          <Link className="text-emerald-800 underline" href={`/reservas?numero=${summary.id}`}>
            Abrir la reserva
          </Link>
          <Link className="text-emerald-800 underline" href="/">
            Ir al inicio
          </Link>
        </div>
      </Page>
    );
  return (
    <Page title={`Asistente de reserva - Paso ${step} de 4`}>
      {message && <Notice kind="warning">{message}</Notice>}
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) next();
        }}
      >
        <div className="grid max-w-3xl gap-4 rounded border border-slate-200 bg-white p-4">
          {step === 1 && (
            <>
              <Field label="Fecha" name="date" type="date" className="max-w-48" value={date} onChange={setDate} />
              <Picked label="Cancha" button="Buscar cancha" name="courtId" text={court ? `${court.id} · ${court.name}` : ""} error={null} onOpen={() => setOpen("court")} />
              <Actions>
                <Button onClick={leave}>Cerrar</Button>
              </Actions>
            </>
          )}
          {step === 2 && (
            <>
              <p>
                {formatDate(date)} · {court?.name}
              </p>
              <FormError error={slots.error ?? suggested.error} />
              <Picked label="Cliente" button="Buscar cliente" name="customerId" text={customer ? `${customer.id} · ${customer.name}` : ""} error={null} onOpen={() => setOpen("customer")} />
              <Field label="Duración (min)" name="durationMinutes" type="number" min={0} className="max-w-48" value={duration} onChange={setDuration} />
              <fieldset>
                <legend className="mb-1 text-sm font-medium">Turnos del día</legend>
                {slots.isPending && <p>Cargando…</p>}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {slots.data?.map((s) => (
                    <label key={s.time} className={`flex items-center gap-2 rounded border px-3 py-2 has-checked:border-emerald-700 has-checked:ring-1 has-checked:ring-emerald-700 ${s.free ? "border-slate-300" : "border-slate-200 bg-slate-100 text-slate-600"}`}>
                      <input type="radio" name="time" value={s.time} checked={time === s.time} onChange={() => {
                          setTime(s.time);
                          setMessage("");
                        }} />
                      {s.time} {s.free ? "Libre" : "Ocupado"}
                    </label>
                  ))}
                </div>
              </fieldset>
              <Actions>
                <Button onClick={leave}>{"< Anterior"}</Button>
              </Actions>
            </>
          )}
          {step === 3 && (
            <>
              <p>
                {formatDate(date)} · {time} · {court?.name} · {customer?.name}
              </p>
              <FormError error={prepare.error} fields={["price", "deposit", "method"]} />
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Precio" type="number" min={0} step="0.01" {...amount("price")} />
                <Field label="Seña" type="number" min={0} step="0.01" {...amount("deposit")} />
                <Field label="Medio de pago" options={Object.entries(paymentMethods).map(([value, label]) => ({ value, label }))} {...amount("method")} />
              </div>
              <Actions busy={busy}>
                <Button onClick={leave}>{"< Anterior"}</Button>
              </Actions>
            </>
          )}
          {step === 4 && summary && (
            <>
              <FormError error={confirm.error} />
              <dl className="grid gap-3 sm:grid-cols-2">
                {[
                  ["Reserva", summary.id],
                  ["Detalle", `${formatDate(summary.date)} ${summary.startTime} a ${summary.endTime} ${summary.courtName}`],
                  ["Cliente", summary.customerName],
                  ["Saldo", formatMoney(summary.balance)],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-sm text-slate-600">{label}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-sm text-slate-600">La reserva todavía no está grabada.</p>
              <Actions busy={busy} label="Confirmar">
                <Button
                  disabled={busy}
                  onClick={() => {
                    // BR-0144: el número se pierde; al avanzar otra vez se toma uno nuevo.
                    confirm.reset();
                    prepare.reset();
                    setKey(crypto.randomUUID());
                    setStep(3);
                  }}
                >
                  {"< Volver"}
                </Button>
              </Actions>
            </>
          )}
        </div>
      </form>
      {open === "court" && (
        <CourtPicker
          onClose={() => setOpen(undefined)}
          onPick={(c) => {
            setCourt(c);
            setMessage("");
            setOpen(undefined);
          }}
        />
      )}
      {open === "customer" && (
        <CustomerPicker
          onClose={() => setOpen(undefined)}
          onPick={(c) => {
            setCustomer(c);
            setMessage("");
            setOpen(undefined);
          }}
        />
      )}
    </Page>
  );
}

function Actions({ children, busy, label = "Siguiente >" }: { children: ReactNode; busy?: boolean; label?: string }) {
  return (
    <div className="flex justify-end gap-2">
      {children}
      <Button kind="primary" type="submit" disabled={busy}>
        {label}
      </Button>
    </div>
  );
}
