# ADR 0004: Arquitectura general y herramientas

## Contexto

La API se construye con NestJS sobre el modelo de datos ([ADR 0001](0001-base-de-datos.md)), la caché ([ADR 0002](0002-cache-en-memoria.md)) y la sincronización ([ADR 0003](0003-sincronizacion-swapi.md)) ya definidos. Tiene que ser fácil de levantar, probar y revisar por alguien que no participó del desarrollo.

## Decisión

### Módulos por dominio

```
src/
├── config/          configuración tipada, validada al arrancar
├── database/        conexión de TypeORM y migraciones (no conoce el dominio)
├── common/          piezas genéricas: SnapshotCache, KeyedLock, filtro de errores, errores de Postgres
├── health/          /health (liveness) y /ready (readiness)
├── users/           entidad User, su repositorio y el modelo AuthenticatedUser
├── authorization/   roles, permisos, PermissionsGuard, caché de permisos por rol y decoradores de acceso
├── auth/            sign-up, login, JWT, guard de autenticación, caché usuario → rol, hashing y seed del admin
├── movies/          entidad Movie, CRUD, MoviesCache, DTOs y mappers de presentación
├── swapi/           adapter HTTP de SWAPI (implementa el puerto MoviesSource)
├── holonet/         easter egg: crons que loguean transmisiones de la saga
├── easter-eggs/     easter egg: roles JEDI y SITH e interceptor de comentarios (ADR 0005)
└── movies-sync/     cálculo de la diferencia, MoviesSyncService, endpoint y cron
```

Los módulos se organizan por dominio, no por tipo de archivo: cada uno expone solo lo que otros necesitan (`exports`) y oculta el resto.

**Dirección de dependencias** (sin ciclos):

```
config, common  ←  database
users  ←  authorization  ←  auth
movies  ←  movies-sync  ←  swapi (adapter del puerto MoviesSource)
movies, auth  ←  easter-eggs (interceptor global; movies no lo conoce)
```

- `common` y `database` no importan nada del dominio. Cada módulo registra sus entidades con `TypeOrmModule.forFeature()` y la conexión usa `autoLoadEntities`.
- El seed del admin vive en `auth`, que ya tiene el hashing, los roles y los usuarios.
- **Acoplamiento aceptado:** `movies-sync` tiene su propio repositorio sobre la entidad `MovieEntity` de `movies`. Necesita operaciones que el CRUD no tiene (leer también las borradas, insertar y actualizar en lote dentro de una transacción con condiciones de bloqueo), y meterlas en `MoviesRepository` mezclaría dos casos de uso. Si el sync creciera, se podría exponer un puerto de escritura desde `movies`.

### Capas

- **Controller:** solo traduce HTTP: DTOs, códigos de estado y documentación de Swagger. No tiene lógica.
- **Service:** reglas de negocio.
- **Repository:** acceso a datos con TypeORM. Ningún controller consulta la base.
- **Puerto/adapter para SWAPI:** la sincronización depende de la interfaz `MoviesSource`, no de un cliente HTTP. En los tests se reemplaza por un fake, y una fuente nueva sería otro adapter.
- La regla central del sync (el cálculo de la diferencia, `computeSyncPlan`) es una función pura, sin dependencias de Nest ni de la base, testeable en milisegundos.

### Seguridad por defecto

Los guards son globales (`APP_GUARD`) y se ejecutan en este orden: rate limit → autenticación (JWT) → permisos. **Toda ruta está cerrada salvo que diga lo contrario:**
- `@Public()` abre una ruta sin autenticación (sign-up, login, health, docs).
- `@RequirePermissions(...)` exige permisos concretos.
- `@AuthenticatedOnly()` permite el acceso a cualquier usuario autenticado (por ejemplo, `GET /auth/me`).
- Una ruta autenticada sin ninguna de estas marcas responde `403`, así que olvidarse de protegerla no la deja abierta.

### Herramientas

