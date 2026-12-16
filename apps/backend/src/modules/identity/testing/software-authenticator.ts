import {
  createHash,
  createSign,
  generateKeyPairSync,
  randomBytes,
  type KeyObject,
} from 'node:crypto';

/*
 * Autenticador WebAuthn por software para los tests: crea credenciales ES256 y firma
 * aserciones como lo haría una llave o el móvil, sin navegador. Solo cubre lo que usa la app
 * (atestación «none», verificación de usuario y credenciales descubribles).
 */

type CborValue = number | string | Uint8Array | Map<number | string, CborValue>;

/** CBOR mínimo (RFC 8949): enteros, textos, bytes y mapas. */
function cbor(value: CborValue): Buffer {
  if (typeof value === 'number') {
    return value >= 0 ? header(0, value) : header(1, -1 - value);
  }
  if (typeof value === 'string') {
    const bytes = Buffer.from(value, 'utf8');
    return Buffer.concat([header(3, bytes.length), bytes]);
  }
  if (value instanceof Uint8Array) {
    return Buffer.concat([header(2, value.length), Buffer.from(value)]);
  }
  const parts = [header(5, value.size)];
  for (const [key, item] of value) {
    parts.push(cbor(key), cbor(item));
  }
  return Buffer.concat(parts);
}

function header(major: number, length: number): Buffer {
  if (length < 24) return Buffer.from([(major << 5) | length]);
  if (length < 256) return Buffer.from([(major << 5) | 24, length]);
  const buffer = Buffer.alloc(3);
  buffer.writeUInt8((major << 5) | 25, 0);
  buffer.writeUInt16BE(length, 1);
  return buffer;
}

const FLAG_UP = 0x01;
const FLAG_UV = 0x04;
const FLAG_BE = 0x08;
const FLAG_BS = 0x10;
const FLAG_AT = 0x40;

interface SoftwareCredential {
  readonly id: Buffer;
  readonly privateKey: KeyObject;
  readonly userHandle: string;
  counter: number;
}

export interface SoftwareAuthenticatorOptions {
  readonly rpId: string;
  readonly origin: string;
  /** Sin verificación de usuario (huella o PIN), como una llave sin PIN. */
  readonly skipUserVerification?: boolean;
}

export class SoftwareAuthenticator {
  private readonly credentials: SoftwareCredential[] = [];

  constructor(private readonly options: SoftwareAuthenticatorOptions) {}

  /** Responde a unas opciones de registro como `navigator.credentials.create()`. */
  register(options: { challenge: string; user: { id: string } }): Record<string, unknown> {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const jwk = publicKey.export({ format: 'jwk' });
    const credential: SoftwareCredential = {
      id: randomBytes(16),
      privateKey,
      userHandle: options.user.id,
      counter: 0,
    };
    this.credentials.push(credential);
    const coseKey = new Map<number, CborValue>([
      [1, 2],
      [3, -7],
      [-1, 1],
      [-2, Buffer.from(jwk.x ?? '', 'base64url')],
      [-3, Buffer.from(jwk.y ?? '', 'base64url')],
    ]);
    const attested = Buffer.concat([
      Buffer.alloc(16),
      Buffer.from([credential.id.length >> 8, credential.id.length & 0xff]),
      credential.id,
      cbor(coseKey),
    ]);
    const authData = Buffer.concat([this.authData(FLAG_AT, 0), attested]);
    const attestationObject = cbor(
      new Map<string, CborValue>([
        ['fmt', 'none'],
        ['attStmt', new Map()],
        ['authData', authData],
      ]),
    );
    const id = credential.id.toString('base64url');
    return {
      id,
      rawId: id,
      type: 'public-key',
      clientExtensionResults: {},
      response: {
        clientDataJSON: this.clientData('webauthn.create', options.challenge),
        attestationObject: attestationObject.toString('base64url'),
        transports: ['internal'],
      },
    };
  }

  /** Responde a unas opciones de login como `navigator.credentials.get()`. */
  authenticate(options: { challenge: string }, index = 0): Record<string, unknown> {
    const credential = this.credentials[index];
    if (!credential) {
      throw new Error('El autenticador no tiene esa credencial');
    }
    credential.counter += 1;
    const authData = this.authData(0, credential.counter);
    const clientDataJSON = this.clientData('webauthn.get', options.challenge);
    const signature = createSign('sha256')
      .update(
        Buffer.concat([
          authData,
          createHash('sha256').update(Buffer.from(clientDataJSON, 'base64url')).digest(),
        ]),
      )
      .sign(credential.privateKey);
    const id = credential.id.toString('base64url');
    return {
      id,
      rawId: id,
      type: 'public-key',
      clientExtensionResults: {},
      response: {
        clientDataJSON,
        authenticatorData: authData.toString('base64url'),
        signature: signature.toString('base64url'),
        userHandle: Buffer.from(credential.userHandle, 'base64url').toString('base64url'),
      },
    };
  }

  private authData(extraFlags: number, counter: number): Buffer {
    const rpIdHash = createHash('sha256').update(this.options.rpId).digest();
    const verified = this.options.skipUserVerification ? 0 : FLAG_UV;
    const flags = FLAG_UP | verified | FLAG_BE | FLAG_BS | extraFlags;
    const count = Buffer.alloc(4);
    count.writeUInt32BE(counter);
    return Buffer.concat([rpIdHash, Buffer.from([flags]), count]);
  }

  private clientData(type: string, challenge: string): string {
    return Buffer.from(
      JSON.stringify({ type, challenge, origin: this.options.origin, crossOrigin: false }),
    ).toString('base64url');
  }
}
