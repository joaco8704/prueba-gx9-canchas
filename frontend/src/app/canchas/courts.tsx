"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Confirm, Dialog, DialogActions, Field, FormError, List, Notice, Page } from "@/components/ui";
import { api, idempotent, unwrap, type Schemas } from "@/lib/api";
import { useMenuAction } from "@/lib/use-menu-action";
import { courtStatus, courtTypes, formatDate, formatMoney, today } from "@/lib/format";

type Court = Schemas["CourtDetail"];
type Input = Schemas["CourtInput"];

export function Courts() {
  const client = useQueryClient();
  const router = useRouter();
  const fromMenu = useMenuAction("aumento");
  const [chosen, setChosen] = useState<number | "new" | "increase">();
  const open = chosen ?? (fromMenu.active ? "increase" : undefined);
  const close = () => {
    setChosen(undefined);
    fromMenu.clear();
  };
  const [messages, setMessages] = useState<string[]>([]);
  const query = useInfiniteQuery({
    queryKey: ["courts"],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/courts", { params: { query: { cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const done = (texts: string[]) => {
    close();
    setMessages(texts);
    client.invalidateQueries({ queryKey: ["courts"] });
    client.invalidateQueries({ queryKey: ["court"] });
  };
  const show = (what: typeof open) => {
    setMessages([]);
    setChosen(what);
  };

  return (
    <Page
      title="Canchas"
      actions={
        <>
          <Button onClick={() => show("increase")}>Aumento de precios</Button>
          <Button kind="primary" onClick={() => show("new")}>
            Nueva
          </Button>
        </>
      }
    >
      {messages.map((m) => (
        <Notice key={m} kind={m.startsWith("Atencion") ? "warning" : "info"}>
          {m}
        </Notice>
      ))}
      <List
        query={query}
        rowKey={(c) => c.id}
        empty="No hay canchas."
        columns={[
          { label: "Cancha", cell: (c) => c.id, right: true },
          { label: "Nombre", cell: (c) => c.name },
          { label: "Tipo (jugadores)", cell: (c) => `Fútbol ${c.type}` },
          { label: "Precio por hora", cell: (c) => formatMoney(c.price), right: true },
          { label: "Duración del turno (min)", cell: (c) => c.slotMinutes, right: true },
          { label: "Estado", cell: (c) => courtStatus[c.status] ?? c.status },
        ]}
        actions={(c) => (
          <>
            <Button kind="link" aria-label={`Modificar ${c.name}`} onClick={() => show(c.id)}>
              Modificar
            </Button>
            <Button kind="link" aria-label={`Ver reservas de ${c.name}`} onClick={() => router.push(`/reservas/consulta?cancha=${c.id}`)}>
              Ver reservas
            </Button>
          </>
        )}
      />
      {open === "new" && <CourtForm onClose={close} onSaved={done} />}
      {typeof open === "number" && <EditCourt id={open} onClose={close} onSaved={done} />}
      {open === "increase" && <PriceIncrease onClose={close} onDone={done} />}
    </Page>
  );
}

function EditCourt({ id, ...props }: { id: number; onClose: () => void; onSaved: (messages: string[]) => void }) {
  // Siempre se lee de nuevo: la ficha se edita sobre los datos actuales.
  const { data, error } = useQuery({ queryKey: ["court", id], queryFn: ({ signal }) => unwrap(api.GET("/api/v1/courts/{id}", { params: { path: { id } }, signal })), gcTime: 0, staleTime: Infinity });
  if (data) return <CourtForm key={data.version} court={data} {...props} />;
  return (
    <Dialog title="Cancha" onClose={props.onClose}>
      {error ? <Notice kind="error">{error.message}</Notice> : <p>Cargando…</p>}
      <DialogActions>
        <Button onClick={props.onClose}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
}

const fields = ["name", "type", "description", "price", "slotMinutes", "status", "photo"] as const;

function CourtForm({ court, onClose, onSaved }: { court?: Court; onClose: () => void; onSaved: (messages: string[]) => void }) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: court?.name ?? "",
    type: String(court?.type ?? 5),
    description: court?.description ?? "",
    price: String(court?.price ?? ""),
    slotMinutes: String(court?.slotMinutes ?? 60),
    status: court?.status ?? "A",
    photo: court?.photo ?? "",
  });
  const [key] = useState(() => crypto.randomUUID());
  const [asking, setAsking] = useState(false);
  const [photo, setPhoto] = useState(false);
  const set = (name: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [name]: value }));
  const input: Input = { ...form, type: Number(form.type), price: Number(form.price), slotMinutes: Number(form.slotMinutes) };

  const save = useMutation({
    mutationFn: (updateFutureReservations: boolean) =>
      unwrap(
        court
          ? api.PUT("/api/v1/courts/{id}", { params: { path: { id: court.id } }, body: { court: input, version: court.version, updateFutureReservations } })
          : api.POST("/api/v1/courts", { body: input, headers: idempotent(key) }),
      ),
    onSuccess: (saved, updated) => onSaved([...saved.warnings, ...(updated ? [`Se actualizaron ${saved.updatedReservations} reservas`] : [])]),
    onError: () => setAsking(false),
  });
  const submit = () => {
    // Como el legado: si cambia el precio de una cancha válida, se pregunta por las reservas futuras.
    if (court && input.price !== court.price && input.price > 0 && input.name.trim()) setAsking(true);
    else save.mutate(false);
  };
  const field = (name: keyof typeof form) => ({ name, value: form[name], onChange: set(name), error: save.error });

  return (
    <Dialog title={court ? `Cancha ${court.id}` : "Nueva cancha"} onClose={onClose}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <FormError error={save.error} fields={fields} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nombre" maxLength={30} autoFocus className="sm:col-span-2" {...field("name")} />
          <Field label="Tipo (jugadores)" options={courtTypes.map((t) => ({ value: t, label: `Fútbol ${t}` }))} {...field("type")} />
          <Field label="Estado" options={Object.entries(courtStatus).map(([value, label]) => ({ value, label }))} {...field("status")} />
          <Field label="Descripción" maxLength={100} className="sm:col-span-2" {...field("description")} />
          <Field label="Precio por hora" type="number" min={0} step="0.01" {...field("price")} />
          <Field label="Duración del turno (min)" type="number" min={0} max={999} hint={[60, 90].includes(input.slotMinutes) ? undefined : "La duración no es la habitual (60 o 90)"} {...field("slotMinutes")} />
          <Field label="Foto (archivo)" maxLength={100} className="sm:col-span-2" {...field("photo")} />
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button disabled={!court?.photo} onClick={() => setPhoto(true)}>
              Ver foto
            </Button>
            {/* BR-0031: en el legado este botón no hace nada; la ruta se escribe a mano. */}
            <Button title="Sin función en el sistema actual: la ruta se escribe a mano">Elegir foto</Button>
            <Button
              disabled={!court}
              onClick={() => {
                onClose(); // si no, la ficha reaparece al volver
                router.push(`/reservas/consulta?cancha=${court!.id}`);
              }}
            >
              Ver reservas
            </Button>
          </div>
          <Field label="Fecha de alta" name="createdOn" value={court ? formatDate(court.createdOn) : formatDate(today())} disabled />
          <Field label="Usuario de alta" name="createdBy" value={court?.createdBy ?? ""} disabled />
        </div>
        <DialogActions>
          <Button onClick={onClose}>Cancelar</Button>
          <Button kind="primary" type="submit" disabled={save.isPending}>
            Confirmar
          </Button>
        </DialogActions>
      </form>
      {asking && court && <FuturePrices id={court.id} price={input.price} busy={save.isPending} onAnswer={(update) => save.mutate(update)} onClose={() => setAsking(false)} />}
      {photo && court && <Photo id={court.id} name={court.name} onClose={() => setPhoto(false)} />}
    </Dialog>
  );
}

