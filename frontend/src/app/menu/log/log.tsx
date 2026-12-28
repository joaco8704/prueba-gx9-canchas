"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Dialog, DialogActions, Field, FormError, List, Page } from "@/components/ui";
import { api, idempotent, unwrap } from "@/lib/api";
import { formatDate } from "@/lib/format";

/** TLOG001. BR-0066: se agregan líneas, pero no se modifican ni se borran. */
export function OperationLog() {
  const client = useQueryClient();
  const [adding, setAdding] = useState(false);
  const query = useInfiniteQuery({
    queryKey: ["logs"],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/logs", { params: { query: { cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  return (
    <Page
      title="Log de operaciones"
      actions={
        <Button kind="primary" onClick={() => setAdding(true)}>
          Nueva
        </Button>
      }
    >
      <List
        query={query}
        rowKey={(l) => l.id}
        empty="El log está vacío."
        columns={[
          { label: "Nro", cell: (l) => l.id, right: true },
          { label: "Fecha", cell: (l) => formatDate(l.date) },
          { label: "Hora", cell: (l) => l.time },
          { label: "Usuario", cell: (l) => l.user },
          { label: "Programa", cell: (l) => l.program },
          { label: "Texto", cell: (l) => l.text },
        ]}
      />
      {adding && (
        <LogForm
          onClose={() => {
            setAdding(false);
            client.invalidateQueries({ queryKey: ["logs"] });
          }}
        />
      )}
    </Page>
  );
}

function LogForm({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ date: "", time: "", user: "", program: "", text: "" });
  const [key] = useState(() => crypto.randomUUID());
  const save = useMutation({ mutationFn: () => unwrap(api.POST("/api/v1/logs", { body: { ...form, date: form.date || null }, headers: idempotent(key) })), onSuccess: onClose });
  const field = (name: keyof typeof form) => ({ name, value: form[name], onChange: (value: string) => setForm((f) => ({ ...f, [name]: value })), error: save.error });
  return (
    <Dialog title="Nueva línea del log" onClose={onClose}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <FormError error={save.error} fields={Object.keys(form)} />
        <div className="grid gap-3">
          <Field label="Fecha" type="date" autoFocus {...field("date")} />
          <Field label="Hora" maxLength={8} {...field("time")} />
          <Field label="Usuario" maxLength={10} {...field("user")} />
          <Field label="Programa" maxLength={20} {...field("program")} />
          <Field label="Texto" maxLength={250} {...field("text")} />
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
