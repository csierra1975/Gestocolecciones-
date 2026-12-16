# 064. Passkeys con WebAuthn para entrar sin contraseña

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

La segunda parte de #66 son las passkeys: credenciales WebAuthn guardadas en el móvil, el ordenador, un gestor de contraseñas o una llave de seguridad, que no se pueden robar con phishing ni filtrar desde el servidor. El ADR 063 ya cubre el TOTP.

## Decisión

1. **Para entrar sin contraseña.** Las passkeys son credenciales descubribles (`residentKey: required`): en el login basta con pulsar «Entrar con passkey» y el navegador ofrece las que tenga para el sitio, sin escribir el email. Se exige verificación de usuario (huella, cara o PIN), así que una passkey ya cuenta como dos factores y **no pide además el TOTP**. Ni la contraseña ni el TOTP desaparecen: siguen sirviendo.
2. **`@simplewebauthn/server` y `@simplewebauthn/browser`** (MIT, sin dependencias nativas) para las ceremonias, detrás del puerto `WebAuthn`. WebAuthn tiene demasiados detalles (CBOR, COSE, firmas y contadores) para implementarlo a mano. Sin atestación (`attestation: none`): cualquier autenticador vale.
3. **RP ligado a `APP_URL`**: el `rpId` es su dominio y el único origen aceptado es su origen. No hace falta configurar nada más; cambiar de dominio invalida las passkeys, como en cualquier sitio.
4. **Retos en Redis** (puerto `PasskeyChallengeStore`), de un solo uso con `GETDEL` y 5 minutos de vida. El cliente recibe un `challengeId` opaco junto a las opciones y lo devuelve con la respuesta. El reto de registro va ligado a la cuenta que lo pidió, y uno de registro no sirve para entrar.
5. **Añadir una passkey pide la contraseña actual**: una sesión robada no puede dejarse una puerta trasera. Se avisa por email y se pueden tener hasta 10. Borrar una no pide nada más: quitar una puerta no abre otra.
6. **Datos guardados** (`user_passkeys`, migración 0040): id de la credencial (único en el sistema), clave pública COSE, contador, transportes, si es sincronizable o de un solo dispositivo y si tiene copia, un nombre que pone la persona, y fechas de alta y último uso. Nada de esto es secreto, y la API nunca devuelve ni la clave ni el id de la credencial.
7. **Endpoints**: `POST /auth/passkey/options` y `POST /auth/passkey/verify` (públicos, con rate limit) para entrar; `GET /me/passkeys`, `POST /me/passkeys/registration/options`, `POST /me/passkeys/registration/verify` (`own-scope`) y `DELETE /me/passkeys/{id}` (404 si no es tuya). Todo fallo al entrar da el mismo `passkey_login_failed`.
8. **Tests con un autenticador por software** (`testing/software-authenticator.ts`): crea credenciales ES256 y firma aserciones de verdad, así que los tests de casos de uso y los e2e pasan por la verificación real de la librería, sin navegador.

## Alternativas

- Passkey solo como segundo factor tras la contraseña: se pierde la ventaja principal, no escribir contraseñas, y las passkeys con verificación de usuario ya son multifactor.
- Guardar los retos en la base de datos o en una cookie firmada: Redis ya está, caduca solo y `GETDEL` evita reutilizarlos sin transacciones.
- Pedir atestación y filtrar autenticadores: tiene sentido en entornos corporativos, no para una comunidad de coleccionistas, y complica la privacidad.

## Consecuencias

- Positivas: login resistente al phishing y más cómodo; el servidor solo guarda claves públicas.
- Negativas o riesgos: una dependencia nueva en cada lado (que mantiene Dependabot). Las passkeys quedan ligadas al dominio de `APP_URL`. Sin Redis no se puede entrar con passkey (la contraseña sigue funcionando).