function FuturePrices({ id, price, busy, onAnswer, onClose }: { id: number; price: number; busy: boolean; onAnswer: (update: boolean) => void; onClose: () => void }) {
  const { data, error } = useQuery({ queryKey: ["future-reservations", id], queryFn: ({ signal }) => unwrap(api.GET("/api/v1/courts/{id}/future-reservations", { params: { path: { id } }, signal })), gcTime: 0 });
  return (
    <Dialog title="Cambio de precio de la cancha" onClose={onClose}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        <dt>Nuevo precio</dt>
        <dd className="font-medium">{formatMoney(price)}</dd>
        <dt>Reservas futuras sin pagos</dt>
        <dd className="font-medium">{data ? data.count : "…"}</dd>
      </dl>
      {error && <Notice kind="error">{error.message}</Notice>}
      <DialogActions>
        <Button disabled={busy} onClick={() => onAnswer(false)}>
          No actualizar
        </Button>
        <Button kind="primary" disabled={busy || !data} onClick={() => onAnswer(true)}>
          Actualizar reservas
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function Photo({ id, name, onClose }: { id: number; name: string; onClose: () => void }) {
  const [failed, setFailed] = useState(false);
  return (
    <Dialog title={name} onClose={onClose}>
      {failed ? (
        <Notice kind="warning">La foto no está disponible.</Notice>
      ) : (
        // La foto sale de la API con la identidad del usuario, que el optimizador de Next no tiene.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/v1/courts/${id}/photo`} alt={`Foto de ${name}`} className="max-w-full" onError={() => setFailed(true)} />
      )}
      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
}

function PriceIncrease({ onClose, onDone }: { onClose: () => void; onDone: (messages: string[]) => void }) {
  const [percent, setPercent] = useState("0");
  const [from, setFrom] = useState(today);
  const [asking, setAsking] = useState(false);
  const [key] = useState(() => crypto.randomUUID());
  const run = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/courts/price-increase", { body: { percent: Number(percent), from }, headers: idempotent(key) })),
    onSuccess: (r) => onDone([`Se aumentaron ${r.courts} canchas y ${r.reservations} reservas`]),
    onError: () => setAsking(false),
  });
  return (
    <Dialog title="Aumento de precios" onClose={onClose}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (Number(percent) === 0) onClose();
          else setAsking(true);
        }}
      >
        <FormError error={run.error} fields={["percent", "from"]} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Porcentaje" name="percent" type="number" min={0} max={999.99} step="0.01" autoFocus value={percent} onChange={setPercent} error={run.error} />
          <Field label="Reservas desde" name="from" type="date" value={from} onChange={setFrom} error={run.error} />
        </div>
        <DialogActions>
          <Button onClick={onClose}>Cancelar</Button>
          <Button kind="primary" type="submit" disabled={!from}>
            Aceptar
          </Button>
        </DialogActions>
      </form>
      {asking && <Confirm text={`Se aumentan todas las canchas un ${Number(percent).toFixed(2)} por ciento. ¿Continúa?`} busy={run.isPending} onYes={() => run.mutate()} onNo={onClose} />}
    </Dialog>
  );
}
