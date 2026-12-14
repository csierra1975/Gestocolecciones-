// API pública del módulo identity: lo único que otros módulos pueden importar.
export { IdentityModule } from './identity.module.js';
export {
  BREACHED_PASSWORD_CHECKER,
  type BreachedPasswordChecker,
} from './application/ports/breached-password-checker.js';
export { USER_ROLES, type UserRole } from './domain/user.js';
