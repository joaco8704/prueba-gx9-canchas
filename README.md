# Turnos de canchas — conversión GeneXus 9 Win → Next.js + .NET

Conversión con el framework convert.ia (ver `AGENTS.md`).

**Fase actual:** desarrollo. Las etapas 0 (preparación), 1 (Canchas, Clientes, Parámetros y numeradores), 2 (Reservas), 3 (Bloqueos, Reserva rápida, Pagos y Cierre diario), 4 (Calendario, Detalle de la reserva y Cierre de caja), 5 (Asistente, Consulta de reservas, Reservas del día, Pendientes de cobro y Tablero) y 6 (Informes y Menú parametrizable) están programadas y falta revisarlas. Queda PERF-0001 (índices y RCSI), que necesita autorización. El estado de cada tarea se lleva en [docs/sprints/tickets.xlsx](docs/sprints/tickets.xlsx).

## Cómo correrlo

Requiere .NET SDK 10, Node 24 y acceso al SQL Server con tu usuario de Windows.

```
npm install
npm install --prefix frontend
npm run dev
```

Abrir http://localhost:5200. La API recibe todos los pedidos: atiende `/api/v1` y pasa el resto a Next.js (puerto 3200). No uses el 3200 directamente, porque ahí no está la API.

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas del backend contra `canchas_test`. Restauran las tablas al terminar: no cargues datos en esa base mientras corren |
| `npm run e2e` | Pruebas de API y de pantalla con Playwright, según los criterios de las especificaciones. `npm run e2e:api` y `npm run e2e:ui` corren una parte |
| `npm run e2e:report` | Abre el informe de la última corrida, con capturas y pasos de lo que falló |
| `npm run check` | Lint, tipos y compilación de la web, y tipos de las pruebas |
| `npm run api:types` | Compila la API y regenera su contrato y los tipos de TypeScript |

### Pruebas con Playwright

- Usan la aplicación abierta en el puerto 5200; si no hay ninguna, la levantan. Requieren Edge y tu sesión de Windows, así que no corren en GitHub.
- Trabajan sobre `canchas_test` y restauran las tablas después de cada prueba. No cargues datos en esa base ni corras `npm test` al mismo tiempo.
- El título de cada prueba dice qué cubre: `CONV-0003 TC-14` es ese escenario de la sección 9 y `CONV-0003 CA-1` el primer criterio de la sección 8. Para correr una: `npx playwright test -g "CONV-0003 TC-14"`.

## Base de datos

- `canchas` es la única base real y la usa el sistema actual. **No se usa para desarrollar ni probar**: fuera de producción, la API no arranca si el nombre de la base no termina en `_test`.
- `canchas_test` tiene la misma estructura y datos inventados. Se crea con `backend/db/test/create-test-db.ps1`, que no modifica una base existente.
- Los cambios de estructura van en `backend/db/migrations/` y solo pueden agregar, nunca quitar ni renombrar.

## Documentación

- Notas de la KB: [docs/discovery/kb-notes.md](docs/discovery/kb-notes.md)
- Matriz de cruce: [docs/discovery/cross-reference-matrix.md](docs/discovery/cross-reference-matrix.md)
- API, paginación y performance: [docs/specs/web-platform.md](docs/specs/web-platform.md)
