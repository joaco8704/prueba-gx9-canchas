# Turnos de canchas — notas de discovery (GeneXus)

Registro que pide [genexus-notes.md](./genexus-notes.md) antes de leer fuentes. Fecha de confirmación: 2026-12-28.

## Checklist GeneXus

- [x] **Ambiente de UI:** no hay. Es GeneXus 9 **Win** (.NET). El discovery se hizo solo desde la fuente; no se ejecutó la aplicación ni se escribió en la KB o en la base.
- [x] **KB y modelo:** `C:\KBs\GeneXus9\EstimadorMigrador2027`, modelo **Model2 (Prototype)**, `DATAPATH=DATA002\` según `CurrMdl.ini`. Es el único modelo con código generado.
- [x] **Herramienta de lectura:** export `Full.xpz` (Model2, 2026-12-28 09:22), leído directamente, sin MCP.
- [x] **Código generado:** `C:\KBs\GeneXus9\EstimadorMigrador2027\DATA002\*.cs`. Los 78 objetos relevados tienen su `.cs`.
- [x] **Producción:** el usuario confirmó el 2026-12-28 que Model2 es la versión en uso.

## Stack de destino

- Frontend: Next.js (React) con TypeScript.
- Backend: .NET (C#).
- El pedido decía "TypeScript de extremo a extremo" y también backend en .NET. Se interpretó como TypeScript en el frontend y C# en el backend, con los tipos del cliente generados desde el contrato OpenAPI de la API. Confirmado el 2026-12-28.
- Migraciones en `backend/db/migrations`, la ruta que vigila el gate de CI. Si se usa EF Core, hay que generarlas ahí.

## Alcance relevado

78 objetos: 10 transacciones, 33 work panels, 31 procedimientos y 4 reportes, sobre 11 tablas. Se extrajeron 146 reglas: todas confirmadas en la fuente.

- [source-inventory.json](./source-inventory.json)
- [screen-catalog.json](./screen-catalog.json) (derivado de la fuente; `environment: "source-derived"` queda fuera del enum del schema a propósito)
- [cross-reference-matrix.md](./cross-reference-matrix.md) y [cross-reference-matrix.json](./cross-reference-matrix.json)

## Base de datos

Confirmada con introspección de solo lectura el 2026-12-28: [db-snapshot.json](./db-snapshot.json).

- **Servidor:** base `canchas` en `VKMNOTE-207JDEL\SQLEXPRESS2008R2`, SQL Server 2008 R2 Express (10.50.4000). No admite `OFFSET/FETCH`; ver [web-platform.md](../specs/web-platform.md).
- **FKs físicas:** la reorganización crea BLO001→CAN001, RES001→CLI001, RES001→CAN001 y RES001PAGO→RES001.
- **Sin NULL:** todas las columnas son `NOT NULL` y no hay defaults ni triggers. La fecha vacía es `1753-01-01`.
- **Horas como texto:** `char(5)` HH:MM, comparadas como texto; existe el valor `24:00`.
- **Importes:** `money`. **Numeración:** propia, en NUM001; solo LOG001 usa `IDENTITY`.
- **Datos redundantes:** deuda, última reserva y cantidad de reservas en CLI001; pagado, saldo y estado en RES001. Los escriben varios programas con criterios distintos.

## Puntos difíciles de la conversión

- **Procesos que abren pantallas a mitad de camino:** PCAN050, PCIE050, PRES060, PBLO060, PRES070, PCLI050 y RREC090. En web hay que separarlos en pedir datos y después ejecutar.
- **Transacciones abiertas entre pantallas:** el asistente (WRES103 graba, WRES104 confirma) y los pagos (WPAG010). En web no se puede mantener la transacción abierta entre pedidos.
- **Commits ocultos:** PCOM050 y PRES051 confirman al terminar, según el código generado.
- **Validación de superposición triplicada:** PRES050, WRES010 y PRES070.
- **Coexistencia:** 11 programas del legado escriben en RES001 y 6 en CLI001.
- **Programas elegidos en ejecución:** PINF050 (tabla INF001) y WMNU010 (tabla MNU001). El código generado los limita a listas cerradas de 4 y 28 programas.

## Decisiones del 2026-12-28

1. Stack: Next.js con TypeScript y backend .NET (C#).
2. El sistema nuevo se comporta igual que el legado; no se corrigen los comportamientos que parecen defectos, salvo los cambios pedidos en los puntos 7, 8 y 11.
3. Sin login ni perfiles, como hoy.
4. Importación, respaldo, menú parametrizable e informes parametrizados están en uso y se convierten.
5. Model2 es la versión de producción.
6. Se confirmaron las 18 specs propuestas. La importación se incluyó en CONV-0002 y el respaldo en CONV-0018.

7. La importación de clientes procesa un CSV elegido por el usuario (cambia BR-0052 y BR-0053).
8. El respaldo no se convierte (BR-0058).
9. Se aprobó la autenticación integrada de Windows para identificar al usuario.
10. Todo se expone por API y las listas se paginan.
11. El calendario diario muestra todas las canchas activas (cambia BR-0015).
12. `canchas` es la única base: se trata como producción.
13. Las PC comparten un dominio de Windows.
14. Las columnas del CSV son nombre, teléfono, email y observaciones.
15. Los índices y RCSI se deciden al final (PERF-0001).
16. Se aprobaron las 18 specs.

## Datos reales que conviene conocer

- Hay 7 canchas activas, pero el calendario del legado muestra 6. En el sistema nuevo se muestran todas las activas (cambia BR-0015).
- La deuda guardada difiere de la suma de saldos en 4 de 46 clientes.
- La opción 29 del menú (WMNU010) está activa, pero no figura en la lista de 28 programas: no hace nada.

## Pendiente

- En qué servidor del dominio se instala la web.
