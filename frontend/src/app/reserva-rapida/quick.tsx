"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { CustomerForm } from "@/app/clientes/customers";
import { CourtPicker, CustomerPicker, Picked } from "@/components/pickers";
import { Button, Field, FormError, Notice, Page } from "@/components/ui";
import { api, idempotent, unwrap } from "@/lib/api";
import { paymentMethods, today } from "@/lib/format";

const blank = { startTime: "", endTime: "", contactPhone: "", price: "", deposit: "", notes: "" };
type Customer = { id: number; name: string; phone: string };

/** WRES010 */
export function QuickReservation() {
  const client = useQueryClient();
  const [form, setForm] = useState({ ...blank, date: today(), method: "1" });
  const [court, setCourt] = useState<{ id: number; name: string }>();
  const [customer, setCustomer] = useState<Customer>();
  const [open, setOpen] = useState<"court" | "customer" | "new">();
  const [message, setMessage] = useState<{ text: string; warning?: boolean; reservation?: number }>();
  const [key, setKey] = useState(() => crypto.randomUUID());

  // Como en el legado, la fecha y el medio de pago se conservan.
  const clear = () => {
    setForm((f) => ({ ...f, ...blank }));
    setCourt(undefined);
    setCustomer(undefined);
    setKey(crypto.randomUUID());
  };
  const number = (text: string) => (text === "" ? null : Number(text));
  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/reservations/quick", {
          body: { ...form, date: form.date || "0001-01-01", courtId: court?.id ?? 0, customerId: customer?.id ?? 0, price: number(form.price), deposit: number(form.deposit), method: Number(form.method) },
          headers: idempotent(key),
        }),
      ),
    onMutate: () => setMessage(undefined),
    onSuccess: (r) => {
      clear();
      setMessage({ text: `Reserva ${r.id} grabada`, reservation: r.id });
      client.invalidateQueries({ queryKey: ["customers"] });
    },
  });
  const check = useMutation({
    mutationFn: () => unwrap(api.GET("/api/v1/availability", { params: { query: { courtId: court?.id ?? 0, date: form.date || "0001-01-01", start: form.startTime, end: form.endTime } } })),
    onMutate: () => {
      setMessage(undefined);
      save.reset();
    },
    onSuccess: (a) => setMessage(a.occupied ? { text: "El horario está ocupado", warning: true } : { text: "El horario está libre" }),
  });
  const pick = (c: Customer) => {
    setCustomer(c);
    setForm((f) => ({ ...f, contactPhone: c.phone }));
    save.reset();
    setOpen(undefined);
  };
  // BR-0114: al volver de un alta cancelada queda elegido el cliente de mayor código.
  const last = useMutation({ mutationFn: () => unwrap(api.GET("/api/v1/customers/last")), onSuccess: pick });

  const field = (name: keyof typeof form) => ({
    name,
    value: form[name],
    error: save.error,
    onChange: (value: string) => {
      setForm((f) => ({ ...f, [name]: value }));
      setMessage(undefined);
    },
  });
  return (
    <Page title="Reserva rápida">
      {message && (
        <Notice kind={message.warning ? "warning" : "info"}>
          {message.text}{" "}
          {message.reservation && (
            <Link className="underline" href={`/reservas?numero=${message.reservation}`}>
              Abrir
            </Link>
          )}
        </Notice>
      )}
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <FormError error={save.error} fields={[...Object.keys(form), "courtId", "customerId"]} />
        <FormError error={check.error ?? last.error} />
        <div className="grid gap-3 rounded border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Fecha" type="date" {...field("date")} />
          <Picked label="Cancha" button="Buscar cancha" name="courtId" text={court ? `${court.id} · ${court.name}` : ""} error={save.error} onOpen={() => setOpen("court")} className="lg:col-span-3 max-w-xl" />
          <Field label="Hora desde" placeholder="HH:MM" maxLength={5} {...field("startTime")} />
          <Field label="Hora hasta" placeholder="HH:MM" maxLength={5} {...field("endTime")} />
          <div className="self-end lg:col-span-2">
            <Button onClick={() => check.mutate()} disabled={check.isPending}>
              ¿Disponible?
            </Button>
          </div>
          <Picked label="Cliente" button="Buscar cliente" name="customerId" text={customer ? `${customer.id} · ${customer.name}` : ""} error={save.error} onOpen={() => setOpen("customer")} className="sm:col-span-2" />
          <div className="sm:pt-6">
            <Button
              onClick={() => {
                setMessage(undefined);
                setOpen("new");
              }}
            >
              Nuevo cliente
            </Button>
          </div>
          <Field label="Teléfono" maxLength={20} {...field("contactPhone")} />
          <Field label="Precio" type="number" min={0} step="0.01" {...field("price")} />
          <Field label="Seña" type="number" min={0} step="0.01" {...field("deposit")} />
          <Field label="Medio de pago" options={Object.entries(paymentMethods).map(([value, label]) => ({ value, label }))} {...field("method")} />
          <Field label="Observaciones" maxLength={200} className="sm:col-span-2 lg:col-span-4" {...field("notes")} />
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button
            onClick={() => {
              clear();
              save.reset();
              setMessage(undefined);
            }}
          >
            Limpiar
          </Button>
          <Button kind="primary" type="submit" disabled={save.isPending}>
            Grabar
          </Button>
        </div>
      </form>
      {open === "court" && (
        <CourtPicker
          onClose={() => setOpen(undefined)}
          onPick={(c) => {
            setCourt(c);
            setForm((f) => ({ ...f, price: String(c.price) }));
            save.reset();
            setOpen(undefined);
          }}
        />
      )}
      {open === "customer" && (
        <CustomerPicker
          allowNew={false}
          onClose={() => {
            setCustomer(undefined); // el legado borra el cliente al abrir la búsqueda
            setOpen(undefined);
          }}
          onPick={(c) => {
            pick(c);
            setMessage(c.debt > 0 ? { text: `ATENCIÓN: el cliente debe ${c.debt.toFixed(2)}`, warning: true } : undefined);
          }}
        />
      )}
      {open === "new" && (
        <CustomerForm
          onClose={() => {
            setOpen(undefined);
            last.mutate();
          }}
          onSaved={pick}
        />
      )}
    </Page>
  );
}
