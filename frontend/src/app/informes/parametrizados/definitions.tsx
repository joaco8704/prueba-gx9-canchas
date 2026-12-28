"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Confirm, Dialog, DialogActions, Field, FormError, List, Page } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";

type Definition = Schemas["DefinitionDetail"];

/** TINF001 */
export function Definitions() {
  const client = useQueryClient();
  const [open, setOpen] = useState<{ row?: Definition; remove?: boolean }>();
  const query = useInfiniteQuery({
    queryKey: ["report-definitions"],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/report-definitions", { params: { query: { cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const close = () => {
    setOpen(undefined);
    client.invalidateQueries({ queryKey: ["report-definitions"] });
  };
  return (
    <Page
      title="Informes parametrizados"
      actions={
        <Button kind="primary" onClick={() => setOpen({})}>
          Nuevo
        </Button>
      }
    >
      <List
        query={query}
        rowKey={(i) => i.id}
        empty="No hay informes parametrizados."
        columns={[
          { label: "Informe", cell: (i) => i.id, right: true },
          { label: "Título", cell: (i) => i.title },
          { label: "Programa", cell: (i) => i.program },
        ]}
        actions={(row) => (
          <>
            <Button kind="link" aria-label={`Modificar informe ${row.id}`} onClick={() => setOpen({ row })}>
              Modificar
            </Button>
            <Button kind="link" aria-label={`Eliminar informe ${row.id}`} onClick={() => setOpen({ row, remove: true })}>
              Eliminar
            </Button>
          </>
        )}
      />
      {open && !open.remove && <DefinitionForm row={open.row} onClose={close} />}
      {open?.remove && open.row && <DeleteDefinition row={open.row} onClose={close} />}
    </Page>
  );
}

function DefinitionForm({ row, onClose }: { row?: Definition; onClose: () => void }) {
  const [form, setForm] = useState({ id: String(row?.id ?? ""), title: row?.title ?? "", program: row?.program ?? "" });
  const save = useMutation({
    mutationFn: () => {
      const { title, program } = form;
      return unwrap(
        row
          ? api.PUT("/api/v1/report-definitions/{id}", { params: { path: { id: row.id } }, body: { title, program, version: row.version } })
          : api.POST("/api/v1/report-definitions", { body: { id: Number(form.id), title, program } }),
      );
    },
    onSuccess: onClose,
  });
  const field = (name: keyof typeof form) => ({ name, value: form[name], onChange: (value: string) => setForm((f) => ({ ...f, [name]: value })), error: save.error });
  return (
    <Dialog title={row ? `Informe ${row.id}` : "Nuevo informe"} onClose={onClose}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <FormError error={save.error} fields={Object.keys(form)} />
        <div className="grid gap-3">
          <Field label="Informe" type="number" min={0} max={999} disabled={!!row} autoFocus={!row} {...field("id")} />
          <Field label="Título" maxLength={40} autoFocus={!!row} {...field("title")} />
          <Field label="Programa" maxLength={20} {...field("program")} />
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

function DeleteDefinition({ row, onClose }: { row: Definition; onClose: () => void }) {
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/api/v1/report-definitions/{id}", { params: { path: { id: row.id }, query: { version: row.version } } })),
    onSuccess: onClose,
  });
  return <Confirm text={`¿Elimina el informe ${row.id}?`} busy={remove.isPending} error={remove.error} onYes={() => remove.mutate()} onNo={onClose} />;
}
