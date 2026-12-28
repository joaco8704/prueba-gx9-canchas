"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarGrid } from "@/components/calendar-grid";
import { Button, Field, Notice, Page } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { addDays, formatDate, today, validDate, weekday } from "@/lib/format";

/** WCAL020: una cancha en siete días. */
export function WeekCalendar() {
  const router = useRouter();
  const params = useSearchParams();
  const date = validDate(params.get("fecha")) ?? today();
  const courtId = Number(params.get("cancha")) || 1;
  const courts = useQuery({ queryKey: ["courts", "all"], queryFn: ({ signal }) => unwrap(api.GET("/api/v1/courts", { params: { query: { limit: 200 } }, signal })) });
  const { data, error, isFetching } = useQuery({
    queryKey: ["calendar", "week", date, courtId],
    queryFn: ({ signal }) => unwrap(api.GET("/api/v1/calendar/week", { params: { query: { date, courtId } }, signal })),
    placeholderData: keepPreviousData,
  });
  const go = (fecha: string, cancha = courtId) => router.replace(`/calendario/semana?fecha=${fecha}&cancha=${cancha}`);
  const monday = data?.days[0];
  return (
    <Page
      title="Calendario semanal"
      actions={
        <>
          <Button disabled={!monday || isFetching} onClick={() => go(addDays(monday!, -7))}>
            {"< Semana anterior"}
          </Button>
          <Button disabled={!monday || isFetching} onClick={() => go(addDays(monday!, 7))}>
            {"Semana siguiente >"}
          </Button>
          <Link href={`/calendario?fecha=${date}`} className="rounded border border-slate-300 bg-white px-3 py-1.5 hover:bg-slate-100">
            Cerrar
          </Link>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap gap-3">
        <Field label="Semana del" name="date" type="date" value={monday ?? date} onChange={(v) => validDate(v) && go(v)} />
        <Field label="Cancha" name="court" value={courtId} onChange={(v) => go(date, Number(v))} options={(courts.data?.items ?? [{ id: courtId, name: data?.court.name ?? "", status: "A" }]).map((c) => ({ value: c.id, label: `${c.id} · ${c.name}${c.status === "I" ? " (inactiva)" : ""}` }))} />
      </div>
      {error && <Notice kind="error">{error.message}</Notice>}
      {data ? <CalendarGrid columns={data.days.map((d) => `${weekday(d)} ${formatDate(d).slice(0, 5)}`)} rows={data.rows} busy={isFetching} /> : !error && <p>Cargando…</p>}
    </Page>
  );
}
