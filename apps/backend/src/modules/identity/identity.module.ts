import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/env.schema.js';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { NewPasswordValidator } from './application/new-password-validator.js';
import {
  BREACHED_PASSWORD_CHECKER,
  type BreachedPasswordChecker,
} from './application/ports/breached-password-checker.js';
import { PASSWORD_HASHER } from './application/ports/password-hasher.js';
import { USER_REPOSITORY } from './application/ports/user-repository.js';
import { Argon2PasswordHasher } from './infrastructure/argon2-password-hasher.js';
import { DisabledBreachedPasswordChecker } from './infrastructure/disabled-breached-password-checker.js';
import { HibpBreachedPasswordChecker } from './infrastructure/hibp-breached-password-checker.js';
import { DrizzleUserRepository } from './infrastructure/persistence/drizzle-user-repository.js';

/** Composición del módulo identity: usuarios, credenciales y (más adelante) sesiones. */
@Module({
  providers: [
    {
      provide: USER_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleUserRepository(db),
    },
    { provide: PASSWORD_HASHER, useFactory: () => new Argon2PasswordHasher() },
    {
      provide: BREACHED_PASSWORD_CHECKER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): BreachedPasswordChecker =>
        config.HIBP_ENABLED
          ? new HibpBreachedPasswordChecker()
          : new DisabledBreachedPasswordChecker(),
    },
    {
      provide: NewPasswordValidator,
      inject: [BREACHED_PASSWORD_CHECKER],
      useFactory: (checker: BreachedPasswordChecker) => new NewPasswordValidator(checker),
    },
  ],
  exports: [USER_REPOSITORY, PASSWORD_HASHER, NewPasswordValidator],
})
export class IdentityModule {}
