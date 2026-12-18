# ADR 0001: Base de datos, esquema y modelo de autorización

**Estado:** aceptada

## 1. Motor y ORM: PostgreSQL + TypeORM

**Decisión:** PostgreSQL como base de datos, accedida mediante TypeORM (`@nestjs/typeorm`).

**Motivación:**
- El dominio es estructurado y relacional: usuarios con un rol y películas con un esquema fijo.
- La sincronización con SWAPI necesita ser idempotente: una restricción `UNIQUE` sobre el identificador de SWAPI garantiza en la propia base que una misma película nunca se importe dos veces (cómo se aplican los cambios se define en el [ADR 0003](0003-sincronizacion-swapi.md)).
- La integridad la garantiza la propia base (email único, claves foráneas, `NOT NULL`), como complemento de las validaciones de la capa de aplicación.
- Los datos semiestructurados de SWAPI (listas de URLs) se pueden guardar en `text[]`/`jsonb` si hiciera falta.
- TypeORM es la integración documentada oficialmente por NestJS, con entidades por decoradores, repositorios inyectables (fáciles de mockear en tests) y migraciones.

**Alternativas consideradas:**
- *MongoDB:* conviene para guardar documentos de SWAPI sin modelar, pero no aporta ventajas a un CRUD con roles y restricciones de unicidad.
- *Prisma:* muy buena experiencia de desarrollo, pero su integración con Nest no es nativa y suma configuración sin beneficios concretos para este alcance.

**Lineamientos:** el esquema, los roles y el catálogo de permisos se cargan con migraciones (no `synchronize: true`). El usuario administrador se crea con un seed al arrancar, porque sus credenciales vienen del `.env`.

## 2. Esquema de usuarios y autorización

![Diagrama entidad-relación](../diagrams/er.jpg)

Fuente: [`docs/diagrams/er.dot`](../diagrams/er.dot) (Graphviz).

```
users ──role_id (FK, N:1)──> roles ──N:M──> permissions
                                 (role_permissions)
```

**roles**
| columna | tipo | notas |
|---|---|---|
| id | uuid PK | |
| name | varchar UNIQUE | `ADMIN`, `REGULAR` (y `JEDI`, `SITH`, ver [ADR 0005](0005-easter-eggs.md)) |
| description | varchar NULL | |
| created_at / updated_at | timestamptz | |

**permissions**
| columna | tipo | notas |
|---|---|---|
| id | uuid PK | |
| code | varchar UNIQUE | `movies:list`, `movies:read`, `movies:create`, … |
| description | varchar | |

**role_permissions**
| columna | tipo | notas |
|---|---|---|
| role_id | uuid FK → roles | PK compuesta `(role_id, permission_id)`, `ON DELETE CASCADE` |
| permission_id | uuid FK → permissions | `ON DELETE CASCADE` |

**users**
| columna | tipo | notas |
|---|---|---|
| id | uuid PK | |
| email | varchar | normalizado a minúsculas; único por `UNIQUE (LOWER(email))` |
| password_hash | varchar | hash scrypt (`scrypt$<costo>$<salt>$<hash>`), nunca se expone |
| role_id | uuid FK → roles, `NOT NULL` | `ON DELETE RESTRICT`: no se puede borrar un rol con usuarios asignados |
| created_at / updated_at | timestamptz | |

**Índices:**
- Los generan automáticamente las PK y las restricciones `UNIQUE`: `roles.name`, `permissions.code` y la PK compuesta de `role_permissions`. Esta última también cubre las búsquedas por `role_id` solo, por ser la primera columna.
- **`users(role_id)`:** Postgres no indexa las FK por sí solo. Sin este índice, el chequeo del `ON DELETE RESTRICT` recorre toda la tabla.
- **`role_permissions(permission_id)`:** lo usa el `ON DELETE CASCADE` desde `permissions`; la PK compuesta no lo cubre porque `permission_id` es su segunda columna.
- **`UNIQUE (LOWER(email))`** en `users`, en lugar de un `UNIQUE` simple: la base garantiza que no haya emails duplicados que solo difieran en mayúsculas, aunque la aplicación igual normaliza el email.

Con este volumen de datos, los índices no cambian el rendimiento. Se agregan por integridad y buena práctica sobre las FK; no se crean índices especulativos, porque cada uno encarece las escrituras.

**Supuesto:** cada usuario tiene **un único rol** (no simultáneos); por eso la relación es una FK en `users` y no una tabla `user_roles`.

## 3. Esquema de películas

