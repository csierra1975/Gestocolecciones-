import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { PasskeyRepository } from './ports/passkey-repository.js';

/** Borra una passkey propia. La de otra persona no existe para quien pregunta (404). */
export class DeletePasskey {
  constructor(private readonly passkeys: PasskeyRepository) {}

  async execute(command: {
    userId: string;
    passkeyId: string;
  }): Promise<Result<void, NotFoundError>> {
    return (await this.passkeys.delete(command.userId, command.passkeyId))
      ? ok(undefined)
      : err(new NotFoundError('passkey_not_found'));
  }
}
