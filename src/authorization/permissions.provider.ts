/**
 * Fuente de los permisos de cada rol. El guard depende de esta abstracción y
 * no sabe de dónde salen los datos ni si están cacheados (ADR 0001 y 0002).
 */
export abstract class PermissionsProvider {
  abstract getPermissionsForRole(roleId: string): Promise<ReadonlySet<string>>;
}
