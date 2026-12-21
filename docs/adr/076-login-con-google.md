# 076. Login con Google por OpenID Connect

- Estado: Aceptada
- Fecha: 2026-12-21

## Contexto

La última parte de #66 es el login social. La persona responsable eligió **solo Google** como proveedor. Los ADR 063 (TOTP) y 064 (passkeys) ya cubren las otras dos partes.

## Decisión

1. **OpenID Connect con flujo de código, PKCE (S256), `state` y `nonce`**, contra Google, detrás del puerto `OAuthProvider`. No se añade librería: `jose` (ya en el proyecto) verifica la firma del ID token con las claves públicas de Google (con caché), además del emisor, la audiencia (nuestro client id), la caducidad y el `nonce`. Los datos de Google se validan con Zod. Añadir otro proveedor es registrar otro adaptador en `OAuthProviders`.
2. **La API hace todo el flujo y la web solo navega.** `POST /auth/oauth/{provider}/start` devuelve la URL de Google y el navegador va allí. Google vuelve a `GET /api/v1/auth/oauth/{provider}/callback` (bajo el mismo dominio que la web, `APP_URL`), y la API redirige a la página `/auth/oauth` de la web con el resultado en el **fragmento**, que no llega a ningún servidor ni a los logs.
3. **El flujo va atado al navegador que lo empezó.** El `state`, el `nonce` y el verificador PKCE se guardan en Redis (puerto `OAuthStateStore`, un solo uso con `GETDEL`, 10 minutos) junto al hash de una cookie `oauth_binding` (HttpOnly, `SameSite=Lax` porque la vuelta viene de otro dominio, ruta `/api/v1/auth/oauth`). Sin esa cookie la vuelta falla: así nadie puede colar su cuenta de Google en el navegador de otra persona (CSRF de login).
4. **La vuelta no da la sesión: da un ticket.** Es un token de un solo uso de 2 minutos (`account_tokens`, propósito `oauth_login`) que la web canjea en `POST /auth/oauth/complete`. Esa respuesta es la misma que la del login: la sesión o, si la cuenta tiene verificación en dos pasos, el reto del ADR 063. **Google cuenta como un factor**, no como dos.
5. **Qué cuenta abre Google.** Se busca por el `sub` de Google, nunca por el email:
   - Si ese `sub` está vinculado, entra en esa cuenta.
   - Si no, y Google da un **email verificado** que no tiene cuenta, se crea una cuenta nueva con el email ya verificado y el idioma de la web. No tiene contraseña conocida (se guarda el hash de un valor aleatorio): quien la quiera la pone con «¿Has olvidado la contraseña?».
   - Si ese email **ya tiene cuenta, no se vincula solo** (`oauth_account_exists`). Hay que entrar como siempre y vincular Google desde Seguridad. Vincular por email abriría la puerta a que una cuenta creada por un atacante con el email de otra persona acabe unida a su Google.
6. **Vincular y desvincular desde Seguridad** (`GET /me/oauth`, `POST /me/oauth/{provider}/link`, `DELETE /me/oauth/{provider}`, todo `own-scope`). Vincular **pide la contraseña actual** y, con la verificación en dos pasos, un código (como al añadir una passkey): una sesión robada no puede dejarse una puerta trasera. Sigue el mismo flujo con la cuenta de la sesión guardada en el `state`, y se avisa por email. Un mismo `sub` no puede estar en dos cuentas y cada cuenta tiene como mucho uno por proveedor.
7. **Datos** (`user_oauth_identities`, migración 0043): proveedor, `sub`, cuenta, el email que dio Google (solo informativo) y la fecha. Ningún token de Google se guarda: solo se usa el ID token para saber quién es.
8. **Configuración opcional**: `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` (van juntas). Sin ellas no se registra el proveedor, `GET /auth/oauth/providers` devuelve la lista vacía y la web no enseña el botón ni el panel. En la consola de Google se da de alta como URI de redirección `<APP_URL>/api/v1/auth/oauth/google/callback`.

## Alternativas

- Google Identity Services en el navegador (botón de Google y ID token directo a la API): mete scripts de Google en todas las páginas de login y ata la interfaz a su botón. El flujo de servidor no necesita nada en el frontend.
- Una librería como `openid-client` o Passport: más superficie para un solo proveedor cuyo flujo cabe en un adaptador pequeño con `jose`.
- Vincular automáticamente por email verificado: más cómodo, pero es el ataque de pre-secuestro de cuentas descrito arriba.
- Dar la sesión en la propia redirección (cookie de refresco en la respuesta de Google): el login necesita poder devolver el reto del segundo factor, y la cookie de sesión es `SameSite=Strict`.

## Consecuencias

- Positivas: alta y login en dos clics sin contraseña nueva; sin dependencias nuevas; ningún token de Google almacenado.
- Negativas o riesgos: Google conoce cuándo alguien entra en la app. Sin Redis no se puede entrar con Google (la contraseña y las passkeys siguen). Quien solo tenga Google y lo desvincule tiene que poner contraseña con el email de recuperación.
