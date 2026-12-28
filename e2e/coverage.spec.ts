import { expect, test } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Criterios que piden comparar con el sistema viejo: los hace una persona en QA, con los dos abiertos. */
const manual: Record<string, string> = {
  "CONV-0005 CA-1": "Un día con todos los estados contra el legado",
  "CONV-0009 CA-1": "Filtros combinados contra el legado",
  "CONV-0012 CA-1": "Total pendiente contra el legado",
  "CONV-0015 CA-1": "Recaudación contra el legado",
  "CONV-0015 CA-2": "Ocupación y demanda contra el legado",
  "CONV-0018 CA-1": "Indicadores contra el legado",
};

test("Cada criterio (sección 8) y cada escenario (sección 9) de las especificaciones tiene su prueba", () => {
  const specs = join(import.meta.dirname, "../docs/specs");
  const wanted = readdirSync(specs).filter((f) => /^CONV-\d+\.md$/.test(f)).flatMap((file) => {
    const text = readFileSync(join(specs, file), "utf8");
    const criteria = [...text.matchAll(/^- \[.\] (.+)$/gm)].map(([, name], i) => ({ name, key: `CA-${i + 1}` }));
    return [
      // Las etiquetas las recorre ui/etiquetas.spec.ts, y «todos los escenarios» es esta prueba.
      ...criteria.filter(({ name }) => !/^(Las etiquetas respetan|Todos los escenarios)/.test(name)).map((c) => c.key),
      ...[...text.matchAll(/^\| (TC-\d+) \|/gm)].map((m) => m[1]),
    ].map((key) => `${file.slice(0, 9)} ${key}`);
  });
  expect(wanted.length).toBeGreaterThan(150);

  const tested = new Set(
    ["api", "ui"].flatMap((folder) => readdirSync(join(import.meta.dirname, folder)).map((f) => readFileSync(join(import.meta.dirname, folder, f), "utf8")))
      .flatMap((code) => [...code.matchAll(/test\(["`](CONV-\d+)((?: (?:TC|CA)-\d+)+)/g)])
      .flatMap(([, spec, keys]) => keys.trim().split(" ").map((key) => `${spec} ${key}`)),
  );
  expect(wanted.filter((key) => !tested.has(key) && !manual[key]), "Sin prueba").toEqual([]);
  expect([...tested, ...Object.keys(manual)].filter((key) => !wanted.includes(key)), "Pruebas de algo que la especificación no tiene").toEqual([]);
});
