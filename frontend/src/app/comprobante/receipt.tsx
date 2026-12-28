"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Button, Notice } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { formatDate, formatMoney, paymentMethods } from "@/lib/format";

/** RRES091 */
export function Receipt() {
  const id = Number(useSearchParams().get("numero"));
  const { data: r, error } = useQuery({
    queryKey: ["receipt", id],
    queryFn: ({ signal }) => unwrap(api.GET("/api/v1/reservations/{id}/receipt", { params: { path: { id } }, signal })),
    gcTime: 0,
  });
  return (
    <main className="mx-auto w-full max-w-2xl bg-white p-6 print:max-w-none print:p-0">
      <div className="mb-6 flex items-start justify-between">
        <h1 className="text-2xl font-semibold">Comprobante de reserva</h1>
        <Button kind="primary" className="print:hidden" disabled={!r} onClick={() => window.print()}>
          Imprimir
        </Button>
      </div>
      {error && <Notice kind="error">{error.message}</Notice>}
      {!r && !error && <p>Cargando…</p>}
      {r && (
        <>
          <dl className="grid grid-cols-3 gap-x-6 gap-y-3">
            <Item label="Reserva" value={r.id} />
            <Item label="Fecha" value={`${formatDate(r.date)} · ${r.startTime} a ${r.endTime}`} wide />
            <Item label="Cancha" value={r.courtName} />
            <Item label="Cliente" value={[r.customerName, r.contactPhone].filter(Boolean).join(" · ")} wide />
            <Item label="Precio" value={formatMoney(r.price)} />
            <Item label="Pagado" value={formatMoney(r.paid)} />
            <Item label="Saldo" value={formatMoney(r.balance)} />
          </dl>
          <h2 className="mt-6 mb-2 text-lg font-semibold">Pagos</h2>
          {r.payments.length === 0 ? (
            <p>Sin pagos.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b border-slate-400 text-left">
                <tr>
                  {["Pago", "Fecha", "Importe", "Medio", "Anulado"].map((h) => (
                    <th key={h} scope="col" className={`py-1 pr-4 font-semibold ${h === "Importe" ? "text-right" : ""}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.payments.map((p) => (
                  <tr key={p.line}>
                    <td className="py-1 pr-4">{p.line}</td>
                    <td className="py-1 pr-4">{formatDate(p.date)}</td>
                    <td className="py-1 pr-4 text-right tabular-nums">{formatMoney(p.amount)}</td>
                    <td className="py-1 pr-4">{paymentMethods[p.method]}</td>
                    <td className="py-1 pr-4">{p.voided ? "Sí" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </main>
  );
}

function Item({ label, value, wide }: { label: string; value: string | number; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
