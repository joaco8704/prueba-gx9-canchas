"use client";

import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { Button, Confirm, Dialog, DialogActions, Field, FormError, List, Notice, Page, useDebounced } from "@/components/ui";
import { api, idempotent, unwrap, type Schemas } from "@/lib/api";
import { useMenuAction } from "@/lib/use-menu-action";
import { formatDate, formatMoney, reservationStatus } from "@/lib/format";
import { ImportCustomers } from "./import";

type Customer = Schemas["CustomerDetail"];
type Row = Schemas["CustomerRow"];
type Open = { kind: "new" | "import" } | { kind: "edit" | "delete" | "history"; row: Pick<Row, "id" | "name"> };

export function Customers() {
  const client = useQueryClient();
  const [name, setName] = useState("");
  const search = useDebounced(name.trim());
  const fromMenu = useMenuAction("importar");
  const [chosen, setChosen] = useState<Open>();
  const open = chosen ?? (fromMenu.active ? ({ kind: "import" } as const) : undefined);
  const [message, setMessage] = useState("");
  const query = useInfiniteQuery({
    queryKey: ["customers", search],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/customers", { params: { query: { name: search || undefined, cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
  const refresh = () => client.invalidateQueries({ queryKey: ["customers"] });
  const close = () => {
    setChosen(undefined);
    fromMenu.clear();
  };
  const done = (text: string) => {
    close();
    setMessage(text);
    refresh();
  };
  const recalculate = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/customers/recalculate-debt")),
    onSuccess: (r) => done(`Se recalculó la deuda de ${r.customers} clientes`),
  });
  const show = (what: Open) => {
    setMessage("");
    setChosen(what);
  };

  return (
    <Page
      title="Clientes"
      actions={
        <>
          <Button onClick={() => recalculate.mutate()} disabled={recalculate.isPending}>
            Recalcular deudas
          </Button>
          <Button onClick={() => show({ kind: "import" })}>Importar clientes</Button>
          <Button kind="primary" onClick={() => show({ kind: "new" })}>
            Nuevo
          </Button>
        </>
      }
    >
      <Field label="Nombre" name="filter" type="search" className="mb-4 max-w-sm" value={name} onChange={setName} />
      {message && <Notice kind="info">{message}</Notice>}
      <FormError error={recalculate.error} />
      <List
        query={query}
        rowKey={(c) => c.id}
        empty={search ? "Ningún cliente coincide con la búsqueda." : "No hay clientes."}
        columns={[
          { label: "Cliente", cell: (c) => c.id, right: true },
          { label: "Nombre y apellido", cell: (c) => c.name },
          { label: "Teléfono", cell: (c) => c.phone },
          { label: "Email", cell: (c) => c.email },
          { label: "Deuda", cell: (c) => formatMoney(c.debt), right: true },
          { label: "Cantidad de reservas", cell: (c) => c.reservationCount, right: true },
          { label: "Última reserva", cell: (c) => formatDate(c.lastReservationOn) },
        ]}
        actions={(row) => (
          <>
            <Button kind="link" aria-label={`Modificar ${row.name}`} onClick={() => show({ kind: "edit", row })}>
              Modificar
            </Button>
            <Button kind="link" aria-label={`Historial de ${row.name}`} onClick={() => show({ kind: "history", row })}>
              Historial
            </Button>
            <Button kind="link" aria-label={`Eliminar ${row.name}`} onClick={() => show({ kind: "delete", row })}>
              Eliminar
            </Button>
          </>
        )}
      />
      {open?.kind === "new" && <CustomerForm onClose={close} onSaved={(c) => done(`Se creó el cliente ${c.id}`)} />}
      {open?.kind === "edit" && <EditCustomer id={open.row.id} onClose={close} onSaved={() => done("Se guardaron los cambios")} />}
      {open?.kind === "delete" && <DeleteCustomer row={open.row} onClose={close} onDone={() => done("Se eliminó el cliente")} />}
      {open?.kind === "history" && <History row={open.row} onClose={close} />}
      {open?.kind === "import" && <ImportCustomers onClose={close} onDone={refresh} />}
    </Page>
  );
}

