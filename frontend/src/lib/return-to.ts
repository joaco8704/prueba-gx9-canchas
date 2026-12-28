const origins: Record<string, string> = {
  "/": "Volver al inicio",
  "/calendario": "Volver al calendario",
  "/reservas/consulta": "Volver a la consulta de reservas",
  "/reservas-del-dia": "Volver a las reservas del día",
  "/pendientes": "Volver a pendientes de cobro",
};

/** Parámetro para que la ficha de la reserva ofrezca volver a la pantalla que la abrió. */
export const returnTo = (path: string) => `&volver=${encodeURIComponent(path)}`;

/** Solo pantallas conocidas: la dirección la puede escribir cualquiera. */
export function returnLink(path: string | null) {
  const label = path && origins[path.split("?")[0]];
  return label ? { href: path, label } : undefined;
}
