# API, paginación y performance: reglas comunes

Se aplica a todas las specs (CONV-0001 a CONV-0018). Aprobado el 2026-12-28, salvo los índices y RCSI, que se deciden al final del proyecto. Los valores marcados como propuesta se ajustan con las mediciones.

## Datos verificados en la base `canchas`

| Dato | Valor | Consecuencia |
|---|---|---|
| Motor | SQL Server 2008 R2 Express, 10.50.4000 | No existe `OFFSET/FETCH` |
| EF Core 10: `Skip/Take` | Falla: `Incorrect syntax near 'OFFSET'` | No se usa `Skip` |
| EF Core 10: `Where` + `Take` | Funciona | Paginación por cursor |
| Cifrado de la conexión | TLS 1.0, con advertencia del driver | Riesgo de seguridad y de compatibilidad futura |
| Volumen | 2.786 reservas, 3.269 pagos, 46 clientes | Hoy el volumen no es el problema |
| Índice por fecha de reserva o de pago | No existe | Las consultas por fecha recorren toda la tabla |
| RCSI (lecturas que no esperan a las escrituras) | Desactivado | Una lectura común puede quedar esperando al legado |

La prueba se hizo con .NET 10, Microsoft.Data.SqlClient 8.0.0 y EF Core 10. EF Core 11 requiere .NET 11.

## 1. API

- Toda la funcionalidad se expone en la API de .NET, bajo `/api/v1`. El frontend no accede a la base ni contiene reglas de negocio.
- El contrato OpenAPI se genera desde el backend, y los tipos de TypeScript se generan desde ese contrato en CI.
- Errores en formato Problem Details, con un código estable y el mensaje del legado.
- Las operaciones de varios pasos se envían completas en un solo pedido y usan una sola transacción, salvo los commits separados que las specs conservan.

## 2. Paginación

- Todas las listas que pueden crecer se paginan en el servidor: 50 filas por defecto y 200 como máximo (propuesta).
- **Por cursor:** el pedido lleva el último valor visto y la consulta pide las filas siguientes con `TOP`. El tiempo no crece al avanzar.
- Orden: el del legado, con la clave primaria como desempate. Ejemplo: `ResFec, ResNro`.
- Respuesta: `{ items, nextCursor }`. La pantalla ofrece «Cargar más» o carga al desplazarse; no hay salto a una página numerada.
- **Los totales se calculan sobre todo el filtro, nunca sobre la página**, en un pedido aparte (`/summary`). Aplica a historial del cliente, pendientes de cobro y recaudación.
- No se paginan los calendarios, que tienen tamaño fijo, ni los reportes para imprimir, que incluyen todo el período.

## 3. Timeouts y procesos largos

El riesgo principal no es el volumen, sino los bloqueos y las operaciones fila por fila.

- **Bloqueos del legado durante la coexistencia.** El asistente, los pagos y el cierre diario dejan transacciones abiertas mientras el usuario decide. Una escritura web sobre esas filas espera. Las escrituras usan un `LOCK_TIMEOUT` de 5 segundos (propuesta) y responden «Otro usuario está modificando este dato», en vez de agotar el tiempo del pedido.
- **Lecturas.** El legado lee con `NOLOCK`. Para no quedar esperando las listas y el calendario leen con `NOLOCK`, como el legado: pueden mostrar datos sin confirmar. Al final del proyecto se decide si se activa RCSI, que lo evita. El modo de lectura se define en un solo lugar para poder cambiarlo.
- **Nunca** se deja una transacción abierta entre dos pedidos.
- **Procesos masivos** (aumento de precios, recálculo de deudas, informes): sentencias por conjunto en lugar de fila por fila, con el mismo resultado.
- Con el volumen actual responden dentro del pedido. Si alguno supera 5 segundos en las pruebas, pasa a segundo plano: la API devuelve un identificador y la pantalla consulta el avance.
- Importación CSV: máximo 5 MB y 5.000 filas (propuesta), con validación previa y grabado por lotes.

