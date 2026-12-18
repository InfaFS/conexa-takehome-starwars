# Star Wars Movies API

API REST en **NestJS** para gestionar un catálogo de películas, con datos sincronizados desde la API pública de Star Wars ([SWAPI](https://www.swapi.tech)). Incluye autenticación con **JWT**, autorización por **roles y permisos guardados en la base** (editables en runtime), caché en memoria, sincronización con SWAPI por endpoint y cron, tests unitarios y e2e, y documentación con **Swagger**.

> Las decisiones de diseño, con su motivación y las alternativas descartadas, están en [`docs/adr/`](docs/adr/README.md).

---

## Qué levanta

Todo corre en Docker:

| Parte | Dónde | Qué es |
|---|---|---|
| **API** | http://localhost:3000 | La aplicación NestJS |
| **Swagger** | **http://localhost:3000/docs** | Documentación interactiva: se pueden probar todos los endpoints desde el navegador |
| **Contrato OpenAPI** | http://localhost:3000/docs-json · [`docs/openapi.json`](docs/openapi.json) | La especificación de la API en JSON, importable en Postman |
| **Base de datos** | `localhost:5432` | PostgreSQL 17 en un contenedor, con los datos en un volumen. Usuario, contraseña y base: `starwars` |
| **Adminer** | http://localhost:8080 | Cliente web de la base, para ver los datos o cambiar roles y permisos en runtime. Servidor `db`, usuario, contraseña y base `starwars` |

---

## Al arrancar

La API:
1. aplica las migraciones (esquema, roles y permisos),
2. crea el **usuario administrador** definido en el `.env`,
3. **sincroniza las películas de SWAPI** en segundo plano, así que el catálogo no arranca vacío.

**Credenciales del admin** (de `.env.example`): `admin@starwars.com` / `Admin12345!`

---

## Cómo probarla

Requisitos: **Docker** con Docker Compose y **make**.

| Comando | Qué hace |
|---|---|
| `make up` | Crea el `.env` si no existe, construye la imagen y levanta API + Postgres + Adminer |
| `make down` | Baja todo y **borra los datos** |
| `make restart` | Reinicia el entorno conservando los datos |
| `make logs` | Logs de la API |
| `make test` | Lint + tests unitarios + e2e |

### Con Swagger
1. Abrir http://localhost:3000/docs.
2. `POST /auth/login` con las credenciales del admin, o registrar un usuario regular con `POST /auth/signup` y loguearse con él.
3. Copiar el `accessToken`, apretar **Authorize** y pegarlo.

### Con curl

```bash
# Registrar un usuario regular y loguearse
curl -s -X POST localhost:3000/auth/signup -H 'content-type: application/json' \
  -d '{"email":"luke@rebellion.org","password":"MayTheForce1"}'
REGULAR=$(curl -s -X POST localhost:3000/auth/login -H 'content-type: application/json' \
  -d '{"email":"luke@rebellion.org","password":"MayTheForce1"}' | jq -r .accessToken)

# Token del admin
ADMIN=$(curl -s -X POST localhost:3000/auth/login -H 'content-type: application/json' \
  -d '{"email":"admin@starwars.com","password":"Admin12345!"}' | jq -r .accessToken)

curl -s localhost:3000/movies -H "authorization: Bearer $REGULAR"              # listar
curl -s localhost:3000/movies/<id> -H "authorization: Bearer $REGULAR"         # detalle (solo regulares)
curl -s -X POST localhost:3000/movies/sync -H "authorization: Bearer $ADMIN"   # sincronizar (solo admin)
curl -s -X POST localhost:3000/movies -H "authorization: Bearer $ADMIN" -H 'content-type: application/json' \
  -d '{"title":"Rogue One","director":"Gareth Edwards","producer":"Kathleen Kennedy","releaseDate":"2016-12-16"}'
```

---

## Endpoints

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/auth/signup` | público | Registro. Siempre crea usuarios `REGULAR` |
| POST | `/auth/login` | público | Login: devuelve el JWT |
| GET | `/auth/me` | autenticado | Usuario actual, con su rol y permisos |
| GET | `/movies` | `movies:list` | Listado: `id`, `title`, `episodeId`, `releaseDate` y `director`. Con `movies:sync-metadata` (admin) suma `externalId` y `syncLocked` |
| GET | `/movies/:id` | `movies:read` | Detalle con todos los datos de la película (sin metadatos de sincronización): **solo usuarios regulares** |
| POST | `/movies` | `movies:create` | Crear película: solo admin |
| PATCH | `/movies/:id` | `movies:update` | Actualizar película: solo admin |
| DELETE | `/movies/:id` | `movies:delete` | Eliminar película (soft delete): solo admin |
| POST | `/movies/sync` | `movies:sync` | Sincronizar con SWAPI: solo admin |
| GET | `/` | público | Bienvenida: `{ status: "ok", message: "Welcome to a galaxy far, far away...", docs: "/docs" }` |
| GET | `/health` · `/ready` | público | Liveness · readiness (verifica la base) |

Los errores siempre tienen el mismo formato:

```json
{ "statusCode": 403, "error": "FORBIDDEN", "message": "...", "path": "/movies/...", "timestamp": "..." }
```

---

## Autenticación y autorización

![Modelo de datos: usuarios, roles, permisos y películas](docs/diagrams/er.jpg)

Cada usuario tiene **exactamente un rol** (N:1) y cada rol tiene **muchos permisos** a través de `role_permissions` (N:M). `movies` es independiente. Fuente del diagrama: [`docs/diagrams/er.dot`](docs/diagrams/er.dot).

- **JWT** (HS256) que lleva **solo el id del usuario**. En cada request se resuelven el usuario actual, su rol y los permisos de ese rol, así que cambiarle el rol a alguien o eliminarlo tiene efecto sin esperar a que venza el token.
- **Permisos, no roles:** los endpoints exigen permisos (`@RequirePermissions('movies:create')`), y la asignación de permisos a cada rol vive en la base (`role_permissions`). Para **cambiar accesos en runtime, sin redeploy**, alcanza con editar esa tabla, por ejemplo desde Adminer:

  ```sql
  -- Darle al admin acceso al detalle de las películas
  INSERT INTO role_permissions (role_id, permission_id)
  SELECT r.id, p.id FROM roles r, permissions p
  WHERE r.name = 'ADMIN' AND p.code = 'movies:read';
  ```

  El cambio se aplica en hasta 60 segundos (`AUTH_CACHE_TTL`; con `0` se aplica de inmediato). Ver [ADR 0002](docs/adr/0002-cache-en-memoria.md).
- **Cerrado por defecto:** toda ruta exige autenticación salvo las marcadas `@Public()`, y una ruta autenticada que no declara permisos responde `403`.
- **Login sin filtración de información:** un email inexistente y una contraseña incorrecta responden igual y tardan lo mismo.
- Contraseñas con **scrypt**, **rate limiting** más estricto en signup/login, **helmet** y CORS configurable.

---

## Sincronización con SWAPI

Por endpoint (`POST /movies/sync`), por **cron** (`SYNC_CRON`, por defecto todos los días a las 03:00 UTC) y al arrancar (`SYNC_ON_STARTUP`). Reglas ([ADR 0003](docs/adr/0003-sincronizacion-swapi.md)):

- Toda película de SWAPI que no esté **bloqueada** (`syncLocked`) ni **borrada** existe en la base y coincide con SWAPI: se crea o se actualiza.
- **El bloqueo es explícito:** al editar una película (`PATCH /movies/:id`) se envía `syncLocked: true` para que el sync no pise la corrección. Si se edita sin bloquearla, el próximo sync la sobrescribe con los datos de SWAPI. Si se omite `syncLocked`, el bloqueo queda como estaba, y se desbloquea con `syncLocked: false`. Cuando se edita una película de SWAPI sin bloquearla, la respuesta incluye un aviso en `warnings`.
- Una película **borrada** no se revive.
- Las películas que desaparecen de SWAPI no se tocan, y las creadas a mano nunca se modifican.
- Se aplica en una transacción. Si SWAPI falla (con timeout y reintentos con backoff), no se modifica nada y el endpoint responde `502`. Si ya hay un sync en curso, responde `409`.

El endpoint devuelve un resumen de lo que realmente se aplicó:

```json
{ "created": 6, "updated": 0, "unchanged": 0, "skippedLocked": 0, "skippedDeleted": 0, "missingInSource": 0 }
```

---

## Easter eggs 🥚

([ADR 0005](docs/adr/0005-easter-eggs.md)). Ninguno de los dos modifica el módulo `movies`.

**Comentarios Jedi y Sith.** Hay dos roles más, `JEDI` y `SITH`. Leen como un `REGULAR` y además tienen el permiso `movies:jedi-commentary` o `movies:sith-commentary`. Con uno de esos permisos, `GET /movies` y `GET /movies/:id` **no usan la base**: devuelven la saga completa (9 episodios) desde memoria, con un campo `comment` en el tono de la facción.

| Email | Contraseña | Rol |
|---|---|---|
| `luke@skywalker.com` | `IAmAJedi1!` | JEDI |
| `yoda@dagobah.com` | `DoOrDoNot1!` | JEDI |
| `anakin@skywalker.com` | `IHateSand1!` | SITH |

```json
{ "id": "5a6a0000-0000-4000-8000-000000000005", "title": "The Empire Strikes Back", "episodeId": 5,
  "releaseDate": "1980-05-17", "director": "Irvin Kershner",
  "comment": "I am your father. Best plot twist in the galaxy, and I delivered it myself." }
```

Lo decide un **interceptor** (`ForceCommentaryInterceptor`) que mira el **permiso**, no el rol, después de que corren los guards. Si a `REGULAR` le das `movies:sith-commentary` desde la base, todos los regulares ven la versión Sith. Si alguien tiene los dos permisos, gana Sith.

**HoloNet.** Tres crons loguean transmisiones de la saga con el contexto `HoloNet`: trilogía original (cada 15 min), precuelas (cada 20 min) y era Disney (cada hora, con opiniones un tanto controversiales :P). Al arrancar se emite una, para verla sin esperar: `make logs`.

---

## Tests

```bash
make test        # todo en Docker: lint + unitarios + e2e
```

- **Unitarios** (`src/**/*.spec.ts`): lógica de negocio y casos borde: guards de autenticación y permisos, caché (TTL, recargas concurrentes, contador de versión, escrituras concurrentes sobre la misma película), cálculo del plan de sincronización, cliente de SWAPI (reintentos, validación), servicios y configuración.
- **E2E** (`test/*.e2e-spec.ts`): la aplicación completa contra un **Postgres real**, con SWAPI reemplazado por un fake. Cubren la matriz de acceso por rol (401/403 en cada endpoint), el CRUD, las validaciones, el soft delete, los cambios de permisos en runtime y todas las reglas del sync.
- **CI:** GitHub Actions corre lint, formato, build y ambas suites en cada push ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

Los tests usan **Vitest**, el runner por defecto de NestJS 12, con una API compatible con Jest.

---

## Arquitectura

```
src/
├── config/          variables de entorno validadas con zod al arrancar
├── database/        conexión de TypeORM y migraciones
├── common/          piezas genéricas: SnapshotCache, KeyedLock, filtro de errores
├── health/          /health y /ready
├── users/           entidad y repositorio de usuarios
├── authorization/   roles, permisos, PermissionsGuard y decoradores de acceso
├── auth/            signup, login, JWT, guard de autenticación, hashing y seed del admin
├── movies/          CRUD de películas, caché del catálogo, DTOs y mappers
├── swapi/           adapter HTTP de SWAPI
├── holonet/         easter egg: logs periódicos de la saga
├── easter-eggs/     easter egg: roles JEDI y SITH, interceptor de comentarios
└── movies-sync/     plan de sincronización (función pura), servicio, endpoint y cron
```

- Módulos por dominio y capas **controller → service → repository**. Los controllers solo traducen HTTP.
- Dependencias en una sola dirección: `users ← authorization ← auth` y `movies ← movies-sync ← swapi`. `common` y `database` no conocen el dominio.
- La sincronización depende de un **puerto** (`MoviesSource`); SWAPI es un adapter intercambiable, y en los tests se usa un fake.
- La lógica crítica son **funciones puras** (el plan de sincronización), testeables sin base ni red.

### Inversión de control e inyección de dependencias

**Inversión de control:** la aplicación no crea sus objetos ni decide cuándo se ejecutan. Lo hace Nest: arma cada clase con sus dependencias, corre los guards, interceptores y filtros en cada request, y llama a los hooks de arranque (`onApplicationBootstrap`). Cada clase **declara lo que necesita en el constructor** y recibe instancias ya construidas, así que no sabe cómo se crean ni con qué implementación concreta.

Dónde se usa, y para qué:

| Caso | Cómo | Qué se gana |
|---|---|---|
| **Fuente de películas** | `MoviesSyncService` depende de la clase abstracta `MoviesSource` (el puerto). `SwapiModule` registra `SwapiClient` con `{ provide: MoviesSource, useFactory }` | **Inversión de dependencias:** el puerto vive en `movies-sync` (quien lo usa) y `swapi` lo implementa, no al revés. Los e2e cambian SWAPI por un fake con `overrideProvider(MoviesSource)`, y otra fuente sería otro adapter |
| **Permisos por rol** | `PermissionsGuard` depende de `PermissionsProvider`. `AuthorizationModule` lo resuelve con `{ provide: PermissionsProvider, useExisting: RolePermissionsCache }` | El guard no sabe si los permisos vienen de la base, de una caché o de otro servicio |
| **Guards globales** | `APP_GUARD` registra rate limit → JWT → permisos para toda la app | Los controllers no tienen que acordarse de protegerse: todo cerrado por defecto |
| **Easter egg** | `APP_INTERCEPTOR` registra `ForceCommentaryInterceptor` desde su propio módulo | Cambia la respuesta de `movies` **sin que `movies` lo sepa**. Se quita sacando el módulo |
| **Caché de usuarios** | `UserAuthCache` recibe el token `CACHE_MANAGER`; el store se elige en `AuthModule` | Pasar a Redis es cambiar el store, sin tocar `UserAuthCache` |
| **Configuración** | Todo lee de `AppConfigService`, un wrapper tipado de `ConfigService` | Un solo lugar con las variables validadas; en los tests se reemplaza por un objeto simple |
| **Acceso a datos** | Los repositorios reciben `Repository<Entity>` con `@InjectRepository` y `DataSource` con `@InjectDataSource` | Los services dependen de repositorios propios, que en los tests unitarios se mockean con `useValue` |
| **Crons** | La sincronización y HoloNet reciben `SchedulerRegistry` y registran sus jobs en runtime | La expresión del cron sale de la configuración, y se puede desactivar |

Fuera del contenedor, las dependencias **no deterministas se pasan por parámetro**: el reloj de `SnapshotCache`, la espera entre reintentos de `SwapiClient` y el azar de HoloNet. Así los tests controlan el tiempo y el azar sin esperas reales ni resultados aleatorios.

| ADR | Tema |
|---|---|
| [0001](docs/adr/0001-base-de-datos.md) | PostgreSQL + TypeORM, esquema, índices y modelo de permisos |
| [0002](docs/adr/0002-cache-en-memoria.md) | Caché en memoria de películas y autorización |
| [0003](docs/adr/0003-sincronizacion-swapi.md) | Reglas de sincronización con SWAPI |
| [0004](docs/adr/0004-arquitectura-y-herramientas.md) | Arquitectura y herramientas |
| [0005](docs/adr/0005-easter-eggs.md) | Easter eggs: HoloNet y comentarios Jedi/Sith |

---

## Configuración

Todas las variables están en [`.env.example`](.env.example) (`make up` lo copia a `.env`). Las más relevantes:

| Variable | Default | Descripción |
|---|---|---|
| `JWT_SECRET` | — | Secreto del JWT (mínimo 32 caracteres) |
| `JWT_EXPIRES_IN` | `1h` | Vigencia del token |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | — | Admin creado al arrancar, si no existe |
| `AUTH_CACHE_TTL` | `60` | TTL (s) de la caché de autorización; `0` la desactiva |
| `AUTH_CACHE_MAX_USERS` | `10000` | Máximo de usuarios en la caché de autorización (LRU) |
| `MOVIES_CACHE_TTL` | `300` | TTL (s) de la caché de películas |
| `SYNC_CRON_ENABLED` / `SYNC_CRON` | `true` / `0 3 * * *` | Cron de sincronización (UTC) |
| `SYNC_ON_STARTUP` | `false` (`true` en el `.env.example`) | Sincronizar al arrancar |
| `SWAPI_TIMEOUT_MS` / `SWAPI_RETRIES` | `10000` / `2` | Timeout y reintentos hacia SWAPI |
| `THROTTLE_LIMIT` / `THROTTLE_AUTH_LIMIT` | `100` / `10` | Requests por minuto por IP (general / signup y login) |

---

## Supuestos e interpretación de la consigna

- **Detalle de película solo para usuarios regulares:** se respeta al pie de la letra, así que el admin recibe `403`. Como los permisos viven en la base, darle acceso es un `INSERT` (ver arriba).
- **Listado de películas:** requiere estar autenticado (permiso `movies:list`, que tienen ambos roles).
- **Un rol por usuario.** El signup siempre asigna `REGULAR`; el primer admin sale del seed.
- **Una sola instancia:** las cachés, el lock del sync y el cron viven en memoria. Los ADR describen qué cambiaría con varias instancias.
- **Por ahora no hay API** para gestionar roles y permisos ni para restaurar películas borradas: se hace directamente en la base con sus trade offs correspondientes.
