# 009. Credenciales: Argon2id y comprobación de contraseñas filtradas

- Estado: Aceptada
- Fecha: 2026-12-13

## Contexto

El módulo `identity` guarda contraseñas y debe cumplir OWASP ASVS nivel 2: hash resistente a GPU, longitud mínima de 12 caracteres sin reglas de composición y rechazo de contraseñas filtradas.

## Decisión

- Hash con **Argon2id** mediante `@node-rs/argon2` (binarios precompilados con N-API, sin node-gyp), con los parámetros mínimos de OWASP: 19 MiB, 2 iteraciones, 1 hilo. El hash va detrás del puerto `PasswordHasher`.
- Política de longitud en el dominio: de 12 a 128 caracteres contados como puntos de código. El máximo acota el coste del hash.
- Contraseñas filtradas con **Have I Been Pwned** por k-anonimato (solo sale el prefijo de 5 caracteres del SHA-1, con `Add-Padding`), detrás del puerto `BreachedPasswordChecker`.
- Si HIBP no responde en 2 segundos o devuelve error, la contraseña se acepta (**fail-open**) y se registra un aviso. `HIBP_ENABLED=false` desactiva la consulta en entornos sin salida a Internet.
- La comprobación se hace en el servicio de aplicación `NewPasswordValidator`, que reutilizan el registro y el restablecimiento de contraseña.

## Alternativas

- `argon2` (node-argon2): también válida, pero depende de node-gyp cuando no hay binario precompilado para la plataforma.
- bcrypt: límite de 72 bytes y menos resistente a GPU que Argon2id.
- Fail-closed con HIBP: una caída del servicio externo impediría registrarse y restablecer contraseñas.
- Lista local de contraseñas filtradas: ocupa cientos de MB y se queda desactualizada.

## Consecuencias

- Positivas: hashes caros para un atacante, sin datos de la contraseña fuera del servidor, y tests deterministas con fakes de los dos puertos.
- Negativas o riesgos: mientras HIBP esté caído se pueden aceptar contraseñas filtradas; el aviso en los logs permite detectarlo.