**movies**
| columna | tipo | notas |
|---|---|---|
| id | uuid PK | |
| external_id | varchar NULL, `UNIQUE` | id de la película en la fuente externa (SWAPI); `NULL` = creada manualmente por un admin |
| sync_locked | boolean `NOT NULL DEFAULT false` | `true` = la sincronización no modifica esta película |
| title | varchar `NOT NULL` | |
| episode_id | int NULL | las películas creadas a mano pueden no tener número de episodio |
| director | varchar `NOT NULL` | |
| producer | varchar `NOT NULL` | |
| release_date | date `NOT NULL` | |
| opening_crawl | text NULL | |
| created_at / updated_at | timestamptz `NOT NULL` | |
| deleted_at | timestamptz NULL | soft delete (`@DeleteDateColumn` de TypeORM) |

**Decisiones:**
- **Soft delete:** borrar una película solo completa `deleted_at`. Se conserva el historial y la fila sigue existiendo, así que la sincronización puede reconocer que una película de SWAPI fue borrada a propósito.
- **`sync_locked`:** permite excluir películas puntuales de la sincronización, por ejemplo para que no se pisen las correcciones manuales de un admin. La lógica de la sincronización se define en su propio ADR.
- **`external_id` único, con una sola fuente:** la restricción `UNIQUE (external_id)` es válida **porque SWAPI es la única fuente externa**. Un id externo solo es único dentro de su fuente: si se agregara otra, se incorporaría una columna `external_source` con `UNIQUE (external_source, external_id)` y un `CHECK` que exija que ambas columnas sean `NULL` o que ambas tengan valor.
- La restricción `UNIQUE` abarca **todas las filas, incluidas las borradas**, para que una película borrada no pueda volver a crearse con el mismo `external_id`. Postgres admite varios `NULL` en un `UNIQUE`, así que las películas creadas a mano no chocan entre sí.
- Quedan fuera del modelo las listas de URLs que devuelve SWAPI (`characters`, `planets`, `starships`, etc.), porque no aportan a la gestión de películas.
- El listado se sirve desde la caché en memoria ([ADR 0002](0002-cache-en-memoria.md)) y no tiene paginación ni filtros, así que no hay índices para él. Si se agregaran, se definirían junto con esa consulta.

---

## 4. Autorización: roles y permisos en la base de datos

**Decisión:** los endpoints no preguntan por roles, sino que exigen **permisos** (`@RequirePermissions('movies:create')`). Cada usuario tiene un rol (FK `users.role_id`) y los permisos de cada rol se guardan **en la base** (`role_permissions`), de modo que el acceso de un rol se puede cambiar **en runtime, sin recompilar ni redeployar**.

Un `PermissionsGuard` toma el usuario autenticado, resuelve los permisos de su rol y valida que tenga los que requiere el endpoint. La resolución de permisos está detrás de una abstracción (`PermissionsProvider`), cuya implementación lee de la base; el guard y los controllers no conocen el origen de los datos.

**Qué es fijo y qué es editable:**
- El **catálogo de permisos** lo define el código (cada permiso corresponde a un endpoint que lo chequea) y se carga por seed/migración. Agregar un permiso implica agregar un endpoint, y por lo tanto un deploy.
- Los **roles** `ADMIN` y `REGULAR` se cargan por migración (`JEDI` y `SITH` también, ver [ADR 0005](0005-easter-eggs.md)).
- Lo editable en runtime es **qué permisos tiene cada rol** y **qué rol tiene cada usuario**.
- **Por ahora no hay API** para crear roles ni asignar permisos: los cambios se hacen directamente en la base. Queda como evolución natural del diseño.

**Otros lineamientos:**
- Un permiso también puede controlar **qué datos se muestran**, no solo qué endpoints se usan. `movies:sync-metadata` (asignado a ADMIN) agrega `externalId` y `syncLocked` a cada ítem del listado de películas. El `PermissionsGuard` deja los permisos ya resueltos en el request (`@CurrentPermissions()`), así que el handler no los vuelve a consultar.
- El sign-up siempre asigna el rol `REGULAR`, buscado por nombre; nadie puede registrarse como admin. El primer `ADMIN` se crea por seed.

**Alternativas consideradas:**
- *Roles puros (`@Roles(ADMIN)`):* más simple, pero acopla la regla de negocio a cada endpoint.
- *Permisos en un mapa en código:* más simple, pero cada cambio de acceso requiere recompilar y redeployar.
- *Permisos por usuario (`user_permissions`):* más flexible, pero no se necesita y complica el razonamiento sobre accesos.
- *ABAC con CASL:* aporta valor con reglas sobre los datos (ownership); este dominio no las tiene.
