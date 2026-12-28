"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, FormError, List, Notice, Page } from "@/components/ui";
import { api, unwrap } from "@/lib/api";

/**
 * BR-0070: los programas que podía ejecutar el menú (umnu010.cs) y su pantalla web. Faltan dos de los 28, que no
 * llevan a una pantalla: PCLI053 recalcula en el momento, y PCOM055 (respaldo) no se convirtió (BR-0058).
 */
const screens: Record<string, string> = {
  PRES060: "/cierre-diario",
  PCIE050: "/cierre-caja",
  PCAN050: "/canchas?abrir=aumento",
  PCLI050: "/clientes?abrir=importar",
  RREC090: "/informes/recaudacion",
  ROCU090: "/informes/ocupacion",
  WMEN000: "/",
  WCLI020: "/clientes",
  WRES010: "/reserva-rapida",
  WRES031: "/reservas-del-dia",
  WRES101: "/asistente",
  WPAG020: "/pendientes",
  WBLO010: "/bloqueos",
  WCAN030: "/canchas",
  WINF010: "/informes",
  WOCU010: "/ocupacion",
  WOCU011: "/demanda",
  WREC010: "/recaudacion",
  TNUM001: "/numeradores",
  TPAR001: "/parametros",
  TMNU001: "/menu/opciones",
  TINF001: "/informes/parametrizados",
  TLOG001: "/menu/log",
  TTMP001: "/menu/temporal",
  TBLO001: "/bloqueos?abrir=nuevo",
  TCAN001: "/canchas",
};

/** WMNU010 */
export function ConfigurableMenu() {
  const router = useRouter();
  const client = useQueryClient();
  const [message, setMessage] = useState("");
  const query = useInfiniteQuery({
    queryKey: ["menu-options", "active"],
    queryFn: ({ pageParam, signal }) => unwrap(api.GET("/api/v1/menu-options/active", { params: { query: { cursor: pageParam } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
  const recalculate = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/customers/recalculate-debt")),
    onSuccess: ({ customers }) => {
      setMessage(`Se recalculó la deuda de ${customers} clientes`);
      client.invalidateQueries({ queryKey: ["customers"] });
    },
  });
  const run = (program: string) => {
    setMessage("");
    const name = program.toUpperCase();
    if (name === "PCLI053") recalculate.mutate();
    else if (Object.hasOwn(screens, name)) router.push(screens[name]); // con otro nombre no pasa nada
  };
  return (
    <Page title="Menú parametrizable">
      {message && <Notice kind="info">{message}</Notice>}
      <FormError error={recalculate.error} />
      <List
        query={query}
        rowKey={(m) => m.id}
        empty="No hay opciones activas."
        columns={[
          { label: "Orden", cell: (m) => m.order, right: true },
          { label: "Título", cell: (m) => m.title },
          { label: "Programa", cell: (m) => m.program },
        ]}
        actions={(m) => (
          <Button kind="link" aria-label={`Ejecutar ${m.title}`} disabled={recalculate.isPending} onClick={() => run(m.program)}>
            Ejecutar
          </Button>
        )}
      />
    </Page>
  );
}
