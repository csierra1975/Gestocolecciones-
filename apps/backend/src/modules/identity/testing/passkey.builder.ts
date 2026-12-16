import { Passkey, type PasskeyProps } from '../domain/passkey.js';

const DEFAULT_NOW = new Date('2026-01-01T00:00:00.000Z');

/** Builder de passkeys para tests: `aPasskey().withId('p1').ownedBy('u1').build()`. */
export class PasskeyBuilder {
  private props: PasskeyProps = {
    id: '00000000-0000-7000-8000-000000000101',
    userId: '00000000-0000-7000-8000-000000000001',
    credentialId: 'credential-1',
    publicKey: 'public-key-1',
    counter: 0,
    transports: ['internal'],
    deviceType: 'multiDevice',
    backedUp: true,
    name: 'Móvil',
    createdAt: DEFAULT_NOW,
    lastUsedAt: null,
  };

  withId(id: string): this {
    this.props = { ...this.props, id };
    return this;
  }

  ownedBy(userId: string): this {
    this.props = { ...this.props, userId };
    return this;
  }

  withCredentialId(credentialId: string): this {
    this.props = { ...this.props, credentialId };
    return this;
  }

  createdAt(createdAt: Date): this {
    this.props = { ...this.props, createdAt };
    return this;
  }

  build(): Passkey {
    return Passkey.restore(this.props);
  }
}

export const aPasskey = (): PasskeyBuilder => new PasskeyBuilder();
