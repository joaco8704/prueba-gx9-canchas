"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Button, Notice } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { formatDate, formatMoney, today, validDate } from "@/lib/format";

/** RRES095 */
export function ReservationReport() {
  const params = useSearchParams();
  const from = validDate(params.get("desde"));
  const to = validDate(params.get("hasta"));
  const { data, error } = useQuery({
    queryKey: ["reservations", "report", from, to],
    queryFn: ({ signal }) => unwrap(api.GET("/api/v1/reservations/report", { params: { query: { from, to } }, signal })),
    gcTime: 0,
    staleTime: Infinity, // no cambia mientras se mira
  });
  return (
    <main className="mx-auto w-full max-w-5xl bg-white p-6 print:max-w-none print:p-0">
      <div className="mb-4 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Listado de reservas</h1>
          <p>Fecha: {formatDate(today())}</p>
          {(from || to) && <p>{[from && `Desde ${formatDate(from)}`, to && `Hasta ${formatDate(to)}`].filter(Boolean).join(" · ")}</p>}
        </div>
        <Button kind="primary" className="print:hidden" disabled={!data} onClick={() => window.print()}>
          Imprimir
        </Button>
      </div>
      {error && <Notice kind="error">{error.message}</Notice>}
      {!data && !error && <p>Cargando…</p>}
      {data && (
        <table className="w-full text-sm">
          <thead className="border-b border-slate-400 text-left">
            <tr>
              {["Nro", "Fecha", "Horario", "Cancha", "Cliente", "Precio", "Saldo"].map((h) => (
                <th key={h} scope="col" className={`py-1 pr-4 font-semibold ${["Nro", "Precio", "Saldo"].includes(h) ? "text-right" : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.id} className="break-inside-avoid">
                <td className="py-0.5 pr-4 text-right tabular-nums">{r.id}</td>
                <td className="py-0.5 pr-4">{formatDate(r.date)}</td>
                <td className="py-0.5 pr-4 whitespace-nowrap">{`${r.startTime}-${r.endTime}`}</td>
                <td className="py-0.5 pr-4">{r.courtName}</td>
                <td className="py-0.5 pr-4">{r.customerName}</td>
                <td className="py-0.5 pr-4 text-right tabular-nums">{formatMoney(r.price)}</td>
                <td className="py-0.5 pr-4 text-right tabular-nums">{formatMoney(r.balance)}</td>
              </tr>
            ))}
            {/* En el cuerpo y no en un tfoot, que se repetiría en cada hoja. */}
            <tr className="border-t border-slate-400 font-semibold">
              <td colSpan={5} className="py-2 pr-4">
                Totales:
              </td>
              <td className="py-2 pr-4 text-right tabular-nums">{formatMoney(data.price)}</td>
              <td className="py-2 pr-4 text-right tabular-nums">{formatMoney(data.balance)}</td>
            </tr>
          </tbody>
        </table>
      )}
    </main>
  );
}
