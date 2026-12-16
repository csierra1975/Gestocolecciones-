import type { Passkey, PasskeyDeviceType } from '../domain/passkey.js';

/** Lo que se enseña de una passkey: nunca la clave ni el id de la credencial. */
export interface PasskeySummary {
  readonly id: string;
  readonly name: string;
  readonly deviceType: PasskeyDeviceType;
  readonly backedUp: boolean;
  readonly createdAt: Date;
  readonly lastUsedAt: Date | null;
}

export const toPasskeySummary = (passkey: Passkey): PasskeySummary => {
  const { id, name, deviceType, backedUp, createdAt, lastUsedAt } = passkey.toSnapshot();
  return { id, name, deviceType, backedUp, createdAt, lastUsedAt };
};
