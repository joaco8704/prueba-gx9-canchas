"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Confirm, Dialog, DialogActions, Field, FormError, List, Page } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";
import { formatMoney } from "@/lib/format";

type Row = Schemas["ReportRowDetail"];

/** TTMP001. BR-0145: filas de todos los usuarios. */
export function ReportRows() {
  const client = useQueryClient();
  const [open, setOpen] = useState<{ row?: Row; remove?: boolean }>();
  const query = useInfiniteQuery({
    queryKey: ["report-rows"],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/report-rows", { params: { query: { cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const close = () => {
    setOpen(undefined);
    client.invalidateQueries({ queryKey: ["report-rows"] });
  };
  return (
    <Page
      title="Tabla temporal de informes"
      actions={
        <Button kind="primary" onClick={() => setOpen({})}>
          Nueva
        </Button>
      }
    >
      <List
        query={query}
        rowKey={(r) => `${r.user}|${r.line}`}
        empty="La tabla temporal está vacía."
        columns={[
          { label: "Usuario", cell: (r) => r.user },
          { label: "Línea", cell: (r) => r.line, right: true },
          { label: "Texto 1", cell: (r) => r.text1 },
          { label: "Texto 2", cell: (r) => r.text2 },
          { label: "Número 1", cell: (r) => formatMoney(r.number1), right: true },
          { label: "Número 2", cell: (r) => formatMoney(r.number2), right: true },
          { label: "Número 3", cell: (r) => formatMoney(r.number3), right: true },
        ]}
        actions={(row) => (
          <>
            <Button kind="link" aria-label={`Modificar línea ${row.line} de ${row.user}`} onClick={() => setOpen({ row })}>
              Modificar
            </Button>
            <Button kind="link" aria-label={`Eliminar línea ${row.line} de ${row.user}`} onClick={() => setOpen({ row, remove: true })}>
              Eliminar
            </Button>
          </>
        )}
      />
      {open && !open.remove && <RowForm row={open.row} onClose={close} />}
      {open?.remove && open.row && <DeleteRow row={open.row} onClose={close} />}
    </Page>
  );
}

function RowForm({ row, onClose }: { row?: Row; onClose: () => void }) {
  const [form, setForm] = useState({
    user: row?.user ?? "",
    line: String(row?.line ?? 0),
    text1: row?.text1 ?? "",
    text2: row?.text2 ?? "",
    number1: String(row?.number1 ?? 0),
    number2: String(row?.number2 ?? 0),
    number3: String(row?.number3 ?? 0),
  });
  const save = useMutation({
    mutationFn: () => {
      const body = { ...form, line: Number(form.line), number1: Number(form.number1), number2: Number(form.number2), number3: Number(form.number3) };
      return unwrap(
        row
          ? api.PUT("/api/v1/report-rows", { body: { ...body, version: row.version } })
          : api.POST("/api/v1/report-rows", { body }),
      );
    },
    onSuccess: onClose,
  });
  const field = (name: keyof typeof form) => ({ name, value: form[name], onChange: (value: string) => setForm((f) => ({ ...f, [name]: value })), error: save.error });
  return (
    <Dialog title={row ? `Línea ${row.line} de ${row.user}` : "Nueva línea"} onClose={onClose}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <FormError error={save.error} fields={Object.keys(form)} />
        <div className="grid gap-3">
          <Field label="Usuario" maxLength={10} disabled={!!row} autoFocus={!row} {...field("user")} />
          <Field label="Línea" type="number" disabled={!!row} {...field("line")} />
          <Field label="Texto 1" maxLength={40} autoFocus={!!row} {...field("text1")} />
          <Field label="Texto 2" maxLength={40} {...field("text2")} />
          <Field label="Número 1" type="number" step="0.01" {...field("number1")} />
          <Field label="Número 2" type="number" step="0.01" {...field("number2")} />
          <Field label="Número 3" type="number" step="0.01" {...field("number3")} />
        </div>
        <DialogActions>
          <Button onClick={onClose}>Cancelar</Button>
          <Button kind="primary" type="submit" disabled={save.isPending}>
            Confirmar
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function DeleteRow({ row, onClose }: { row: Row; onClose: () => void }) {
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/api/v1/report-rows", { params: { query: { user: row.user, line: row.line, version: row.version } } })),
    onSuccess: onClose,
  });
  return <Confirm text={`¿Elimina la línea ${row.line} de ${row.user}?`} busy={remove.isPending} error={remove.error} onYes={() => remove.mutate()} onNo={onClose} />;
}
