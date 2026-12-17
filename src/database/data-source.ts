import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from './database.options.js';

/**
 * DataSource para el CLI de TypeORM (`npm run migration:run`).
 * La aplicación usa las mismas opciones a través de TypeOrmModule.
 */
const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL no está definida');
}

export default new DataSource(buildDataSourceOptions(url));
