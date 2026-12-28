const money = new Intl.NumberFormat("es-UY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatMoney = (value: number) => money.format(value);

/** "2026-12-28" → "28/12/2026". Sin pasar por Date, que movería el día según la zona horaria. */
export const formatDate = (iso: string | null | undefined) => (iso ? iso.split("-").reverse().join("/") : "");

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Las cuentas con fechas van en UTC, para que no las corra el horario de verano.
export function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export const weekday = (iso: string) => ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][new Date(`${iso}T00:00:00Z`).getUTCDay()];

/** La fecha si es válida. Al escribirla, el campo pasa por años como 0002, que no se consultan. */
export function validDate(iso: string | null) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso < "1900" || Number.isNaN(Date.parse(iso))) return undefined;
  return new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) === iso ? iso : undefined;
}

export const courtTypes = [5, 7, 8, 11];
export const courtStatus: Record<string, string> = { A: "Activa", I: "Inactiva" };
export const reservationStatus: Record<string, string> = { R: "Reservada", S: "Seña", P: "Pagada", C: "Cancelada", U: "Cumplida" };
export const blockReasons: Record<string, string> = { 1: "Mantenimiento", 2: "Reparaciones", 3: "Uso privado", 4: "Torneos", 5: "Otros" };
export const paymentStatus: Record<string, string> = { N: "Sin pagos", P: "Pago parcial", T: "Pagado" };
export const paymentMethods: Record<string, string> = { 1: "Efectivo", 2: "Transferencia", 3: "Mercado Pago", 4: "Otro" };
