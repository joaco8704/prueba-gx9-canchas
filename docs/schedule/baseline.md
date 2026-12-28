# Cronograma base — Turnos de canchas

**Estado: aprobado por el usuario el 2026-12-28.** Con esto empieza el desarrollo por la etapa 0.

Son horas de trabajo de un equipo, tomadas de la tabla de referencia de convert.ia ([README](./README.md), sección 1). La tabla está **sin calibrar**: el histórico central todavía no tiene proyectos cerrados. Si el código lo escribe un agente, estas horas no miden su tiempo; el plazo lo marcan la revisión y la validación.

## Totales

| Concepto | Horas |
|---|---:|
| Desarrollo | 272 |
| QA y pruebas de caracterización | 104 |
| **Total** | **376** |

No hay presupuesto ni cantidad de sprints: faltan la tarifa por hora y la capacidad del equipo.

## Por spec

| Spec | Nombre | Pantalla / Negocio / Datos | Dev | QA | Total | Origen |
|---|---|---|---:|---:|---:|---|
| SETUP-0001 | Setup del proyecto | — | 34 | 4 | 38 | ajuste |
| CONV-0001 | Canchas | medium / medium / medium | 14 | 6 | 20 | tabla |
| CONV-0002 | Clientes | medium / medium / medium | 18 | 8 | 26 | ajuste |
| CONV-0003 | Reservas | high / high / medium | 28 | 11 | 39 | ajuste |
| CONV-0004 | Bloqueos de canchas | medium / medium / medium | 14 | 6 | 20 | tabla |
| CONV-0005 | Calendario de turnos | high / medium / low | 16 | 6 | 22 | ajuste |
| CONV-0006 | Reserva rápida | medium / medium / medium | 14 | 6 | 20 | tabla |
| CONV-0007 | Asistente de reserva | medium / high / medium | 22 | 9 | 31 | tabla |
| CONV-0008 | Detalle de la reserva | medium / medium / medium | 14 | 6 | 20 | tabla |
| CONV-0009 | Consulta y listado de reservas | medium / low / low | 8 | 3 | 11 | ajuste |
| CONV-0010 | Reservas del día | low / low / low | 4 | 2 | 6 | tabla |
| CONV-0011 | Pagos de la reserva | medium / high / medium | 22 | 9 | 31 | tabla |
| CONV-0012 | Reservas pendientes de cobro | low / low / low | 4 | 2 | 6 | tabla |
| CONV-0013 | Cierre de caja | low / medium / low | 6 | 3 | 9 | tabla |
| CONV-0014 | Cierre diario de reservas | medium / medium / medium | 14 | 6 | 20 | tabla |
| CONV-0015 | Informes | high / medium / low | 16 | 6 | 22 | ajuste |
| CONV-0016 | Menú parametrizable | low / low / low | 4 | 2 | 6 | tabla |
| CONV-0017 | Parámetros y numeradores | low / low / low | 4 | 2 | 6 | tabla |
| CONV-0018 | Tablero principal | medium / low / low | 8 | 3 | 11 | ajuste |
| PERF-0001 | Prueba de carga, índices y RCSI | — | 8 | 4 | 12 | ajuste |

### Ajustes

- **SETUP-0001:** Estimado a mano: la tabla no cubre el setup.
- **CONV-0002:** Fila medium/medium/medium de la tabla, más 4+2 h por la importación CSV con vista previa, que el legado no tiene.
- **CONV-0003:** high/high/medium no figura en la tabla: fila medium/high/medium (22+9) más el paso de pantalla medium→high (+6/+2).
- **CONV-0005:** high/medium/low no figura en la tabla: fila high/medium/medium (20+8) menos el paso de datos medium→low (−4/−2).
- **CONV-0009:** medium/low/low no figura en la tabla: fila low/low/low (4+2) más el paso de pantalla low→medium (+4/+1).
- **CONV-0015:** high/medium/low no figura en la tabla: fila high/medium/medium (20+8) menos el paso de datos medium→low (−4/−2).
- **CONV-0018:** medium/low/low no figura en la tabla: fila low/low/low (4+2) más el paso de pantalla low→medium (+4/+1).
- **PERF-0001:** Estimado a mano: datos de prueba, medición, scripts de índices y RCSI.

### SETUP-0001

- Estructura Next.js y .NET, contrato OpenAPI y tipos generados: 8 h
- Acceso a SQL Server 2008 R2, modelo de las tablas y paginación por cursor: 10 h
- Autenticación de Windows y publicación bajo una misma dirección: 6 h
- CI con pruebas y gate de migraciones destructivas: 4 h
- Base de pruebas separada y ambientes: 6 h
- QA: 4 h

## Orden de entrega

Cada etapa depende solo de las anteriores.

| Etapa | Items | Horas |
|---:|---|---:|
| 0 | SETUP-0001 Setup del proyecto | 38 |
| 1 | CONV-0001 Canchas<br>CONV-0002 Clientes<br>CONV-0017 Parámetros y numeradores | 52 |
| 2 | CONV-0003 Reservas | 39 |
| 3 | CONV-0004 Bloqueos de canchas<br>CONV-0006 Reserva rápida<br>CONV-0011 Pagos de la reserva<br>CONV-0014 Cierre diario de reservas | 91 |
| 4 | CONV-0005 Calendario de turnos<br>CONV-0008 Detalle de la reserva<br>CONV-0013 Cierre de caja | 51 |
| 5 | CONV-0007 Asistente de reserva<br>CONV-0009 Consulta y listado de reservas<br>CONV-0010 Reservas del día<br>CONV-0012 Reservas pendientes de cobro<br>CONV-0018 Tablero principal | 65 |
| 6 | CONV-0015 Informes<br>CONV-0016 Menú parametrizable | 28 |
| 7 | PERF-0001 Prueba de carga, índices y RCSI | 12 |

El calendario, el tablero y los informes se pueden mostrar al negocio al terminar su etapa, sin esperar al final.

## Qué no incluye

- Despliegue en producción, gestión del proyecto y contingencia.
- Actualización de SQL Server 2008 R2.
- Corrección de los comportamientos del legado que se decidió conservar.

## Aprobación

| Fecha | Aprobado por | Observaciones |
|---|---|---|
| 2026-12-28 | Usuario | 376 horas, empezando por la etapa 0. También autorizó crear la base `canchas_test`. |
