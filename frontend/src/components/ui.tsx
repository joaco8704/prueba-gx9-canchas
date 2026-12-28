"use client";

import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { ApiError } from "@/lib/api";

type ButtonProps = ComponentProps<"button"> & { kind?: "primary" | "secondary" | "danger" | "link" };

const kinds = {
  primary: "rounded bg-emerald-700 px-3 py-1.5 text-white hover:bg-emerald-800",
  secondary: "rounded border border-slate-300 bg-white px-3 py-1.5 hover:bg-slate-100",
  danger: "rounded bg-red-700 px-3 py-1.5 text-white hover:bg-red-800",
  link: "px-1 text-emerald-800 underline underline-offset-2 hover:text-emerald-950",
};

export function Button({ kind = "secondary", className = "", type = "button", ...props }: ButtonProps) {
  return <button type={type} className={`disabled:cursor-not-allowed disabled:opacity-50 ${kinds[kind]} ${className}`} {...props} />;
}

export function Page({ title, actions, wide, children }: { title: string; actions?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <main className={`mx-auto w-full px-4 py-6 ${wide ? "max-w-[96rem]" : "max-w-6xl"}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <div className="flex flex-wrap gap-2">{actions}</div>
      </div>
      {children}
    </main>
  );
}

export function Notice({ kind, children }: { kind: "info" | "warning" | "error"; children: ReactNode }) {
  const style = { info: "border-emerald-300 bg-emerald-50", warning: "border-amber-400 bg-amber-50", error: "border-red-300 bg-red-50 text-red-900" }[kind];
  return (
    <p role={kind === "error" ? "alert" : "status"} className={`my-3 rounded border px-3 py-2 ${style}`}>
      {children}
    </p>
  );
}

/** Mensajes de un error que no corresponden a un campo visible en el formulario. */
export function FormError({ error, fields = [] }: { error: Error | null; fields?: readonly string[] }) {
  if (!error) return null;
  if (error instanceof ApiError) {
    const names = Object.keys(error.fields);
    if (names.length > 0 && names.every((n) => fields.includes(n))) return null;
  }
  return <Notice kind="error">{error.message}</Notice>;
}

type FieldProps = Omit<ComponentProps<"input">, "onChange" | "value"> & {
  label: string;
  value: string | number;
  onChange?: (value: string) => void;
  error?: Error | null;
  name: string;
  hint?: string;
  options?: { value: string | number; label: string }[];
};

export function Field({ label, error, name, hint, options, onChange, className = "", ...input }: FieldProps) {
  const id = useId();
  const messages = error instanceof ApiError ? (error.fields[name] ?? []) : [];
  const shared = {
    id,
    name,
    "aria-invalid": messages.length > 0 || undefined,
    "aria-describedby": messages.length > 0 || hint ? `${id}-help` : undefined,
    className: `w-full rounded border bg-white px-2 py-1.5 disabled:bg-slate-100 disabled:text-slate-600 ${messages.length > 0 ? "border-red-600" : "border-slate-300"}`,
  };
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      {options ? (
        <select {...shared} value={input.value} disabled={input.disabled} onChange={(e) => onChange?.(e.target.value)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <input {...input} {...shared} onChange={(e) => onChange?.(e.target.value)} />
      )}
      {(messages.length > 0 || hint) && (
        <p id={`${id}-help`} className={`mt-1 text-sm ${messages.length > 0 ? "text-red-700" : "text-amber-800"}`}>
          {messages.length > 0 ? messages.join(". ") : hint}
        </p>
      )}
    </div>
  );
}

export function Dialog({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        // Escape en un diálogo interno no debe cerrar también el de abajo.
        if (e.target !== ref.current) return;
        e.preventDefault();
        onClose();
      }}
      className={`m-auto max-h-[90vh] w-full overflow-auto rounded-lg p-5 shadow-xl backdrop:bg-slate-900/40 ${wide ? "max-w-5xl" : "max-w-xl"}`}
    >
      <h2 id={id} className="mb-4 text-lg font-semibold">
        {title}
      </h2>
      {children}
    </dialog>
  );
}

export function DialogActions({ children }: { children: ReactNode }) {
  return <div className="mt-5 flex flex-wrap justify-end gap-2">{children}</div>;
}

export function Confirm({ text, onYes, onNo, busy, error }: { text: string; onYes: () => void; onNo: () => void; busy?: boolean; error?: Error | null }) {
  return (
    <Dialog title="Confirmar" onClose={onNo}>
      <p>{text}</p>
      <FormError error={error ?? null} />
      <DialogActions>
        <Button onClick={onNo} disabled={busy} autoFocus>
          No
        </Button>
        <Button kind="primary" onClick={onYes} disabled={busy}>
          Sí
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export type Column<T> = { label: string; cell: (row: T) => ReactNode; right?: boolean };

type ListQuery<T> = {
  data?: { pages: { items: T[] }[] };
  error: Error | null;
  isPending: boolean;
  isFetching: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => unknown;
  refetch: () => unknown;
};

/** Lista paginada en el servidor. No hay salto a una página: se piden más filas. */
export function List<T>({ query, columns, rowKey, actions, empty }: { query: ListQuery<T>; columns: Column<T>[]; rowKey: (row: T) => string | number; actions?: (row: T) => ReactNode; empty: string }) {
  const rows = query.data?.pages.flatMap((p) => p.items) ?? [];
  if (query.error && rows.length === 0)
    return (
      <Notice kind="error">
        {query.error.message}{" "}
        <Button kind="link" onClick={() => query.refetch()}>
          Reintentar
        </Button>
      </Notice>
    );
  return (
    <div aria-busy={query.isFetching}>
      <div className="overflow-x-auto rounded border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-left">
            <tr>
              {columns.map((c) => (
                <th key={c.label} scope="col" className={`px-3 py-2 font-semibold ${c.right ? "text-right" : ""}`}>
                  {c.label}
                </th>
              ))}
              {actions && (
                <th scope="col" className="px-3 py-2">
                  <span className="sr-only">Acciones</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="border-t border-slate-200">
                {columns.map((c) => (
                  <td key={c.label} className={`px-3 py-2 ${c.right ? "text-right tabular-nums" : ""}`}>
                    {c.cell(row)}
                  </td>
                ))}
                {actions && <td className="px-3 py-2 text-right whitespace-nowrap">{actions(row)}</td>}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={columns.length + (actions ? 1 : 0)} className="px-3 py-6 text-center text-slate-600">
                  {query.isPending ? "Cargando…" : empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {query.error && <Notice kind="error">{query.error.message}</Notice>}
      {query.hasNextPage && (
        <div className="mt-3 text-center">
          <Button onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage}>
            {query.isFetchingNextPage ? "Cargando…" : "Cargar más"}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Espera a que el usuario deje de escribir antes de buscar. */
export function useDebounced<T>(value: T, ms = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