function EditCustomer({ id, ...props }: { id: number; onClose: () => void; onSaved: (customer: Customer) => void }) {
  const { data, error } = useQuery({ queryKey: ["customer", id], queryFn: ({ signal }) => unwrap(api.GET("/api/v1/customers/{id}", { params: { path: { id } }, signal })), gcTime: 0, staleTime: Infinity });
  if (data) return <CustomerForm key={data.version} customer={data} {...props} />;
  return (
    <Dialog title="Cliente" onClose={props.onClose}>
      {error ? <Notice kind="error">{error.message}</Notice> : <p>Cargando…</p>}
      <DialogActions>
        <Button onClick={props.onClose}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
}

export function CustomerForm({ customer, onClose, onSaved }: { customer?: Customer; onClose: () => void; onSaved: (customer: Customer) => void }) {
  const [form, setForm] = useState({ name: customer?.name ?? "", phone: customer?.phone ?? "", email: customer?.email ?? "", notes: customer?.notes ?? "" });
  const [key] = useState(() => crypto.randomUUID());
  const [history, setHistory] = useState(false);
  const save = useMutation({
    mutationFn: () =>
      unwrap(
        customer
          ? api.PUT("/api/v1/customers/{id}", { params: { path: { id: customer.id } }, body: { customer: form, version: customer.version } })
          : api.POST("/api/v1/customers", { body: form, headers: idempotent(key) }),
      ),
    onSuccess: (saved) => onSaved(saved.customer),
  });
  const field = (name: keyof typeof form) => ({ name, value: form[name], onChange: (value: string) => setForm((f) => ({ ...f, [name]: value })), error: save.error });
  return (
    <Dialog title={customer ? `Cliente ${customer.id}` : "Nuevo cliente"} onClose={onClose}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        {customer && customer.debt > 0 && <Notice kind="warning">El cliente tiene deuda</Notice>}
        <FormError error={save.error} fields={Object.keys(form)} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nombre y apellido" maxLength={40} autoFocus className="sm:col-span-2" {...field("name")} />
          <Field label="Teléfono" maxLength={20} {...field("phone")} />
          <Field label="Email" maxLength={60} {...field("email")} />
          <Field label="Observaciones" maxLength={200} className="sm:col-span-2" {...field("notes")} />
          {customer && (
            <>
              <Field label="Deuda" name="debt" value={formatMoney(customer.debt)} disabled />
              <Field label="Cantidad de reservas" name="count" value={customer.reservationCount} disabled />
              <Field label="Última reserva" name="last" value={formatDate(customer.lastReservationOn)} disabled />
              <Field label="Fecha de alta" name="createdOn" value={formatDate(customer.createdOn)} disabled />
              <div className="flex gap-2 sm:col-span-2">
                <Button onClick={() => setHistory(true)}>Historial</Button>
                {/* BR-0047: en el legado este botón no hace nada. */}
                <Button title="Sin función en el sistema actual">Llamar</Button>
              </div>
            </>
          )}
        </div>
        <DialogActions>
          <Button onClick={onClose}>Cancelar</Button>
          <Button kind="primary" type="submit" disabled={save.isPending}>
            Confirmar
          </Button>
        </DialogActions>
      </form>
      {history && customer && <History row={customer} onClose={() => setHistory(false)} />}
    </Dialog>
  );
}

function DeleteCustomer({ row, onClose, onDone }: { row: { id: number; name: string }; onClose: () => void; onDone: () => void }) {
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/api/v1/customers/{id}", { params: { path: { id: row.id } } })),
    onSuccess: onDone,
  });
  return <Confirm text={`¿Elimina el cliente seleccionado? (${row.name})`} busy={remove.isPending} error={remove.error} onYes={() => remove.mutate()} onNo={onClose} />;
}

function History({ row, onClose }: { row: { id: number; name: string }; onClose: () => void }) {
  const path = { id: row.id };
  const query = useInfiniteQuery({
    queryKey: ["history", row.id],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/customers/{id}/reservations", { params: { path, query: { cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const totals = useQuery({ queryKey: ["history-summary", row.id], queryFn: ({ signal }) => unwrap(api.GET("/api/v1/customers/{id}/reservations/summary", { params: { path }, signal })) });
  return (
    <Dialog title={`Historial de reservas del cliente: ${row.name}`} onClose={onClose} wide>
      <List
        query={query}
        rowKey={(r) => r.id}
        empty="El cliente no tiene reservas."
        columns={[
          {
            label: "Reserva",
            right: true,
            cell: (r) => (
              <Link href={`/reservas?numero=${r.id}`} className="text-emerald-800 underline">
                {r.id}
              </Link>
            ),
          },
          { label: "Fecha", cell: (r) => formatDate(r.date) },
          { label: "Hora inicio", cell: (r) => r.startTime },
          { label: "Hora fin", cell: (r) => r.endTime },
          { label: "Cancha", cell: (r) => r.courtName },
          { label: "Precio acordado", cell: (r) => formatMoney(r.price), right: true },
          { label: "Pagado", cell: (r) => formatMoney(r.paid), right: true },
          { label: "Saldo", cell: (r) => formatMoney(r.balance), right: true },
          { label: "Estado", cell: (r) => reservationStatus[r.status] ?? r.status },
        ]}
      />
      <FormError error={totals.error} />
      <dl className="mt-4 flex flex-wrap justify-end gap-x-8 gap-y-2">
        {([["Total reservado", totals.data?.price], ["Total pagado", totals.data?.paid], ["Saldo", totals.data?.balance]] as const).map(([label, value]) => (
          <div key={label} className="text-right">
            <dt className="text-sm text-slate-600">{label}</dt>
            <dd className="font-semibold tabular-nums">{value === undefined ? "…" : formatMoney(value)}</dd>
          </div>
        ))}
      </dl>
      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
}
