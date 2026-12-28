"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Confirm, Dialog, DialogActions, Field, FormError, List, Page } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";

type MenuOption = Schemas["MenuOptionDetail"];

/** TMNU001 */
export function MenuOptions() {
  const client = useQueryClient();
  const [open, setOpen] = useState<{ row?: MenuOption; remove?: boolean }>();
  const query = useInfiniteQuery({
    queryKey: ["menu-options"],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/menu-options", { params: { query: { cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const close = () => {
    setOpen(undefined);
    client.invalidateQueries({ queryKey: ["menu-options"] });
  };
  return (
    <Page
      title="Opciones del menú parametrizable"
      actions={
        <Button kind="primary" onClick={() => setOpen({})}>
          Nueva
        </Button>
      }
    >
      <List
        query={query}
        rowKey={(i) => i.id}
        empty="No hay opciones."
        columns={[
          { label: "Opción", cell: (i) => i.id, right: true },
          { label: "Título", cell: (i) => i.title },
          { label: "Programa", cell: (i) => i.program },
          { label: "Orden", cell: (i) => i.order, right: true },
          { label: "Activa", cell: (i) => (i.active ? "Sí" : "No") },
        ]}
        actions={(row) => (
          <>
            <Button kind="link" aria-label={`Modificar opción ${row.id}`} onClick={() => setOpen({ row })}>
              Modificar
            </Button>
            <Button kind="link" aria-label={`Eliminar opción ${row.id}`} onClick={() => setOpen({ row, remove: true })}>
              Eliminar
            </Button>
          </>
        )}
      />
      {open && !open.remove && <OptionForm row={open.row} onClose={close} />}
      {open?.remove && open.row && <DeleteOption row={open.row} onClose={close} />}
    </Page>
  );
}

function OptionForm({ row, onClose }: { row?: MenuOption; onClose: () => void }) {
  const [form, setForm] = useState({ id: String(row?.id ?? ""), title: row?.title ?? "", program: row?.program ?? "", order: String(row?.order ?? 0), active: row?.active === false ? "N" : "S" });
  const save = useMutation({
    mutationFn: () => {
      const body = { title: form.title, program: form.program, order: Number(form.order), active: form.active === "S" };
      return unwrap(
        row
          ? api.PUT("/api/v1/menu-options/{id}", { params: { path: { id: row.id } }, body: { ...body, version: row.version } })
          : api.POST("/api/v1/menu-options", { body: { ...body, id: Number(form.id) } }),
      );
    },
    onSuccess: onClose,
  });
  const field = (name: keyof typeof form) => ({ name, value: form[name], onChange: (value: string) => setForm((f) => ({ ...f, [name]: value })), error: save.error });
  return (
    <Dialog title={row ? `Opción ${row.id}` : "Nueva opción"} onClose={onClose}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <FormError error={save.error} fields={Object.keys(form)} />
        <div className="grid gap-3">
          <Field label="Opción" type="number" min={0} max={999} disabled={!!row} autoFocus={!row} {...field("id")} />
          <Field label="Título" maxLength={40} autoFocus={!!row} {...field("title")} />
          <Field label="Programa" maxLength={20} {...field("program")} />
          <Field label="Orden" type="number" min={0} max={999} {...field("order")} />
          <Field
            label="Activa"
            options={[
              { value: "S", label: "Sí" },
              { value: "N", label: "No" },
            ]}
            {...field("active")}
          />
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

function DeleteOption({ row, onClose }: { row: MenuOption; onClose: () => void }) {
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/api/v1/menu-options/{id}", { params: { path: { id: row.id }, query: { version: row.version } } })),
    onSuccess: onClose,
  });
  return <Confirm text={`¿Elimina la opción ${row.id}?`} busy={remove.isPending} error={remove.error} onYes={() => remove.mutate()} onNo={onClose} />;
}
