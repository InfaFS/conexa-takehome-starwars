import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AllExceptionsFilter } from './common/filters/http-exception.filter.js';
import { AppConfigService } from './config/app-config.service.js';

const API_DESCRIPTION = `
API de gestión de películas de Star Wars, con datos sincronizados desde [SWAPI](https://www.swapi.tech).

**Cómo probarla**
1. \`POST /auth/login\` con el admin (\`ADMIN_EMAIL\` / \`ADMIN_PASSWORD\` del \`.env\`) o con un usuario creado en \`POST /auth/signup\` (rol REGULAR).
2. Copiar el \`accessToken\` y cargarlo en **Authorize**.

**Permisos por rol** (se pueden cambiar en runtime desde la base)
| Permiso | REGULAR | ADMIN |
|---|---|---|
| \`movies:list\` | ✅ | ✅ |
| \`movies:read\` (detalle) | ✅ | ❌ (por consigna) |
| \`movies:create\` / \`movies:update\` / \`movies:delete\` | ❌ | ✅ |
| \`movies:sync\` | ❌ | ✅ |
| \`movies:sync-metadata\` (ver \`externalId\` y \`syncLocked\` en el listado) | ❌ | ✅ |

**Easter egg** 🥚: los roles \`JEDI\` y \`SITH\` tienen \`movies:list\` y \`movies:read\`, más \`movies:jedi-commentary\` o \`movies:sith-commentary\`. Con uno de esos permisos, \`GET /movies\` y \`GET /movies/:id\` devuelven la saga desde memoria con un campo extra \`comment\`. Usuarios: \`luke@skywalker.com\` / \`IAmAJedi1!\`, \`yoda@dagobah.com\` / \`DoOrDoNot1!\` (JEDI) y \`anakin@skywalker.com\` / \`IHateSand1!\` (SITH).
`;

/**
 * Configuración HTTP compartida por main.ts y los tests e2e, para que los
 * tests ejerciten exactamente los mismos pipes, filtros y middlewares.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(AppConfigService);

  app.use(helmet());
  const origins = config.get('CORS_ORIGINS');
  app.enableCors({
    origin: origins === '*' ? true : origins.split(',').map((o) => o.trim()),
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Star Wars Movies API')
      .setDescription(API_DESCRIPTION)
      .setVersion('1.0.0')
      .addBearerAuth()
      .build(),
  );
  SwaggerModule.setup('docs', app, document, {
    jsonDocumentUrl: 'docs-json',
    swaggerOptions: { persistAuthorization: true },
  });
}
