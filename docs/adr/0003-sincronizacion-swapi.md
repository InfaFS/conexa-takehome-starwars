# ADR 0003: Sincronización de películas con SWAPI

## Contexto

La API mantiene su propio catálogo de películas en Postgres (ver [ADR 0001](0001-base-de-datos.md)). SWAPI (`https://www.swapi.tech/api/films`) es una **fuente externa de solo lectura**: la API nunca funciona como proxy, y SWAPI solo se consulta durante la sincronización. Así el catálogo sigue disponible aunque SWAPI esté caído o lento.

Las películas importadas se identifican por `external_id` (el `uid` de SWAPI). Un admin puede excluir una película de la sincronización (`sync_locked`) o borrarla (soft delete, `deleted_at`).

## Decisión

### Regla de sincronización

Para cada película que devuelve SWAPI:

| Situación en la base | Acción |
|---|---|
| No existe ninguna fila con ese `external_id` | **Crear** |
| Existe con `sync_locked = true` | **Ignorar** |
| Existe con `deleted_at` con fecha (borrada) | **Ignorar**: el sync nunca revive una película borrada |
| Existe, sin bloqueo y activa, con diferencias | **Actualizar** los campos que provienen de SWAPI |
| Existe, sin bloqueo y activa, sin diferencias | Nada |

Dicho de otra forma: **toda película de SWAPI que no esté bloqueada ni borrada tiene que existir en la base y coincidir con SWAPI**.

`sync_locked` y `deleted_at` son **conceptos independientes**, y cualquiera de los dos alcanza para que el sync ignore la película:
- `sync_locked = true` significa "no tocar esta película" (por ejemplo, para conservar correcciones manuales).
- `deleted_at` con fecha significa "la película fue borrada". Borrar **no** modifica `sync_locked`. Si la película se restaura (`deleted_at = NULL`) y no está bloqueada, vuelve a sincronizarse normalmente. **Por ahora no hay API para restaurar**: se hace directamente en la base.

**Bloqueo explícito al editar:** el bloqueo es una decisión del admin en cada edición, no un efecto automático. En `PATCH /movies/:id` se envía `syncLocked`:
- `syncLocked: true`: la película queda bloqueada y la sincronización no pisa la edición.
- `syncLocked: false`: se desbloquea y vuelve a sincronizarse.
- Si se omite, el bloqueo queda como estaba (semántica de `PATCH`). En una película no bloqueada, eso significa que **la próxima sincronización sobrescribe la edición** con los datos de SWAPI.
- Para que eso no pase por olvido, cuando se editan datos de una película de SWAPI que queda sin bloquear, la respuesta del `PATCH` incluye un aviso en `warnings`. No es un error: el admin puede querer un cambio temporal.

**Películas que desaparecen de SWAPI:** las filas con `external_id` que ya no aparecen en la respuesta **no se modifican ni se borran**. Borrar datos a partir de un cambio en un sistema externo es riesgoso; se informan en el resultado (`missingInSource`).

Las películas creadas por un admin (`external_id = NULL`) nunca son alcanzadas por la sincronización.

### Algoritmo

1. Se obtienen todas las películas de SWAPI con un único request a `/api/films`, que ya devuelve las propiedades completas.
2. Se **valida la forma de la respuesta**. Si no tiene la forma esperada, se aborta la sincronización completa, sin importar datos parciales.
3. Se leen de la base todas las películas con `external_id` (las que vinieron de SWAPI), **incluidas las borradas**. Con ellas se calcula también `missingInSource`.
4. La diferencia (qué crear, qué actualizar, qué ignorar) se calcula **en memoria, con una función pura**. Esto permite testear con tests unitarios toda la lógica de decisión sin depender de la base ni de SWAPI.
5. Los cambios se aplican **en una sola transacción**: la sincronización se aplica completa o no se aplica.
6. Al confirmarse la transacción, se **recarga la caché de películas** (ver [ADR 0002](0002-cache-en-memoria.md)).

### Resultado

Cada ejecución produce un resumen, que el endpoint devuelve y que el cron registra en el log:

```json
{ "created": 0, "updated": 0, "unchanged": 0, "skippedLocked": 0, "skippedDeleted": 0, "missingInSource": 0 }
```

El resumen informa **lo que realmente se aplicó, no lo planificado**. Si una película se bloquea o se borra entre el cálculo del plan y la escritura, su `UPDATE` no afecta filas (lo impide el `WHERE`). En ese caso se consulta su estado actual dentro de la misma transacción y se cuenta como `skippedLocked` o `skippedDeleted`, no como `updated`.

### Disparadores

- **Endpoint `POST /movies/sync`**, protegido con el permiso `movies:sync`.
- **Cron** (`@nestjs/schedule`, en UTC): expresión configurable con `SYNC_CRON` (por defecto `0 3 * * *`) y desactivable con `SYNC_CRON_ENABLED`.
- **Al arrancar**, con `SYNC_ON_STARTUP=true`: corre en segundo plano, así el arranque no espera a SWAPI.

Los tres invocan el mismo `MoviesSyncService`: el controller, el cron y el arranque solo son formas distintas de dispararlo.

### Concurrencia

Solo puede haber una sincronización en curso. Como la aplicación corre en una sola instancia, alcanza con un flag en memoria. Si se pide una sincronización mientras otra está corriendo, el endpoint responde `409 Conflict` y el cron omite esa ejecución.

### Resiliencia frente a SWAPI

- **Timeout** en el request (`SWAPI_TIMEOUT_MS`, 10 s por defecto).
- **Reintentos** acotados (`SWAPI_RETRIES`, 2 por defecto) con backoff exponencial (500 ms, 1 s, …) ante errores de red, timeouts, `5xx` o `429`. Otros `4xx` no se reintentan.
- Si SWAPI sigue fallando o la respuesta es inválida, la sincronización se aborta sin modificar nada: el endpoint responde `502 Bad Gateway` y el cron registra el error. El resto de la aplicación no se ve afectado.

## Alternativas consideradas

- **Proxy a SWAPI en cada request:** sin datos propios no habría CRUD ni control de acceso sobre el catálogo, y la disponibilidad de la API dependería de SWAPI.
- **Bloquear automáticamente al editar** (decisión inicial, reemplazada): protegía las correcciones sin que el admin tuviera que pensarlo, pero no permitía hacer un cambio temporal que el sync después restaure, y ocultaba el bloqueo detrás de un efecto secundario. Con el bloqueo explícito, el admin decide en cada edición; el costo es que, si se olvida de enviar `syncLocked: true`, el próximo sync pisa su edición.
- **Que borrar una película también la bloquee:** unifica los dos conceptos, pero impide restaurar una película y que vuelva a sincronizarse sin un segundo paso. Se mantienen independientes.
- **Upsert directo con `INSERT ... ON CONFLICT DO UPDATE`:** es más corto, pero la regla de ignorar las películas bloqueadas o borradas queda escondida en SQL y es más difícil de testear. Calcular la diferencia en memoria deja la lógica explícita y testeable.
- **Borrar las películas que desaparecen de SWAPI:** se descarta por riesgo de pérdida de datos.
- **Advisory lock de Postgres para la concurrencia:** necesario solo con varias instancias; queda como evolución junto con los supuestos del ADR 0002.
