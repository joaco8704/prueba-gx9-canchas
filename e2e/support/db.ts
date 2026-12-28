import { spawn } from "node:child_process";
import { join } from "node:path";
import { createInterface } from "node:readline";

export const database = process.env.E2E_DATABASE ?? "canchas_test";
const server = process.env.E2E_SQL_SERVER ?? "VKMNOTE-207JDEL\\SQLEXPRESS2008R2";
// Estas pruebas borran y restauran tablas: nunca contra la base real.
if (!/^\w+_test$/.test(database)) throw new Error(`La base '${database}' no termina en _test. No se prueba.`);


/** Una conexión abierta. Conectarse tarda un segundo, así que se usa la misma para todo. */
function connect() {
  const child = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(import.meta.dirname, "sql.ps1"), "-Server", server, "-Database", database], { stdio: ["pipe", "pipe", "inherit"] });
  const waiting: ((line: string | null) => void)[] = [];
  createInterface({ input: child.stdout }).on("line", (line) => waiting.shift()?.(line));
  child.on("exit", () => waiting.splice(0).forEach((done) => done(null)));
  return {
    /** Filas como texto, una columna por posición. */
    async run(text: string): Promise<string[][]> {
      const line = await new Promise<string | null>((done) => {
        waiting.push(done);
        child.stdin.write(Buffer.from(`SET NOCOUNT ON; SET XACT_ABORT ON;\n${text}`).toString("base64") + "\n");
      });
      if (line === null) throw new Error("Se cortó la conexión con la base.");
      const answer = JSON.parse(Buffer.from(line, "base64").toString()) as { rows?: string[][]; error?: string };
      if (answer.error) throw new Error(`${answer.error}\n${text.slice(0, 500)}`);
      return answer.rows ?? [];
    },
    /** Lo que haya sin confirmar se deshace. */
    close: () => void child.kill(),
  };
}

let main: ReturnType<typeof connect> | undefined;
export const sql = (text: string) => (main ??= connect()).run(text);
export const scalar = async (text: string) => (await sql(text))[0]?.[0] ?? "";
export const number = async (text: string) => Number(await scalar(text));
export function disconnect() {
  main?.close();
  main = undefined;
}

/** Deja un cliente tomado, como si GeneXus lo estuviera grabando, hasta que se llame a la función que devuelve. */
export async function lockCustomer(id: number) {
  const other = connect();
  await other.run(`BEGIN TRAN; SELECT CliCod FROM CLI001 WITH (UPDLOCK) WHERE CliCod = ${id};`);
  return other.close;
}

// Padres primero: las altas van en este orden y las bajas al revés.
const tables: Record<string, string[]> = {
  NUM001: ["NumCod"], PAR001: ["ParCod"], CAN001: ["CanCod"], CLI001: ["CliCod"], BLO001: ["BloNro"], RES001: ["ResNro"], RES001PAGO: ["ResNro", "PagLin"],
  TMP001: ["TmpUsu", "TmpLin"], MNU001: ["MnuCod"], INF001: ["InfCod"],
};
const copy = (table: string) => `tempdb.dbo.pw_${database}_${table}`;
const match = (keys: string[]) => keys.map((k) => `s.${k} = t.${k}`).join(" AND ");
let restoreSql: string | undefined;

/** Vuelve todas las tablas a la copia. Solo escribe las filas que cambiaron. */
export async function restore() {
  if (!restoreSql) {
    const names = Object.keys(tables);
    const columns = await sql(names.map((t) => `SELECT '${t}', name FROM sys.columns WHERE object_id = OBJECT_ID('${t}')`).join(" UNION ALL "));
    restoreSql = [
      "BEGIN TRAN;",
      ...names.toReversed().map((t) => `DELETE t FROM ${t} t WHERE NOT EXISTS (SELECT 1 FROM ${copy(t)} s WHERE ${match(tables[t])});`),
      `DELETE FROM LOG001 WHERE LogNro NOT IN (SELECT LogNro FROM ${copy("LOG001")});`,
      ...names.flatMap((t) => {
        const set = columns.filter(([table, name]) => table === t && !tables[t].includes(name)).map(([, name]) => `${name} = s.${name}`);
        return [
          `UPDATE t SET ${set.join(", ")} FROM ${t} t JOIN ${copy(t)} s ON ${match(tables[t])} WHERE EXISTS (SELECT t.* EXCEPT SELECT s.*);`,
          `INSERT INTO ${t} SELECT s.* FROM ${copy(t)} s WHERE NOT EXISTS (SELECT 1 FROM ${t} t WHERE ${match(tables[t])});`,
        ];
      }),
      "COMMIT;",
    ].join("\n");
  }
  await sql(restoreSql);
}

export async function takeSnapshot() {
  // Una corrida interrumpida deja su copia: primero se restaura.
  if ((await scalar(`SELECT OBJECT_ID('${copy("LOG001")}')`)) !== "") {
    console.log("La corrida anterior no terminó. Se restaura la base antes de empezar.");
    await restore();
  }
  await dropSnapshot();
  for (const t of Object.keys(tables)) await sql(`SELECT * INTO ${copy(t)} FROM ${t};`);
  // LOG001 va última: si está, la copia está completa. El cast quita la identidad.
  await sql(`SELECT CAST(LogNro AS decimal(10)) LogNro INTO ${copy("LOG001")} FROM LOG001;`);
}

export const dropSnapshot = () => sql(["LOG001", ...Object.keys(tables)].map((t) => `IF OBJECT_ID('${copy(t)}') IS NOT NULL DROP TABLE ${copy(t)};`).join("\n"));