## 4. Consultas

- **Sin consultas por fila.** El calendario legado consulta el estado celda por celda: 96 celdas por día. En la prueba, 192 consultas tardaron 49 ms y 2 consultas tardaron 5 ms, con la base en la misma máquina. Con red de por medio cada consulta suma su propia espera.
- Las listas piden solo las columnas que muestran.
- Filtros en SQL. El legado filtra en memoria en varios informes.
- Las columnas `char` se comparan con parámetros del mismo tipo, para no perder el uso del índice.
- Búsqueda de clientes: espera de 300 ms al escribir y cancelación del pedido anterior. Buscar por parte del nombre no puede usar índice; con 46 clientes no es un problema.

### Índices propuestos (no creados)

Son cambios aditivos en una base compartida con el legado. **Decisión del 2026-12-28: no se crean por ahora**; se revisan en PERF-0001 con mediciones. El código no depende de ellos.

| Tabla | Columnas | Para qué |
|---|---|---|
| RES001 | ResFec, CanCod, ResHorIni | Calendario, superposición, reservas del día, tablero |
| RES001PAGO | PagFec | Caja, tablero, recaudación |
| BLO001 | BloFec, CanCod | Calendario y validación de bloqueos |
| CLI001 | CliTel | Teléfono repetido e importación. No puede ser único: ya hay un teléfono duplicado |

## 5. Concurrencia

- **Doble clic y reintentos:** las altas y los pagos llevan una clave de idempotencia para no grabar dos veces. Se guarda en memoria por 10 minutos, lo que alcanza con un solo servidor web. Si se instala más de uno, hay que moverla a un lugar compartido.
- **Edición simultánea:** si el registro cambió desde que se abrió, se avisa y no se pisa.
- **Tabla temporal de informes (TMP001):** se separa por usuario, así que dos pestañas del mismo usuario comparten datos. Es el comportamiento del legado y se conserva.

## 6. Usuario sin login

- El navegador se identifica con la autenticación integrada de Windows. Se graba el nombre sin dominio, hasta 10 caracteres, como los datos existentes.
- La identidad no pasa de forma confiable a través del servidor de Next.js. El navegador debe llegar directo a la API de .NET, con las dos aplicaciones publicadas bajo la misma dirección.
- La API usa una cuenta de servicio con permisos mínimos sobre la base.
- El usuario confirmó que las PC comparten un dominio. El equipo donde está la base no pertenece a ninguno, así que la web debe instalarse en un servidor del dominio. **Pendiente:** cuál.

## 7. Base de datos y pruebas

- `canchas` es la única base existente: se trata como producción. Ninguna prueba automática ni de desarrollo escribe en ella.
- Pruebas de API y de pantalla con Playwright (`e2e/`), por especificación. `e2e/coverage.spec.ts` falla si a un criterio o escenario le falta su prueba, y lista los seis criterios que se comparan a mano con el legado. `e2e/ui/etiquetas.spec.ts` compara las etiquetas con la tabla «Controls» y lista las diferencias aceptadas; una es general: las pantallas que ahora son páginas no tienen botón «Cerrar».
- Las pruebas usan `canchas_test`, con la misma estructura y datos inventados.

## 8. Frontend

- Caché corta para canchas y parámetros; sin caché para disponibilidad, saldos y pagos.
- El calendario se refresca al volver a la pestaña y cada 60 segundos (propuesta).
- Las listas largas dibujan solo las filas visibles.
- Respuestas comprimidas.

## 9. Medición

| Objetivo (propuesta) | Límite, percentil 95 |
|---|---|
| Listas y calendario | 500 ms |
| Alta de reserva o pago | 1 s |
| Informe de un año | 5 s |

- Se mide con 100.000 reservas generadas en una base de prueba aparte, nunca en `canchas`.
- CI falla si una lista supera un número fijo de consultas.
- Registro de duración por pedido y por consulta, sin datos personales.
