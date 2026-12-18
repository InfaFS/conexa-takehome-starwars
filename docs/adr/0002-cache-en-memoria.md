# ADR 0002: Caché en memoria (películas y autorización)

## Contexto

- **Autorización:** cada request autenticado necesita saber si el usuario sigue existiendo, qué rol tiene y qué permisos tiene ese rol (ver [ADR 0001](0001-base-de-datos.md)). Esos datos viven en la base y, como no hay API de gestión, se cambian **directamente en la base**: la aplicación no se entera de esos cambios.
- **Películas:** son el recurso más leído de la API. El catálogo es chico (las películas de SWAPI más las que creen los admins), y casi todas las escrituras pasan por la propia API (CRUD y sincronización).
- La aplicación corre en **una sola instancia**.

## Decisión

### 1. Caché en la memoria del proceso, sin Redis

Toda la caché vive en la memoria del proceso de Node. Con una sola instancia, una caché distribuida como Redis suma infraestructura, latencia de red y un punto de falla, sin ningún beneficio.

### 2. Un componente genérico: `SnapshotCache<K, V>`

Las películas y el mapa rol → permisos tienen la misma forma: un **catálogo chico que se guarda completo en memoria** y se refresca periódicamente. Se implementa una sola clase genérica que resuelve:

- **Almacenamiento:** un `Map<K, V>` con el snapshot completo, que se carga desde una función `loader` provista por quien lo usa.
- **TTL:** cuando vence, el snapshot se vuelve a cargar.
- **Recarga única:** si varios requests piden una recarga al mismo tiempo, todos esperan la misma promesa en vuelo (no se lanzan N queries).
- **Contador de versión:** cada escritura sobre el snapshot incrementa la versión. Una recarga registra la versión al empezar, y si al terminar cambió (hubo una escritura mientras leía de la base), **descarta su resultado y vuelve a cargar**. Así evita pisar el mapa con datos más viejos que una escritura reciente. Aunque Node es de un solo hilo, esta carrera puede ocurrir entre dos `await`.
- **Copias:** se devuelven copias de los valores, nunca las referencias internas, para que ningún consumidor modifique la caché por accidente.
- **Política configurable** de expiración y de falla (ver la tabla siguiente).

`MoviesCache` y `RolePermissionsCache` se construyen sobre este componente, que se testea a fondo una sola vez.

### 3. Políticas por caché

| Caché | Implementación | Escrituras desde la API | Al vencer el TTL | Si la recarga falla |
|---|---|---|---|---|
| **Películas** | `SnapshotCache` (`Map<movieId, Movie>`) | *write-through* + versión | 5 min, *stale-while-revalidate* | se sigue sirviendo el snapshot anterior y se loguea el error |
| **Rol → permisos** | `SnapshotCache` (`Map<roleId, Set<permissionCode>>`) | no hay API | 60 s, el request espera la recarga | `503`, *fail closed* |
| **Usuario → rol** | `@nestjs/cache-manager` con un store LRU acotado, una clave por usuario (`auth:user:{id}`) | no hay API | 60 s por clave | `503`, *fail closed* |

Los TTL se configuran por variables de entorno (`MOVIES_CACHE_TTL`, `AUTH_CACHE_TTL`), y el máximo de usuarios cacheados con `AUTH_CACHE_MAX_USERS`.

#### Películas

- **Carga inicial** al arrancar la aplicación (`onApplicationBootstrap`), para no empezar con el catálogo vacío.
- Solo contiene películas **no borradas** (`deleted_at IS NULL`).
- **Detalle que no está en el snapshot:** se consulta la base por id y, si existe, se incorpora. Cubre una película insertada directamente en la base antes de que venza el TTL.
- **Crear, editar o borrar (write-through):** cuando la base confirma la escritura, se actualiza o elimina **esa entrada** con el dato que devolvió la base, y se incrementa la versión. **El mapa se toca solo después de que la base confirma**: si la escritura falla, la caché no cambia.
- **Exclusión mutua por película:** el contador de versión protege una *recarga* frente a una escritura, pero no ordena **dos escrituras entre sí**. Cada request actualiza la caché cuando le llega la respuesta de la base, y esas respuestas pueden llegar en otro orden que el de las escrituras: un PATCH tardío podía revivir una película recién borrada, o dejar la versión vieja de otro PATCH. Por eso las operaciones sobre una misma película (PATCH, DELETE y la lectura de un detalle que cae a la base) corren de a una con un lock por id (`KeyedLock`, en `common/concurrency`): la escritura en la base y la actualización de la caché quedan juntas, en orden. Ids distintos siguen en paralelo.
  - *Descartado:* comparar `updated_at` en la caché. Postgres lo completa con `CURRENT_TIMESTAMP` (la hora de inicio de la transacción, no la de la escritura) y JavaScript lo trunca a milisegundos, justo la resolución en la que chocan dos escrituras concurrentes.
  - Es un lock en memoria, válido con **una sola instancia**, igual que la caché que protege. No resuelve que dos admins editen el mismo campo (gana el último): eso es concurrencia optimista sobre la fila, otra decisión.
  - **Trade-off: consistencia a cambio de throughput sobre una misma película.** Las operaciones sobre un mismo id se encolan: con muchas escrituras concurrentes sobre la misma película, cada una espera a las anteriores (latencia que crece con la cola) y la cola vive en memoria sin límite ni timeout. Una consulta lenta a la base demora a todas las que vienen detrás. Se acepta porque el supuesto del dominio es **pocas escrituras por película**: las hacen unos pocos admins y el sync, y la contención real sobre un mismo id es rara. Las lecturas que salen de la caché (el caso común) no pasan por el lock, y películas distintas no se bloquean entre sí. Si ese supuesto dejara de valer (muchas escrituras sobre el mismo recurso), convendría invalidar la entrada en lugar de escribirla (la próxima lectura va a la base) o resolver el orden con una versión por fila, sin serializar.
