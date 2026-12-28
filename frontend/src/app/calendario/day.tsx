"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Affected, BlockForm } from "@/app/bloqueos/blocks";
import { ReservationDetails } from "@/app/reservas/details";
import { CalendarGrid } from "@/components/calendar-grid";
import { Button, Dialog, DialogActions, Field, Notice, Page } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { addDays, formatDate, today, validDate } from "@/lib/format";
import { returnTo } from "@/lib/return-to";

const useDay = (date: string) =>
  useQuery({
    queryKey: ["calendar", "day", date],
    queryFn: ({ signal }) => unwrap(api.GET("/api/v1/calendar/day", { params: { query: { date } }, signal })),
    placeholderData: keepPreviousData,
  });

/** WCAL010. El día va en la dirección: al volver de una reserva se ve el mismo. */
export function DayCalendar() {
  const router = useRouter();
  const client = useQueryClient();
  const date = validDate(useSearchParams().get("fecha")) ?? today();
  const { data, error, isFetching, isPlaceholderData } = useDay(date);
  const [cell, setCell] = useState<{ date: string; time: string; column: number }>();
  const [open, setOpen] = useState<{ kind: "details" | "affected"; id: number } | { kind: "block" }>();
  const [message, setMessage] = useState<{ kind: "info" | "warning"; text: string }>();

  const go = (next: string) => {
    setMessage(undefined);
    router.replace(`/calendario?fecha=${next}`);
  };
  const refresh = () => client.invalidateQueries({ queryKey: ["calendar"] });
  // La elección vale para el día en que se hizo.
  const chosen = data && !isPlaceholderData && cell?.date === date ? { time: cell.time, court: data.courts[cell.column], slot: data.rows.find((r) => r.time === cell.time)?.slots[cell.column] } : undefined;
  const pick = () => {
    if (!chosen?.court || !chosen.slot) setMessage({ kind: "warning", text: "Elija un turno del calendario" });
    return chosen?.court && chosen.slot ? { ...chosen, slot: chosen.slot } : undefined;
  };
  const back = returnTo(`/calendario?fecha=${date}`);
  const reserve = () => {
    const c = pick();
    if (!c) return;
    if (c.slot.state !== "L" && c.slot.state !== "C") return setMessage({ kind: "warning", text: "El turno no está libre" }); // BR-0018
    router.push(`/reservas?cancha=${c.court.id}&hora=${c.time}&fecha=${date}${back}`);
  };
  const view = () => {
    const c = pick();
    if (!c) return;
    if (!c.slot.reservationId) return setMessage({ kind: "warning", text: "No hay reserva en ese turno" });
    setMessage(undefined);
    setOpen({ kind: "details", id: c.slot.reservationId });
  };
  return (
    <Page
      title="Calendario de turnos"
      actions={
        <>
          <Button onClick={() => go(addDays(date, -1))}>{"< Día anterior"}</Button>
          <Button onClick={() => go(addDays(date, 1))}>{"Día siguiente >"}</Button>
          <Link href={`/calendario/semana?fecha=${date}`} className="rounded border border-slate-300 bg-white px-3 py-1.5 hover:bg-slate-100">
            Semana
          </Link>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <Field label="Fecha" name="date" type="date" value={date} onChange={(v) => validDate(v) && go(v)} />
        <div className="flex flex-wrap gap-2">
          <Button kind="primary" onClick={reserve}>
            Reservar
          </Button>
          <Button onClick={view}>Ver turno</Button>
          <Button
            onClick={() => {
              setMessage(undefined);
              setOpen({ kind: "block" });
            }}
          >
            Bloquear
          </Button>
        </div>
      </div>
      {message && <Notice kind={message.kind}>{message.text}</Notice>}
      {error && <Notice kind="error">{error.message}</Notice>}
      {data ? (
        <CalendarGrid
          columns={data.courts.map((c) => c.name)}
          rows={data.rows}
          busy={isFetching}
          selected={chosen && cell ? `${cell.time}|${cell.column}` : undefined}
          onSelect={(time, column) => {
            setCell({ date, time, column });
            setMessage(undefined);
          }}
        />
      ) : (
        !error && <p>Cargando…</p>
      )}
      {open?.kind === "details" && (
        <ReservationDetails
          id={open.id}
          cancelReason="Cancelada desde el calendario"
          back={back}
          onChange={refresh}
          onClose={() => {
            setOpen(undefined);
            refresh();
          }}
        />
      )}
      {open?.kind === "block" && (
        <BlockForm
          onClose={() => setOpen(undefined)}
          onSaved={(b) => {
            setOpen({ kind: "affected", id: b.id });
            setMessage({ kind: "info", text: `Se creó el bloqueo ${b.id}` });
            refresh();
          }}
        />
      )}
      {open?.kind === "affected" && <Affected id={open.id} onClose={() => setOpen(undefined)} />}
    </Page>
  );
}

/** El mismo calendario abierto desde una reserva, para elegir fecha (BR-0020). */
export function ChooseDate({ initial, onChoose }: { initial: string; onChoose: (date: string) => void }) {
  const [date, setDate] = useState(initial);
  const { data, error, isFetching } = useDay(date);
  // Como en el legado, cerrar también devuelve la fecha que se estaba viendo.
  const choose = () => onChoose(date);
  return (
    <Dialog title={`Calendario de turnos: ${formatDate(date)}`} onClose={choose} wide>
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <Field label="Fecha" name="chooseDate" type="date" value={date} onChange={(v) => validDate(v) && setDate(v)} />
        <Button onClick={() => setDate(addDays(date, -1))}>{"< Día anterior"}</Button>
        <Button onClick={() => setDate(addDays(date, 1))}>{"Día siguiente >"}</Button>
      </div>
      {error && <Notice kind="error">{error.message}</Notice>}
      {data ? <CalendarGrid columns={data.courts.map((c) => c.name)} rows={data.rows} busy={isFetching} /> : !error && <p>Cargando…</p>}
      <DialogActions>
        <Button kind="primary" onClick={choose}>
          Elegir fecha
        </Button>
      </DialogActions>
    </Dialog>
  );
}
