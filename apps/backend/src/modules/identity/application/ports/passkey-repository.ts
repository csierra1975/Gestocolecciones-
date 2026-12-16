import type { Passkey } from '../../domain/passkey.js';

export interface PasskeyRepository {
  listByUser(userId: string): Promise<Passkey[]>;
  findByCredentialId(credentialId: string): Promise<Passkey | null>;
  /** Inserta o actualiza. Devuelve `false` si la credencial ya existe en otra fila. */
  save(passkey: Passkey): Promise<boolean>;
  /** Borra la passkey solo si es de ese usuario. Devuelve si había algo que borrar. */
  delete(userId: string, passkeyId: string): Promise<boolean>;
}

export const PASSKEY_REPOSITORY = Symbol('PasskeyRepository');
