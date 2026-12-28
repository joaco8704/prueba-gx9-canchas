"use client";

import type { ReactNode } from "react";
import { validDate, formatDate, today } from "@/lib/format";
import { Button, Field, type Column } from "./ui";

type Period = { from: string; to: string };

/** Desde, Hasta y lo que agregue cada informe. No se envía con fechas incompletas. */
export function PeriodForm({ period, onChange, onSubmit, action, busy, children, extra }: { period: Period; onChange: (period: Period) => void; onSubmit: () => void; action: string; busy?: boolean; children?: ReactNode; extra?: ReactNode }) {
  const valid = validDate(period.from) && validDate(period.to);
  return (
    <form
      noValidate
      className="mb-4 flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !busy) onSubmit();
      }}
    >
      <Field label="Desde" name="from" type="date" value={period.from} onChange={(from) => onChange({ ...period, from })} />
      <Field label="Hasta" name="to" type="date" value={period.to} onChange={(to) => onChange({ ...period, to })} />
      {children}
      <Button kind="primary" type="submit" disabled={!valid || busy}>
        {action}
      </Button>
      {extra}
    </form>
  );
}

export function Totals({ items }: { items: (readonly [string, ReactNode])[] }) {
  return (
    <dl className="mb-4 flex flex-wrap gap-x-10 gap-y-3">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-slate-600">{label}</dt>
          <dd className="text-xl font-semibold tabular-nums">{value ?? "…"}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Tabla de tamaño fijo, sin paginar. */
export function ReportTable<T>({ rows, columns }: { rows: T[]; columns: Column<T>[] }) {
  return (
    <div className="overflow-x-auto rounded border border-slate-200 bg-white print:rounded-none print:border-0">
      <table className="w-full text-sm">
        <thead className="bg-slate-100 text-left">
          <tr>
            {columns.map((c, i) => (
              <th key={i} scope="col" className={`px-3 py-2 font-semibold ${c.right ? "text-right" : ""}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="break-inside-avoid border-t border-slate-200">
              {columns.map((c, j) => (
                <td key={j} className={`px-3 py-1.5 ${c.right ? "text-right tabular-nums" : ""}`}>
                  {c.cell(row)}
                </td>
              ))}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-3 py-6 text-center text-slate-600">
                Sin datos.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function PrintPage({ title, ready, children }: { title: string; ready: boolean; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-3xl bg-white p-6 print:max-w-none print:p-0">
      <div className="mb-4 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p>Fecha: {formatDate(today())}</p>
        </div>
        <Button kind="primary" className="print:hidden" disabled={!ready} onClick={() => window.print()}>
          Imprimir
        </Button>
      </div>
      {children}
    </main>
  );
}
