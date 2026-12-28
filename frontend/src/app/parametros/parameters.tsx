"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, DialogActions, Field, FormError, Notice, Page } from "@/components/ui";
import { api, unwrap, type Schemas } from "@/lib/api";

type Detail = Schemas["ParametersDetail"];

export function ParametersForm() {
  const client = useQueryClient();
  const { data, error } = useQuery({ queryKey: ["parameters"], queryFn: ({ signal }) => unwrap(api.GET("/api/v1/parameters", { signal })), refetchOnWindowFocus: false });
  const [saved, setSaved] = useState(false);
  return (
    <Page title="Parámetros generales">
      <FormError error={error} />
      {saved && <Notice kind="info">Se guardaron los cambios</Notice>}
      {!data && !error && <p>Cargando…</p>}
      {data && (
        <Form
          key={data.version}
          detail={data}
          onChange={() => setSaved(false)}
          onSaved={(d) => {
            client.setQueryData(["parameters"], d);
            setSaved(true);
          }}
        />
      )}
    </Page>
  );
}

function Form({ detail, onSaved, onChange }: { detail: Detail; onSaved: (detail: Detail) => void; onChange: () => void }) {
  const p = detail.parameters;
  const [form, setForm] = useState({
    companyName: p.companyName ?? "",
    openingTime: p.openingTime,
    closingTime: p.closingTime,
    exportDirectory: p.exportDirectory ?? "",
    backupDirectory: p.backupDirectory ?? "",
    depositPercent: String(p.depositPercent),
    calendarCourts: String(p.calendarCourts),
  });
  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PUT("/api/v1/parameters", {
          body: { version: detail.version, parameters: { ...form, id: p.id, depositPercent: Number(form.depositPercent), calendarCourts: Number(form.calendarCourts) } },
        }),
      ),
    onSuccess: onSaved,
  });
  const field = (name: keyof typeof form) => ({
    name,
    value: form[name],
    error: save.error,
    onChange: (value: string) => {
      onChange();
      setForm((f) => ({ ...f, [name]: value }));
    },
  });
  return (
    <form
      noValidate
      className="max-w-2xl"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <FormError error={save.error} fields={Object.keys(form)} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Código" name="id" value={p.id} disabled />
        <Field label="Nombre del complejo" maxLength={40} {...field("companyName")} />
        {/* Texto y no type="time": 24:00 es un valor válido. */}
        <Field label="Hora de apertura" maxLength={5} placeholder="HH:MM" {...field("openingTime")} />
        <Field label="Hora de cierre" maxLength={5} placeholder="HH:MM" {...field("closingTime")} />
        <Field label="Directorio de exportación" maxLength={100} {...field("exportDirectory")} />
        <Field label="Directorio de respaldo" maxLength={100} {...field("backupDirectory")} />
        <Field label="Porcentaje de seña" type="number" min={0} max={999} {...field("depositPercent")} />
        <Field label="Canchas en el calendario" type="number" min={0} max={99} {...field("calendarCourts")} />
      </div>
      <DialogActions>
        <Button kind="primary" type="submit" disabled={save.isPending}>
          Confirmar
        </Button>
      </DialogActions>
    </form>
  );
}
