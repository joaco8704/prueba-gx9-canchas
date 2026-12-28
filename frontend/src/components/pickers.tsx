"use client";

import { keepPreviousData, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CustomerForm } from "@/app/clientes/customers";
import { Button, Dialog, DialogActions, Field, List, useDebounced } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";

type Court = Schemas["CourtRow"];
type Customer = Pick<Schemas["CustomerRow"], "id" | "name" | "phone" | "debt">;

/** Dato que se elige de una lista, no se escribe. */
export function Picked({ label, button = "Elegir", name, text, error, disabled, className = "", onOpen }: { label: string; button?: string; name: string; text: string; error: Error | null; disabled?: boolean; className?: string; onOpen: () => void }) {
  return (
    <div className={`flex items-start gap-2 ${className}`}>
      <Field label={label} name={name} value={text} error={error} readOnly disabled={disabled} className="grow" />
      <Button aria-label={button === "Elegir" ? `Elegir ${label.toLowerCase()}` : undefined} className="mt-6 whitespace-nowrap" disabled={disabled} onClick={onOpen}>
        {button}
      </Button>
    </div>
  );
}

/** WCAN010: solo canchas activas. */
export function CourtPicker({ onPick, onClose }: { onPick: (court: Court) => void; onClose: () => void }) {
  const query = useInfiniteQuery({
    queryKey: ["courts", "active"],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/courts", { params: { query: { active: true, cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  return (
    <Dialog title="Seleccionar cancha" onClose={onClose} wide>
      <List
        query={query}
        rowKey={(c) => c.id}
        empty="No hay canchas activas."
        columns={[
          { label: "Cancha", cell: (c) => c.id, right: true },
          { label: "Nombre", cell: (c) => c.name },
          { label: "Tipo (jugadores)", cell: (c) => `Fútbol ${c.type}` },
          { label: "Precio por hora", cell: (c) => formatMoney(c.price), right: true },
          { label: "Duración del turno (min)", cell: (c) => c.slotMinutes, right: true },
        ]}
        actions={(c) => (
          <Button kind="link" aria-label={`Seleccionar ${c.name}`} onClick={() => onPick(c)}>
            Seleccionar
          </Button>
        )}
      />
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
      </DialogActions>
    </Dialog>
  );
}

/** WCLI010: busca por parte del nombre y por comienzo del teléfono. */
export function CustomerPicker({ onPick, onClose, allowNew = true }: { onPick: (customer: Customer) => void; onClose: () => void; allowNew?: boolean }) {
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [creating, setCreating] = useState(false);
  const filter = { name: useDebounced(name.trim()) || undefined, phone: useDebounced(phone.trim()) || undefined };
  const query = useInfiniteQuery({
    queryKey: ["customers", "picker", filter],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/customers", { params: { query: { ...filter, cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
  return (
    <Dialog title="Seleccionar cliente" onClose={onClose} wide>
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Field label="Nombre" name="pickName" type="search" autoFocus value={name} onChange={setName} />
        <Field label="Teléfono" name="pickPhone" type="search" value={phone} onChange={setPhone} />
      </div>
      <List
        query={query}
        rowKey={(c) => c.id}
        empty="Ningún cliente coincide con la búsqueda."
        columns={[
          { label: "Nombre y apellido", cell: (c) => c.name },
          { label: "Teléfono", cell: (c) => c.phone },
          { label: "Deuda", cell: (c) => formatMoney(c.debt), right: true },
          { label: "Última reserva", cell: (c) => formatDate(c.lastReservationOn) },
          { label: "Cliente", cell: (c) => c.id, right: true },
        ]}
        actions={(c) => (
          <Button kind="link" aria-label={`Seleccionar ${c.name}`} onClick={() => onPick(c)}>
            Seleccionar
          </Button>
        )}
      />
      <DialogActions>
        {allowNew && <Button onClick={() => setCreating(true)}>Nuevo cliente</Button>}
        <Button onClick={onClose}>Cancelar</Button>
      </DialogActions>
      {creating && (
        <CustomerForm
          onClose={() => setCreating(false)}
          onSaved={(c) => {
            client.invalidateQueries({ queryKey: ["customers"] });
            onPick(c);
          }}
        />
      )}
    </Dialog>
  );
}
