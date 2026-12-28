# Matriz de cruce — Turnos de canchas

Generada por el agente en la fase de discovery. Equivale a [cross-reference-matrix.json](./cross-reference-matrix.json).

> **Pantallas derivadas de la fuente, sin crawl.** Es GeneXus 9 Win y no hay ambiente navegable. El vínculo es `exact` por construcción y no tiene score, así que todas las filas pasaron por revisión humana: las 18 specs propuestas se confirmaron el 2026-12-28.

## Specs propuestas (18)

Numeradas CONV-0001 a CONV-0018 en `docs/specs/`. Las pantallas de la tercera columna se resuelven dentro de la principal.

| Pantalla principal | Objeto | Incluye | Tipo | Reglas | Procesos y reportes |
|---|---|---|---|---|---|
| SCR-0002 Bloqueos de canchas | OBJ-0002 WBLO010 | TBLO001, WBLO020, WBLO061 | completa | BR-0001…0009, BR-0011…0014 | PBLO051, PBLO060 |
| SCR-0005 Calendario de turnos (diario) | OBJ-0008 WCAL010 | WCAL020 | completa | BR-0015…0022, BR-0124…0125 | PRES052, PRES053 |
| SCR-0010 Canchas | OBJ-0013 WCAN030 | TCAN001, WCAN010, WCAN020, WCAN051 | completa | BR-0023…0037 | PCAN050, PCAN052 |
| SCR-0012 Cierre de caja - efectivo contado | OBJ-0018 WCIE051 | — | liviana | BR-0038…0040 | PCIE050 |
| SCR-0015 Clientes | OBJ-0021 WCLI020 | TCLI001, WCLI010, WCLI030 | completa | BR-0041…0053 | PCLI050, PCLI052, PCLI053, PCLI051 |
| SCR-0019 Informes | OBJ-0036 WINF010 | TINF001, WINF011, WOCU010, WOCU011, WREC010 | completa | BR-0057, BR-0063…0065, BR-0072…0075, BR-0089…0093, BR-0138 | PINF050, POCU050, PCOM054, ROCU090, RREC090, RRES095, PREC050 |
| SCR-0022 Turnos de canchas - Principal | OBJ-0040 WMEN000 | — | completa | BR-0058…0062, BR-0067…0068, BR-0125, BR-0146 | PCOM055, PCOM056, PRES053 |
| SCR-0024 Menú parametrizable | OBJ-0042 WMNU010 | TLOG001, TMNU001, TTMP001 | liviana | BR-0066, BR-0069…0070, BR-0145 | — |
| SCR-0028 Pagos de la reserva | OBJ-0048 WPAG010 | — | completa | BR-0076…0083, BR-0121…0123 | PPAG050, PPAG051, PRES051 |
| SCR-0029 Reservas pendientes de cobro | OBJ-0049 WPAG020 | — | liviana | BR-0084…0085 | — |
| SCR-0030 Parámetros generales | OBJ-0052 TPAR001 | TNUM001 | liviana | BR-0071, BR-0086…0088 | — |
| SCR-0032 Reservas | OBJ-0056 TRES001 | WRES090 | completa | BR-0010, BR-0054…0055, BR-0094…0109, BR-0120…0123 | PRES050, PRES051, PBLO050, PCOM050 |
| SCR-0033 Reserva rápida | OBJ-0057 WRES010 | — | completa | BR-0010, BR-0110…0114, BR-0126…0128 | PRES054, PBLO050 |
| SCR-0034 Detalle de la reserva | OBJ-0058 WRES020 | — | completa | BR-0115, BR-0133…0135, BR-0137 | PRES070, RRES091 |
| SCR-0035 Reservas | OBJ-0059 WRES030 | — | completa | BR-0116…0118, BR-0125, BR-0136, BR-0138 | PRES053, PRES071, RRES095 |
| SCR-0036 Reservas del día | OBJ-0060 WRES031 | — | completa | BR-0119 | PRES055 |
| SCR-0037 Cierre diario - decisión sobre la reserva | OBJ-0068 WRES061 | — | completa | BR-0056, BR-0129…0132 | PRES060, PCOM051 |
| SCR-0039 Asistente de reserva - Paso 1: fecha y cancha | OBJ-0074 WRES101 | WRES102, WRES103, WRES104 | completa | BR-0126…0128, BR-0139…0144 | PRES054 |

## Objetos sin pantalla propia o sin acceso desde el menú

