type Item = { label: string; href: string };

/** Opciones de WMEN000, menos Respaldo (BR-0058). */
export const menu: { title: string; items: Item[] }[] = [
  {
    title: "Turnos",
    items: [
      { label: "Calendario diario", href: "/calendario" },
      { label: "Calendario semanal", href: "/calendario/semana" },
      { label: "Nueva reserva", href: "/reservas" },
      { label: "Reserva rápida", href: "/reserva-rapida" },
      { label: "Asistente de reserva", href: "/asistente" },
      { label: "Reservas", href: "/reservas/consulta" },
      { label: "Reservas del día", href: "/reservas-del-dia" },
    ],
  },
  {
    title: "Maestros",
    items: [
      { label: "Canchas", href: "/canchas" },
      { label: "Clientes", href: "/clientes" },
      { label: "Bloqueos", href: "/bloqueos" },
    ],
  },
  {
    title: "Pagos",
    items: [
      { label: "Pendientes de cobro", href: "/pendientes" },
      { label: "Cierre de caja", href: "/cierre-caja" },
    ],
  },
  {
    title: "Informes",
    items: [
      { label: "Informes", href: "/informes" },
      { label: "Ocupación", href: "/ocupacion" },
      { label: "Demanda", href: "/demanda" },
      { label: "Recaudación", href: "/recaudacion" },
    ],
  },
  {
    title: "Administración",
    items: [
      { label: "Cierre diario", href: "/cierre-diario" },
      { label: "Aumento de precios", href: "/canchas?abrir=aumento" },
      { label: "Importar clientes", href: "/clientes?abrir=importar" },
      { label: "Menú parametrizable", href: "/menu" },
      { label: "Parámetros", href: "/parametros" },
      { label: "Numeradores", href: "/numeradores" },
      { label: "Opciones de menú", href: "/menu/opciones" },
      { label: "Informes parametrizados", href: "/informes/parametrizados" },
    ],
  },
];
