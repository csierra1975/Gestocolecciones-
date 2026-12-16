import { SoftwareAuthenticator } from '../testing/software-authenticator.js';
import { SimpleWebAuthn } from './simple-web-authn.js';

const settings = {
  rpName: 'Gestocolecciones',
  rpId: 'colecciones.example.com',
  origins: ['https://colecciones.example.com'],
};

describe('SimpleWebAuthn', () => {
  const webAuthn = new SimpleWebAuthn(settings);
  const device = () =>
    new SoftwareAuthenticator({ rpId: settings.rpId, origin: settings.origins[0] ?? '' });

  async function register(authenticator: SoftwareAuthenticator) {
    const ceremony = await webAuthn.registrationOptions({
      userHandle: 'u1',
      userName: 'ada@example.com',
      exclude: [{ credentialId: 'old', transports: ['usb'] }],
    });
    const response = authenticator.register(
      ceremony.options as { challenge: string; user: { id: string } },
    );
    return {
      ceremony,
      response,
      credential: await webAuthn.verifyRegistration(response, ceremony.challenge),
    };
  }

  it('pide credenciales descubribles con verificación de usuario y sin atestación', async () => {
    const { ceremony } = await register(device());

    expect(ceremony.options).toMatchObject({
      rp: { name: 'Gestocolecciones', id: 'colecciones.example.com' },
      user: { name: 'ada@example.com' },
      attestation: 'none',
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      excludeCredentials: [{ id: 'old', transports: ['usb'] }],
    });
    expect(ceremony.challenge).toBe((ceremony.options as { challenge: string }).challenge);
  });

  it('registra una passkey y después verifica un login con ella', async () => {
    const authenticator = device();
    const { response, credential } = await register(authenticator);
    expect(credential).toMatchObject({
      credentialId: response['id'],
      counter: 0,
      transports: ['internal'],
      deviceType: 'multiDevice',
      backedUp: true,
    });
    if (!credential) throw new Error('sin credencial');

    const login = await webAuthn.authenticationOptions();
    expect(login.options).toMatchObject({ rpId: settings.rpId, userVerification: 'required' });
    const assertion = authenticator.authenticate(login.options as { challenge: string });

    expect(await webAuthn.verifyAuthentication(assertion, login.challenge, credential)).toEqual({
      counter: 1,
      backedUp: true,
    });
  });

  it('rechaza otro reto, otro origen, otra clave o una llave sin verificación de usuario', async () => {
    const authenticator = device();
    const { ceremony, response, credential } = await register(authenticator);
    if (!credential) throw new Error('sin credencial');
    expect(await webAuthn.verifyRegistration(response, `${ceremony.challenge}x`)).toBeNull();

    const login = await webAuthn.authenticationOptions();
    const assertion = authenticator.authenticate(login.options as { challenge: string });
    expect(await webAuthn.verifyAuthentication(assertion, 'otro', credential)).toBeNull();

    const other = await register(device());
    if (!other.credential) throw new Error('sin credencial');
    expect(
      await webAuthn.verifyAuthentication(assertion, login.challenge, {
        ...credential,
        publicKey: other.credential.publicKey,
      }),
    ).toBeNull();

    const phishing = new SoftwareAuthenticator({
      rpId: settings.rpId,
      origin: 'https://colecciones.example.evil',
    });
    expect((await register(phishing)).credential).toBeNull();

    const noPin = new SoftwareAuthenticator({
      rpId: settings.rpId,
      origin: settings.origins[0] ?? '',
      skipUserVerification: true,
    });
    expect((await register(noPin)).credential).toBeNull();
    expect(await webAuthn.verifyRegistration({ basura: true }, ceremony.challenge)).toBeNull();
  });
});