| Tema | Elección | Motivo |
|---|---|---|
| Runtime | Node 24 LTS, NestJS 12, TypeScript `strict` | versiones estables actuales |
| Módulos | ESM | los paquetes de Nest 12 son solo ESM |
| Paquetes | npm | viene con Node: quien corrige no necesita instalar nada más |
| Base de datos | PostgreSQL 17 + TypeORM 1.x | ADR 0001 |
| Migraciones | migraciones de TypeORM, se aplican al arrancar | una sola instancia; el esquema nunca se genera con `synchronize` |
| Configuración | `@nestjs/config` + validación con zod | si falta o es inválida una variable, la app no arranca |
| Validación de requests | `class-validator` + `ValidationPipe` global (`whitelist`, `forbidNonWhitelisted`, `transform`) | integrado con Swagger |
| Validación de SWAPI | zod | los datos externos se validan en el borde antes de usarlos |
| JWT | `@nestjs/jwt` (HS256, secreto de 32+ caracteres) | el token lleva solo el `sub` |
| Contraseñas | `scrypt` de `node:crypto` | sin dependencias nativas; el login compara contra un hash ficticio cuando el email no existe, para no revelar por tiempo de respuesta qué emails están registrados |
| HTTP a SWAPI | `fetch` nativo con timeout (`AbortSignal.timeout`) y reintentos con backoff | sin dependencias extra |
| Cron | `@nestjs/schedule` | expresión configurable y desactivable |
| Caché de auth | `@nestjs/cache-manager` con store LRU de `@cacheable/memory` | memoria acotada; ADR 0002 |
| Documentación | `@nestjs/swagger` en `/docs` (JSON en `/docs-json`) | obligatoria según la consigna |
| Logs | `ConsoleLogger` de Nest, en JSON con `NODE_ENV=production` y legible en desarrollo | logs estructurados sin dependencias extra |
| Seguridad HTTP | `helmet`, CORS, `@nestjs/throttler` (límite estricto en sign-up y login) | protección básica y contra fuerza bruta |
| Health | `@nestjs/terminus` | `/health` no toca la base; `/ready` sí |
| Errores | filtro global con formato uniforme; las violaciones de unicidad se traducen a `409` | respuestas consistentes, sin `500` por constraints |
| Tests | Vitest (unitarios) + Supertest contra un Postgres real (e2e) | Vitest es el runner de Nest 12, con una API compatible con Jest |
| Lint y formato | oxlint (con reglas que usan tipos) + Prettier | el linter de Nest 12 |
| Contenedores | Dockerfile multi-stage + docker compose | ver abajo |
| CI | GitHub Actions: lint, formato, build, tests unitarios con cobertura y e2e | |

### Docker compose y Makefile

`docker compose` levanta todo el entorno:

| Servicio | Uso |
|---|---|
| `api` | la aplicación (imagen de producción) |
| `db` | PostgreSQL con volumen persistente |
| `adminer` | interfaz web para la base, útil para cambiar roles y permisos en runtime (ADR 0001) |
| `db-test` | PostgreSQL efímero (en `tmpfs`) para los e2e, en un perfil aparte |

Los puertos se publican solo en `127.0.0.1` (no en `0.0.0.0`): la API, la base y Adminer son accesibles desde la propia máquina y no desde la red local, porque las credenciales de desarrollo son públicas. Entre contenedores se comunican por la red de compose, por nombre de servicio (`db:5432`).

El `Makefile` es el punto de entrada para el día a día, con cinco comandos: `up`, `down` (baja y borra los datos), `restart`, `logs` y `test` (lint, unitarios y e2e dentro de Docker).

### Datos iniciales

- **Roles y permisos:** se cargan con una migración, porque son datos de referencia que el código necesita para funcionar.
- **Usuario administrador:** al arrancar, si están definidas `ADMIN_EMAIL` y `ADMIN_PASSWORD` y el usuario no existe, se crea con el rol `ADMIN`. Es idempotente.
- **Películas:** con `SYNC_ON_STARTUP=true`, se dispara una sincronización en segundo plano al arrancar, para que el catálogo no empiece vacío.

## Alternativas consideradas

- **Jest:** es el runner que suele asociarse a Nest, pero con ESM necesita configuración experimental. Vitest es el runner por defecto de Nest 12 y tiene la misma API (`describe`, `it`, `expect`, mocks con `vi.fn()`).
- **ESLint:** sigue siendo válido; se usa oxlint porque es el que trae Nest 12 y es mucho más rápido.
- **`@nestjs/authentication` y `@nestjs/authorization`:** son los paquetes first-party de Nest 12, pero su modelo de políticas no coincide con el de permisos dinámicos en la base y con la caché ya definidos (ADR 0001 y 0002). Un guard propio deja ese modelo explícito y testeable.
- **`passport-jwt`:** agrega una capa de estrategias que no aporta nada con un único método de autenticación.
- **`bcrypt`:** necesita compilar un módulo nativo (más lento de instalar en imágenes alpine); `scrypt` viene con Node y es igual de adecuado.
- **`@nestjs/axios`:** el `fetch` nativo alcanza para un solo GET.
- **`nestjs-pino`:** el logger de Nest ya emite JSON.
