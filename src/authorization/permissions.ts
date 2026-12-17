/**
 * Catálogo de permisos. Cada código corresponde a una acción que algún
 * endpoint exige con `@RequirePermissions()`. La asignación de permisos a
 * roles vive en la base (`role_permissions`) y se puede cambiar en runtime
 * (ADR 0001).
 */
export const Permission = {
  MoviesList: 'movies:list',
  MoviesRead: 'movies:read',
  MoviesCreate: 'movies:create',
  MoviesUpdate: 'movies:update',
  MoviesDelete: 'movies:delete',
  MoviesSync: 'movies:sync',
  /** Ver los metadatos de sincronización (externalId, syncLocked) en el listado. */
  MoviesSyncMetadata: 'movies:sync-metadata',
  /** Easter egg (ADR 0005): leer la saga con comentarios Jedi. */
  MoviesJediCommentary: 'movies:jedi-commentary',
  /** Easter egg (ADR 0005): leer la saga con comentarios Sith. */
  MoviesSithCommentary: 'movies:sith-commentary',
} as const;

export type Permission = (typeof Permission)[keyof typeof Permission];

export const Role = {
  Admin: 'ADMIN',
  Regular: 'REGULAR',
  Jedi: 'JEDI',
  Sith: 'SITH',
} as const;

export type Role = (typeof Role)[keyof typeof Role];
