"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Confirm, Dialog, DialogActions, Field, FormError, List, Page } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";

type Numerator = Schemas["NumeratorDetail"];

export function Numerators() {
  const client = useQueryClient();
  const [open, setOpen] = useState<{ row?: Numerator; remove?: boolean }>();
  const query = useInfiniteQuery({
    queryKey: ["numerators"],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/numerators", { params: { query: { cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const close = () => {
    setOpen(undefined);
    // También al cancelar: si otro usuario lo cambió, la próxima edición parte del dato actual.
    client.invalidateQueries({ queryKey: ["numerators"] });
  };
  return (
    <Page
      title="Numeradores"
      actions={
        <Button kind="primary" onClick={() => setOpen({})}>
          Nuevo
        </Button>
      }
    >
      <List
        query={query}
        rowKey={(n) => n.code}
        empty="No hay numeradores."
        columns={[
          { label: "Numerador", cell: (n) => n.code },
          { label: "Descripción", cell: (n) => n.description },
          { label: "Último número", cell: (n) => n.lastNumber, right: true },
        ]}
        actions={(row) => (
          <>
            <Button kind="link" aria-label={`Modificar ${row.code}`} onClick={() => setOpen({ row })}>
              Modificar
            </Button>
            <Button kind="link" aria-label={`Eliminar ${row.code}`} onClick={() => setOpen({ row, remove: true })}>
              Eliminar
            </Button>
          </>
        )}
      />
      {open && !open.remove && <NumeratorForm row={open.row} onClose={close} />}
      {open?.remove && open.row && <DeleteNumerator row={open.row} onClose={close} />}
    </Page>
  );
}

function NumeratorForm({ row, onClose }: { row?: Numerator; onClose: () => void }) {
  const [form, setForm] = useState({ code: row?.code ?? "", description: row?.description ?? "", lastNumber: String(row?.lastNumber ?? 0) });
  const save = useMutation({
    mutationFn: () => {
      const body = { description: form.description, lastNumber: Number(form.lastNumber) };
      return unwrap(
        row
          ? api.PUT("/api/v1/numerators/{code}", { params: { path: { code: row.code } }, body: { ...body, version: row.version } })
          : api.POST("/api/v1/numerators", { body: { ...body, code: form.code } }),
      );
    },
    onSuccess: onClose,
  });
  const field = (name: keyof typeof form) => ({ name, value: form[name], onChange: (value: string) => setForm((f) => ({ ...f, [name]: value })), error: save.error });
  return (
    <Dialog title={row ? `Numerador ${row.code}` : "Nuevo numerador"} onClose={onClose}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <FormError error={save.error} fields={Object.keys(form)} />
        <div className="grid gap-3">
          <Field label="Numerador" maxLength={10} disabled={!!row} autoFocus={!row} {...field("code")} />
          <Field label="Descripción" maxLength={30} autoFocus={!!row} {...field("description")} />
          <Field label="Último número" type="number" min={0} max={99999999} {...field("lastNumber")} />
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

function DeleteNumerator({ row, onClose }: { row: Numerator; onClose: () => void }) {
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/api/v1/numerators/{code}", { params: { path: { code: row.code }, query: { version: row.version } } })),
    onSuccess: onClose,
  });
  return <Confirm text={`¿Elimina el numerador ${row.code}?`} busy={remove.isPending} error={remove.error} onYes={() => remove.mutate()} onNo={onClose} />;
}
