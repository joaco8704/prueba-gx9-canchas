"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Dialog, DialogActions, FormError, Notice } from "@/components/ui";
import { api, idempotent, unwrap } from "@/lib/api";

const status = { new: "Nuevo", existing: "Ya existe", error: "Con error" };
const shownRows = 200;

const upload = (file: File) => {
  const body = new FormData();
  body.append("file", file);
  // openapi-fetch tipa el archivo como texto; el formulario se envía tal cual.
  return { body: body as never, bodySerializer: (b: unknown) => b };
};

export function ImportCustomers({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [file, setFile] = useState<File>();
  const [key, setKey] = useState("");
  const preview = useMutation({ mutationFn: (f: File) => unwrap(api.POST("/api/v1/customers/import/preview", upload(f))) });
  const run = useMutation({
    mutationFn: (f: File) => unwrap(api.POST("/api/v1/customers/import", { ...upload(f), headers: idempotent(key) })),
    onSuccess: onDone,
  });
  const choose = (chosen: File | undefined) => {
    run.reset();
    preview.reset();
    setFile(chosen);
    setKey(crypto.randomUUID());
    if (chosen) preview.mutate(chosen);
  };
  const result = run.data ?? preview.data;

  return (
    <Dialog title="Importar clientes" onClose={onClose} wide>
      <p className="mb-3 text-sm">
        Archivo CSV con las columnas nombre, teléfono, email y observaciones, con o sin títulos. Hasta 5.000 filas.
      </p>
      <label className="mb-1 block text-sm font-medium" htmlFor="csv">
        Archivo
      </label>
      <input id="csv" type="file" accept=".csv,text/csv" disabled={run.isPending} onChange={(e) => choose(e.target.files?.[0])} className="rounded border border-slate-300 bg-white p-2" />
      {preview.isPending && <p className="mt-3">Leyendo el archivo…</p>}
      <FormError error={preview.error ?? run.error} />
      {result && (
        <>
          <Notice kind="info">
            {run.data ? "Importación terminada. Altas: " : "Todavía no se grabó nada. Nuevos: "}
            {result.new} · Ya existían: {result.existing} · Con error: {result.errors}
          </Notice>
          <div className="max-h-[45vh] overflow-auto rounded border border-slate-200">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-100 text-left">
                <tr>
                  {["Fila", "Nombre y apellido", "Teléfono", "Email", "Observaciones", "Resultado"].map((t) => (
                    <th key={t} scope="col" className="px-3 py-2">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.rows.slice(0, shownRows).map((r, i) => (
                  <tr key={i} className={`border-t border-slate-200 ${r.status === "error" ? "bg-red-50" : r.status === "existing" ? "bg-amber-50" : ""}`}>
                    <td className="px-3 py-1.5">{r.line}</td>
                    <td className="px-3 py-1.5">{r.name}</td>
                    <td className="px-3 py-1.5">{r.phone}</td>
                    <td className="px-3 py-1.5">{r.email}</td>
                    <td className="px-3 py-1.5">{r.notes}</td>
                    <td className="px-3 py-1.5">{r.status === "error" ? `${status.error}: ${r.message}` : status[r.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.rows.length > shownRows && (
            <p className="mt-2 text-sm">
              Se muestran las primeras {shownRows} filas de {result.rows.length}. Los totales incluyen todas.
            </p>
          )}
        </>
      )}
      <DialogActions>
        <Button onClick={onClose}>{run.data ? "Cerrar" : "Cancelar"}</Button>
        {!run.data && (
          <Button kind="primary" disabled={!file || !preview.data?.new || run.isPending} onClick={() => file && run.mutate(file)}>
            {run.isPending ? "Importando…" : `Importar${preview.data?.new ? ` (${preview.data.new})` : ""}`}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
