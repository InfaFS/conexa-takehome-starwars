/** Usuario autenticado tal como lo ven los guards y los controllers (sin hash). */
export interface AuthenticatedUser {
  id: string;
  email: string;
  roleId: string;
  roleName: string;
}