| Objeto | Disparador | Acción sugerida |
|---|---|---|
| OBJ-0029 PCOM052 — Hora HH:MM a minutos | event | Utilidad: se absorbe en el código nuevo |
| OBJ-0030 PCOM053 — Minutos a hora HH:MM | event | Utilidad: se absorbe en el código nuevo |

## Reglas que cambian por decisión del 2026-12-28

El calendario diario muestra todas las canchas activas (BR-0015), la importación pasa a procesar un CSV elegido por el usuario (BR-0052 y BR-0053) y el respaldo no se convierte (BR-0058).

| Regla | Comportamiento del legado |
|---|---|
| BR-0015 | El calendario diario muestra solo las canchas de código 1 a 6, fijas en el código. |
| BR-0052 | La importación lee la tabla temporal del usuario, pero nada la carga desde C:\IMPORTA\CLIENTES.CSV: la llamada al programa externo está comentada también en el código generado. |
| BR-0053 | Por cada teléfono importado que no existe se abre el alta de cliente vacía (no se precargan los datos) y se cuentan altas y existentes. |
| BR-0058 | El respaldo borra el archivo CANCHAS_<día>.BAK del directorio de parámetros, copia ahí C:\DATOS\CANCHAS.MDF e informa que se generó, sin comprobar el resultado. |

## Comportamientos del legado que parecen defectos: se conservan

Están confirmados en la fuente. Decisión del 2026-12-28: el sistema nuevo se comporta igual que el legado, así que ninguno de estos se corrige.

| Regla | Comportamiento |
|---|---|
| BR-0012 | Al mover una reserva solo cambia la cancha: no valida superposición, bloqueo ni estado de la cancha destino, ni recalcula el precio. |
| BR-0013 | Al cancelar por bloqueo se pone estado C y motivo 'Cancha bloqueada', sin recalcular saldo ni deuda del cliente. |
| BR-0021 | La semana arranca el lunes; si la fecha es domingo, la cuenta pasa al lunes siguiente y no al de esa semana. |
| BR-0034 | Esa actualización no filtra por estado (también toca canceladas y cumplidas sin pagos) y no ajusta la deuda del cliente. |
| BR-0080 | Al cobrar se suma al pagado y se recalcula el saldo: con saldo 0 o menor queda Pagada, y si no, Seña. Pisa también los estados Cancelada y Cumplida. |
| BR-0083 | Al anular, el recálculo confirma en la base: la anulación y los pagos pendientes ya no se pueden descartar, contra lo que dice el comentario de la KB. |
| BR-0074 | En la vista por hora solo cuentan las reservas que empiezan en punto entre 08 y 23; las de :30 suman al total pero no a ninguna fila. |
| BR-0092 | La grilla lee la temporal del usuario: hasta presionar Calcular puede mostrar datos de otro informe anterior. |
| BR-0097 | El precio propuesto es el precio por hora de la cancha, sin multiplicar por la duración; el usuario puede cambiarlo. |
| BR-0109 | Al crear una reserva o cambiarle el precio desde esta pantalla, la deuda del cliente no aumenta, porque el saldo ya estaba grabado cuando se calcula la diferencia. Tampoco suma la cantidad de reservas. |
| BR-0111 | La reserva rápida no valida cancha inactiva, fecha pasada ni horario del complejo, a diferencia de la pantalla de reservas. |
| BR-0114 | Al volver del alta se toma el cliente de mayor código, aunque el alta se haya cancelado. |
| BR-0118 | La consulta ignora lo que devuelve el detalle: cancelar desde ahí no tiene efecto (lo mismo pasa en reservas del día). |
| BR-0127 | Con seña la reserva queda en estado Seña y pago parcial, aunque la seña cubra el total. |
| BR-0131 | Cancelar por 'no vino' no recalcula saldo ni deuda del cliente. |
| BR-0135 | El turno fijo no controla bloqueos ni cancha inactiva, y no actualiza deuda ni cantidad de reservas del cliente (hay un TODO en el código). |
| BR-0136 | La exportación de reservas incluye todas las del período, también las canceladas, e ignora los filtros de cancha, cliente y estado. |
| BR-0141 | El asistente controla solo la hora de inicio: con más de 60 minutos puede superponerse con otra reserva o un bloqueo, o terminar después de las 24:00. |
| BR-0138 | El listado de reservas incluye las canceladas, también en los totales de precio y saldo. |
| BR-0143 | El paso 3 graba la reserva sin confirmar, y no vuelve a verificar si el turno sigue libre. |
