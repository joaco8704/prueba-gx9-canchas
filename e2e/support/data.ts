import { number, sql } from "./db";

/** Fecha local en formato 2026-12-28, corrida en días. */
export function day(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return iso(d);
}
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function plus(date: string, days: number) {
  const [y, m, d] = date.split("-").map(Number);
  return iso(new Date(y, m - 1, d + days));
}
/** 28/12/2026, como se ve en las pantallas. */
export const shown = (date: string) => date.split("-").reverse().join("/");
/** 12/28/26, como lo graba el legado en el log y en la tabla temporal. */
export const legacyDate = (date: string) => `${date.slice(5, 7)}/${date.slice(8)}/${date.slice(2, 4)}`;
export const money = (n: number) => new Intl.NumberFormat("es-UY", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

/** Un día sin datos cargados: los de prueba llegan a 25 días. */
export const FREE = day(730);
/** Cliente y números propios de las pruebas, lejos de los cargados. */
export const CLIENT = 900001;
export const CLIENT_NAME = "Cliente Playwright";

const text = (v: string) => `'${v.replaceAll("'", "''")}'`;
const date = (v: string) => `'${v.replaceAll("-", "")}'`;
const insert = (table: string, row: Record<string, string | number>) => `INSERT INTO ${table} (${Object.keys(row).join(", ")}) VALUES (${Object.values(row).join(", ")});`;

type Customer = { id?: number; name?: string; phone?: string; debt?: number; count?: number; last?: string };
export const customer = ({ id = CLIENT, name = CLIENT_NAME, phone = `PW-${id}`, debt = 0, count = 0, last = "1753-01-01" }: Customer = {}) =>
  insert("CLI001", { CliCod: id, CliNom: text(name), CliTel: text(phone), CliEma: "''", CliObs: "''", CliDeu: debt, CliFecUlt: date(last), CliCanRes: count, CliFecAlt: date(day()) });

type Booking = { id: number; date?: string; court?: number; customer?: number; start?: string; end?: string; price?: number; paid?: number; balance?: number; status?: string; payment?: string; reason?: string };
export const booking = ({ id, date: on = FREE, court = 1, customer: c = CLIENT, start = "10:00", end = "11:00", price = 1000, paid = 0, balance, status = "R", payment, reason = "" }: Booking) =>
  insert("RES001", {
    ResNro: id, ResFec: date(on), CanCod: court, ResHorIni: text(start), ResHorFin: text(end), CliCod: c, ResTel: "'099'", ResPre: price, ResPag: paid, ResSal: balance ?? (status === "C" ? 0 : price - paid),
    ResEst: text(status), ResEstPag: text(payment ?? (paid === 0 ? "N" : paid < price ? "P" : "T")), ResMotCan: text(reason), ResObs: "''", ResUsu: "'PRUEBA'", ResFecAlt: date(day()), ResHorAlt: "'10:00:00'", ResFlg: "'N'",
  });

type Payment = { booking: number; line?: number; amount: number; method?: number; date?: string; voided?: boolean };
export const payment = ({ booking: id, line = 1, amount, method = 1, date: on = day(), voided = false }: Payment) =>
  insert("RES001PAGO", { ResNro: id, PagLin: line, PagFec: date(on), PagImp: amount, PagMed: method, PagObs: "''", PagAnu: voided ? "'S'" : "'N'", PagUsu: "'PRUEBA'", PagFecAnu: voided ? date(on) : "'17530101'" });

type Block = { id: number; date?: string; court?: number; start?: string; end?: string };
export const block = ({ id, date: on = FREE, court = 1, start = "10:00", end = "12:00" }: Block) =>
  insert("BLO001", { BloNro: id, CanCod: court, BloFec: date(on), BloHorDes: text(start), BloHorHas: text(end), BloMot: 1, BloObs: "''", BloUsu: "'PRUEBA'" });

export const setNumber = (code: string, last: number) => `UPDATE NUM001 SET NumUlt = ${last} WHERE NumCod = '${code}';`;
export const setCourt = (id: number, { price, status }: { price?: number; status?: "A" | "I" }) =>
  `UPDATE CAN001 SET CanPre = ${price ?? "CanPre"}, CanEst = ${status ? `'${status}'` : "CanEst"} WHERE CanCod = ${id};`;

/** Carga los datos del escenario. */
export const given = (...statements: string[]) => sql(statements.join("\n"));

export const debt = (id = CLIENT) => number(`SELECT CliDeu FROM CLI001 WHERE CliCod = ${id}`);
export const lastNumber = (code: string) => number(`SELECT NumUlt FROM NUM001 WHERE NumCod = '${code}'`);
/** Líneas del log que agregó la prueba, de la más vieja a la más nueva. */
export const newLogs = (program: string) => sql(`SELECT RTRIM(LogUsu), RTRIM(LogTxt), CONVERT(char(10), LogFec, 120), LogHor FROM LOG001 WHERE LogPgm = '${program}' AND LogFec = '${day().replaceAll("-", "")}' ORDER BY LogNro`);
