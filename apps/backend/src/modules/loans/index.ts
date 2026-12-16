// API pública del módulo loans: lo único que otros módulos pueden importar.
export { LoansModule } from './loans.module.js';
// Puerto que los tests de la aplicación completa sustituyen por un fake.
export { LOAN_REPOSITORY } from './application/ports/loan-repository.js';
// Pasada de avisos: los tests la lanzan a mano.
export { RemindOverdueLoans } from './application/loan-use-cases.js';
export { LOANS_OPERATIONS } from './interface/loans.openapi.js';
