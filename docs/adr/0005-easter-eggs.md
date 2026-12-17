# ADR 0005: Easter eggs (HoloNet y comentarios Jedi/Sith)

**Estado:** aceptada

## Contexto

La consigna invita a ser creativo. Queríamos sumar algo divertido que además mostrara decisiones de diseño: extender el comportamiento **sin modificar el núcleo** (`movies`), aprovechar el modelo de permisos en la base y poder quitarlo sacando un módulo.

## Decisión

### 1. HoloNet: logs periódicos

`HolonetModule` registra tres crons con `SchedulerRegistry`, que loguean una transmisión al azar con el contexto `HoloNet`: trilogía original (cada 15 min), precuelas (cada 20 min) y era Disney (cada hora, con la opinión editorial de que "no es lo mismo"). Al arrancar emite una, para que se vea sin esperar. El azar se recibe como parámetro, así que los tests son deterministas.

### 2. Comentarios por facción: decide el permiso, no el rol

**Datos** (migración `1734400000003`):

| Rol | Permisos |
|---|---|
| `JEDI` | `movies:list`, `movies:read`, `movies:jedi-commentary` |
| `SITH` | `movies:list`, `movies:read`, `movies:sith-commentary` |

El seed crea `luke@skywalker.com` y `yoda@dagobah.com` (JEDI) y `anakin@skywalker.com` (SITH). La lógica idempotente del seed del admin se extrajo a `UserSeeder.ensureUser()` en `auth`, que usan los dos seeds.

**Comportamiento:** si quien pide `GET /movies` o `GET /movies/:id` tiene un permiso de comentario, la respuesta no sale de la base. Sale de la saga completa en memoria (episodios I a IX), con los mismos campos de siempre más un `comment` en el tono de la facción, en inglés.

**Dónde se decide:** en `ForceCommentaryInterceptor`, un interceptor global (`APP_INTERCEPTOR`) del módulo `easter-eggs`.

```
Throttler → JwtAuthGuard → PermissionsGuard (deja request.permissions) → ForceCommentaryInterceptor → MoviesController
                                                                          └─ ¿list o findOne y tiene permiso de facción?
                                                                             sí → saga en memoria con comentario
                                                                             no → sigue al controller (base)
```

- **Mira el permiso, no el rol.** Es el mismo criterio que `movies:sync-metadata`: un permiso también puede decidir qué datos se muestran. El rol solo agrupa permisos. Si se le da `movies:sith-commentary` a `REGULAR` desde la base, todos los regulares ven la versión Sith, sin tocar código (hay un test e2e de esto).
- **No hace consultas extra:** usa los permisos que el `PermissionsGuard` ya resolvió.
- **Precedencia:** si alguien tiene los dos permisos, gana Sith. Es una regla explícita (`FACTION_PERMISSIONS`) y tiene su test.
- **Los guards corren antes:** la autenticación y el permiso de cada ruta se aplican igual. Los Jedi y Sith no pueden escribir, y sin `movies:read` no ven el detalle.
- **`movies` no se modifica:** no sabe que el easter egg existe. El interceptor identifica los handlers por referencia (`MoviesController.prototype.list` y `findOne`), no por ruta en texto, así que un cambio de path no lo rompe en silencio. Reutiliza los mappers de `movies`, de modo que la respuesta tiene la misma forma.
- **El id del detalle se valida en el interceptor:** el `ParseUUIDPipe` del controller no llega a correr. Con un id inválido responde 400 y con uno desconocido, 404. Los ids son UUIDs fijos por episodio (`5a6a0000-0000-4000-8000-00000000000N`), así que el detalle se pide con los ids del listado.

## Consecuencias

- **Contraseñas públicas en un repo público.** Es a propósito, para que se pueda probar. El riesgo es bajo: son usuarios de solo lectura que ven datos inventados. En un entorno real se borrarían esos usuarios o se revertiría la migración.
- **La saga de las facciones ignora la base:** no refleja altas, ediciones ni la sincronización. Es el objetivo.
- **Si alguien agrega otro endpoint de lectura,** el interceptor no lo cubre, porque solo conoce `list` y `findOne`. Para un easter egg es aceptable.
- **`comment` no figura en el schema de Swagger** de las respuestas, porque eso implicaría tocar los DTOs de `movies`. Está explicado en la descripción de la API, en Swagger.
- **Quitarlo:** sacar `EasterEggsModule` y `HolonetModule` de `AppModule`. Los roles y permisos quedan en la base sin efecto.

## Alternativas consideradas

- **Puerto `MovieCatalog` con un resolver por usuario en `movies`:** se implementó primero y se descartó. Obligaba al controller a conocer al usuario para leer, dejaba lectura y escritura asimétricas y metía en el núcleo tres conceptos (puerto, override y resolver) con un único uso, además de un módulo `@Global()` y una inyección opcional.
- **Decidir por nombre de rol:** mezcla autorización con presentación y no se puede cambiar desde la base sin tocar código.
- **Elegir por email del usuario:** no usa el modelo de permisos y no se puede administrar en runtime.
- **Provider con scope `REQUEST`:** el scope se propaga a toda la cadena de dependencias y crea instancias en cada request.