- **Sincronización con SWAPI:** al terminar, recarga completa, porque pueden cambiar varias películas a la vez.
- **TTL con *stale-while-revalidate*:** cuando vence, el request se responde con el snapshot actual y la recarga corre en segundo plano, así ningún request espera la query. El TTL solo existe para incorporar los cambios hechos directamente en la base; los que pasan por la API ya se reflejan en el momento.
- **Si la recarga falla:** para un catálogo de lectura, un dato con algunos minutos de antigüedad es preferible a un error.
- Se usa un `Map` propio y no `cache-manager` porque hace falta operar sobre el catálogo completo (listar y, más adelante, filtrar y paginar), y `cache-manager` es un almacén clave-valor.

#### Autorización (rol → permisos y usuario → rol)

- Los permisos de todos los roles se cargan con **una sola query** (join de `roles`, `role_permissions` y `permissions`). Se guardan como `Set` para chequearlos en O(1).
- **Sin *stale-while-revalidate*:** si el dato venció, el request espera la recarga. Servir el dato viejo mientras se recarga estiraría sin límite la ventana de riesgo aceptada.
- **Fail closed:** si no se pueden cargar los permisos, se responde `503` y no se autoriza con datos vencidos. Ante la duda, se deniega.
- El JWT lleva **solo el `sub`** (id del usuario), nunca el rol ni los permisos. Así, un cambio en la base se aplica dentro del TTL y no recién cuando vence el token.
- La caché está encapsulada en la implementación de `PermissionsProvider`: ni el guard ni los controllers saben que existe.

#### Usuario → rol: caché por clave y acotada

A diferencia de los roles, los usuarios **no** se cargan completos: la tabla puede crecer sin límite. Se cachea **por clave y bajo demanda**: un usuario entra recién cuando hace un request, y su entrada vence a los 60 s.

El store por defecto de `cache-manager` (un `Map` de Keyv) **no tiene límite de tamaño** y solo borra una entrada vencida cuando alguien la vuelve a pedir: la entrada de un usuario que no volvió quedaría en memoria para siempre, y la caché crecería con cada usuario distinto que pasó por la API. Por eso se configura con el store en memoria de `@cacheable/memory`:

- **LRU con máximo** (`AUTH_CACHE_MAX_USERS`, 10.000 por defecto): al superarlo se descarta el usuario usado hace más tiempo. Que un usuario salga de la caché solo cuesta una consulta a la base en su próximo request.
- **Barrido periódico** (cada 60 s) de las entradas vencidas, aunque nadie las pida.

Así la memoria queda acotada por tamaño y por tiempo. Si los usuarios *activos a la vez* superaran el máximo, habría más consultas a la base, pero la memoria no crecería. `UserAuthCache` solo usa la API de `cache-manager`, así que cambiar el store, por ejemplo a Redis con `@keyv/redis`, no lo toca.

Con las cachés cargadas, ni la autorización ni la lectura de películas consultan la base. La única excepción es el detalle de un id que no está en el snapshot (por ejemplo, uno inexistente, que termina en `404`).

## Riesgo aceptado

Como los cambios de roles y permisos se hacen directamente en la base, tardan **hasta 60 segundos** en aplicarse. En particular, si a un rol se le **revoca** un permiso, o un usuario cambia de rol o es eliminado, puede seguir usando el acceso anterior durante esa ventana. Se acepta este riesgo en la etapa actual, a cambio de no consultar la base en cada request.

**Mitigación:** con `AUTH_CACHE_TTL=0` la caché de autorización se desactiva y cada request consulta la base, con consistencia inmediata.

## Supuestos

- **Una sola instancia.** Con varias, cada una actualizaría solo su propio snapshot en las escrituras de películas y los snapshots quedarían desincronizados. Habría que pasar a una caché compartida (Redis) o invalidar entre instancias con pub/sub. Para la caché de usuarios alcanza con cambiar el store de `cache-manager`.
- **La cantidad de roles es chica**, así que el mapa rol → permisos se guarda completo. Los usuarios no: van en una caché por clave, acotada por `AUTH_CACHE_MAX_USERS`.
- **Pocas escrituras concurrentes sobre una misma película.** Las operaciones sobre un mismo id se serializan (ver *Exclusión mutua por película*); con mucha contención sobre el mismo recurso, la latencia de esas escrituras crecería.
- **El catálogo de películas es chico.** Si llegara a miles de registros, mantenerlo completo en memoria dejaría de convenir, y habría que cachear por clave o paginar contra la base.

## Alternativas consideradas

- **Sin caché:** consistencia inmediata y menos piezas, a costa de consultar la base en cada request. Sigue disponible para la autorización con `AUTH_CACHE_TTL=0`.
- **Redis:** solo aporta valor con varias instancias; con una sola es infraestructura sin beneficio.
- **Invalidar y recargar todo en cada escritura de películas:** más simple que el write-through, pero hace una query completa por cada escritura. Con el contador de versión, el write-through es seguro y más barato.
- **Invalidación por `LISTEN/NOTIFY` de Postgres:** triggers en `users` y `role_permissions` avisan a la aplicación, que invalida la caché en el momento, incluso ante cambios manuales en la base. Elimina la ventana de riesgo, pero suma una conexión dedicada, manejo de reconexión y triggers en las migraciones.

## Evolución

- Si se agrega una API para gestionar roles y permisos, esos endpoints invalidarán las entradas afectadas en el momento.
- Para eliminar la ventana de riesgo también ante cambios manuales en la base: invalidación por `LISTEN/NOTIFY`.
- Con más de una instancia: Redis o pub/sub, como se describe en los supuestos.
