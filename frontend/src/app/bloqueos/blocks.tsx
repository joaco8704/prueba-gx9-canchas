"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CourtPicker, Picked } from "@/components/pickers";
import { Button, Confirm, Dialog, DialogActions, Field, FormError, List, Notice, Page } from "@/components/ui";
import { api, idempotent, unwrap, type Schemas } from "@/lib/api";
import { useMenuAction } from "@/lib/use-menu-action";
import { blockReasons, formatDate, reservationStatus, today } from "@/lib/format";

type Block = Schemas["BlockDetail"];
type Open = { kind: "new" } | { kind: "edit" | "delete" | "affected" | "relocate"; id: number };

/** WBLO010 */
export function Blocks() {
  const client = useQueryClient();
  const [from, setFrom] = useState("");
  const fromMenu = useMenuAction("nuevo");
  const [chosen, setChosen] = useState<Open>();
  const open = chosen ?? (fromMenu.active ? ({ kind: "new" } as const) : undefined);
  const [message, setMessage] = useState("");
  const query = useInfiniteQuery({
    queryKey: ["blocks", from],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/blocks", { params: { query: { from: from || undefined, cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const close = (next?: Open) => {
    setChosen(next);
    fromMenu.clear();
  };
  const done = (text: string, next?: Open) => {
    close(next);
    setMessage(text);
    client.invalidateQueries({ queryKey: ["blocks"] });
  };
  const show = (what: Open) => {
    setMessage("");
    setChosen(what);
  };
  return (
    <Page
      title="Bloqueos de canchas"
      actions={
        <Button kind="primary" onClick={() => show({ kind: "new" })}>
          Nuevo
        </Button>
      }
    >
      <Field label="Desde" name="from" type="date" className="mb-4 max-w-48" value={from} onChange={setFrom} />
      {message && <Notice kind="info">{message}</Notice>}
      <List
        query={query}
        rowKey={(b) => b.id}
        empty={from ? "No hay bloqueos desde esa fecha." : "No hay bloqueos."}
        columns={[
          { label: "Bloqueo", cell: (b) => b.id, right: true },
          { label: "Fecha", cell: (b) => formatDate(b.date) },
          { label: "Hora desde", cell: (b) => b.startTime },
          { label: "Hora hasta", cell: (b) => b.endTime },
          { label: "Nombre", cell: (b) => b.courtName },
          { label: "Motivo", cell: (b) => blockReasons[b.reason] },
          { label: "Observaciones", cell: (b) => b.notes },
        ]}
        actions={(b) => (
          <>
            <Button kind="link" aria-label={`Modificar bloqueo ${b.id}`} onClick={() => show({ kind: "edit", id: b.id })}>
              Modificar
            </Button>
            <Button kind="link" aria-label={`Reubicar reservas del bloqueo ${b.id}`} onClick={() => show({ kind: "relocate", id: b.id })}>
              Reubicar reservas
            </Button>
            <Button kind="link" aria-label={`Eliminar bloqueo ${b.id}`} onClick={() => show({ kind: "delete", id: b.id })}>
              Eliminar
            </Button>
          </>
        )}
      />
      {open?.kind === "new" && <BlockForm onClose={() => close()} onSaved={(b) => done(`Se creó el bloqueo ${b.id}`, { kind: "affected", id: b.id })} />}
      {open?.kind === "edit" && <EditBlock id={open.id} onClose={() => close()} onSaved={() => done("Se guardaron los cambios")} />}
      {open?.kind === "delete" && <DeleteBlock id={open.id} onClose={() => close()} onDone={() => done("Se eliminó el bloqueo")} />}
      {open?.kind === "affected" && <Affected id={open.id} onClose={() => close()} />}
      {open?.kind === "relocate" && <Relocate id={open.id} onClose={() => close()} />}
    </Page>
  );
}

function EditBlock({ id, onClose, onSaved }: { id: number; onClose: () => void; onSaved: () => void }) {
  const { data, error } = useQuery({ queryKey: ["block", id], queryFn: ({ signal }) => unwrap(api.GET("/api/v1/blocks/{id}", { params: { path: { id } }, signal })), gcTime: 0, staleTime: Infinity });
  if (data) return <BlockForm block={data} onClose={onClose} onSaved={onSaved} />;
  return (
    <Dialog title={`Bloqueo ${id}`} onClose={onClose}>
      {error ? <Notice kind="error">{error.message}</Notice> : <p>Cargando…</p>}
    </Dialog>
  );
}

/** TBLO001 */
export function BlockForm({ block, onClose, onSaved }: { block?: Block; onClose: () => void; onSaved: (block: Block) => void }) {
  const [form, setForm] = useState({ date: block?.date ?? today(), startTime: block?.startTime ?? "", endTime: block?.endTime ?? "", reason: String(block?.reason ?? 1), notes: block?.notes ?? "" });
  const [court, setCourt] = useState(block && { id: block.courtId, name: block.courtName });
  const [picking, setPicking] = useState(false);
  const [key] = useState(() => crypto.randomUUID());
  const save = useMutation({
    mutationFn: () => {
      const body = { ...form, date: form.date || "0001-01-01", reason: Number(form.reason), courtId: court?.id ?? 0 };
      return unwrap(
        block
          ? api.PUT("/api/v1/blocks/{id}", { params: { path: { id: block.id } }, body: { block: body, version: block.version } })
          : api.POST("/api/v1/blocks", { body, headers: idempotent(key) }),
      );
    },
    onSuccess: onSaved,
  });
  const field = (name: keyof typeof form) => ({ name, value: form[name], onChange: (value: string) => setForm((f) => ({ ...f, [name]: value })), error: save.error });
  return (
    <Dialog title={block ? `Bloqueo ${block.id}` : "Nuevo bloqueo"} onClose={onClose}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <FormError error={save.error} fields={[...Object.keys(form), "courtId"]} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Picked label="Cancha" name="courtId" text={court ? `${court.id} · ${court.name}` : ""} error={save.error} onOpen={() => setPicking(true)} />
          <Field label="Fecha" type="date" {...field("date")} />
          <Field label="Hora desde" placeholder="HH:MM" maxLength={5} {...field("startTime")} />
          <Field label="Hora hasta" placeholder="HH:MM" maxLength={5} {...field("endTime")} />
          <Field label="Motivo" options={Object.entries(blockReasons).map(([value, label]) => ({ value, label }))} {...field("reason")} />
          {block && <Field label="Usuario" name="createdBy" value={block.createdBy} disabled />}
          <Field label="Observaciones" maxLength={200} className="sm:col-span-2" {...field("notes")} />
        </div>
        <DialogActions>
          <Button onClick={onClose}>Cancelar</Button>
          <Button kind="primary" type="submit" disabled={save.isPending}>
            Confirmar
          </Button>
        </DialogActions>
      </form>
      {picking && (
        <CourtPicker
          onClose={() => setPicking(false)}
          onPick={(c) => {
            setCourt(c);
            save.reset();
            setPicking(false);
          }}
        />
      )}
    </Dialog>
  );
}

function DeleteBlock({ id, onClose, onDone }: { id: number; onClose: () => void; onDone: () => void }) {
  const remove = useMutation({ mutationFn: () => unwrap(api.DELETE("/api/v1/blocks/{id}", { params: { path: { id } } })), onSuccess: onDone });
  return <Confirm text="¿Elimina el bloqueo?" busy={remove.isPending} error={remove.error} onYes={() => remove.mutate()} onNo={onClose} />;
}

/** WBLO020: aviso después del alta. Si no hay ninguna, no se muestra. */
export function Affected({ id, onClose }: { id: number; onClose: () => void }) {
  const query = useInfiniteQuery({
    queryKey: ["affected", id],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/blocks/{id}/affected-reservations", { params: { path: { id }, query: { cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    gcTime: 0,
  });
  if (query.isPending || query.data?.pages[0].items.length === 0) return null;
  return (
    <Dialog title="Atención: estas reservas quedan dentro del bloqueo" onClose={onClose} wide>
      <List
        query={query}
        rowKey={(r) => r.id}
        empty=""
        columns={[
          { label: "Reserva", cell: (r) => r.id, right: true },
          { label: "Fecha", cell: (r) => formatDate(r.date) },
          { label: "Hora inicio", cell: (r) => r.startTime },
          { label: "Hora fin", cell: (r) => r.endTime },
          { label: "Nombre y apellido", cell: (r) => r.customerName },
          { label: "Teléfono de contacto", cell: (r) => r.contactPhone },
          { label: "Estado", cell: (r) => reservationStatus[r.status] },
        ]}
      />
      <DialogActions>
        <Button kind="primary" onClick={onClose} autoFocus>
          Aceptar
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** PBLO060 y WBLO061: una reserva por vez, en orden de número. Cada decisión queda grabada aunque se cierre antes de terminar. */
function Relocate({ id, onClose }: { id: number; onClose: () => void }) {
  const [cursor, setCursor] = useState<string>();
  const [finished, setFinished] = useState(false);
  const [count, setCount] = useState(0);
  const { data, error } = useQuery({
    queryKey: ["relocate", id, cursor],
    queryFn: ({ signal }) => unwrap(api.GET("/api/v1/blocks/{id}/affected-reservations", { params: { path: { id }, query: { limit: 1, cursor } }, signal })),
    gcTime: 0,
    staleTime: Infinity,
  });
  const row = data?.items[0];
  if (row && !finished)
    return (
      <RelocateOne
        key={row.id}
        blockId={id}
        row={row}
        onClose={onClose}
        onNext={() => {
          setCount((n) => n + 1);
          if (data.nextCursor) setCursor(data.nextCursor);
          else setFinished(true);
        }}
      />
    );
  return (
    <Dialog title="Reubicar reservas" onClose={onClose}>
      {error ? <Notice kind="error">{error.message}</Notice> : <p>{!data ? "Cargando…" : count === 0 ? "No hay reservas afectadas por este bloqueo." : `Se recorrieron todas las reservas afectadas (${count}).`}</p>}
      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
}

function RelocateOne({ blockId, row, onNext, onClose }: { blockId: number; row: Schemas["AffectedRow"]; onNext: () => void; onClose: () => void }) {
  const [court, setCourt] = useState<{ id: number; name: string }>();
  const [picking, setPicking] = useState(false);
  const decide = useMutation({
    mutationFn: (decision: "move" | "cancel") => unwrap(api.POST("/api/v1/blocks/{id}/relocations", { params: { path: { id: blockId } }, body: { reservationId: row.id, decision, courtId: decision === "move" ? (court?.id ?? null) : null } })),
    onSuccess: onNext,
  });
  return (
    <Dialog title="Reserva afectada por un bloqueo" onClose={onClose}>
      <FormError error={decide.error} fields={["courtId"]} />
      <p>
        Reserva {row.id}: {formatDate(row.date)} {row.startTime} {row.courtName} · {row.customerName}
      </p>
      <Picked label="Otra cancha" button="Buscar cancha" name="courtId" text={court ? `${court.id} · ${court.name}` : ""} error={decide.error} onOpen={() => setPicking(true)} className="mt-4" />
      <DialogActions>
        <Button onClick={() => decide.mutate("move")} disabled={decide.isPending}>
          Mover
        </Button>
        <Button kind="danger" onClick={() => decide.mutate("cancel")} disabled={decide.isPending}>
          Cancelar reserva
        </Button>
        <Button onClick={onNext} disabled={decide.isPending} autoFocus>
          Dejar
        </Button>
      </DialogActions>
      {picking && (
        <CourtPicker
          onClose={() => setPicking(false)}
          onPick={(c) => {
            setCourt(c);
            decide.reset();
            setPicking(false);
          }}
        />
      )}
    </Dialog>
  );
}
