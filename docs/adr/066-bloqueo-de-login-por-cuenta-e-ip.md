# 066. Bloqueo de login por cuenta e IP, con IP de confianza

- Estado: Aceptada
- Fecha: 2026-12-17

## Contexto

El bloqueo progresivo de login contaba los fallos por cuenta, vinieran de donde vinieran: a partir de 5 fallos cada intento bloqueaba la cuenta entre 1 y 15 minutos. Era temporal a propósito, pero la auditoría de seguridad (#160) señaló que no impedía el abuso: con un intento cada pocos minutos desde cualquier IP, cualquiera que conociera un email podía dejar a esa persona sin entrar con contraseña de forma indefinida. Lo mismo pasaba con el contador del segundo factor.

## Decisión

`LoginThrottle` lleva tres contadores en lugar de dos:

1. **Cuenta + IP** (5 fallos, de 1 a 15 minutos): frena a quien prueba contraseñas de una cuenta desde una IP. Solo bloquea esa IP para esa cuenta.
2. **Cuenta en total** (20 fallos, de 1 a 15 minutos): frena la fuerza bruta repartida entre muchas IP. No se aplica a las **IP de confianza** de la cuenta.
3. **IP** (20 fallos, hasta 1 hora): frena a quien prueba muchas cuentas. Sin cambios.

Una IP pasa a ser de confianza para una cuenta cuando entra bien desde ella (contraseña o segundo factor, cada uno con su ámbito), y se recuerda 30 días. Un acierto limpia los contadores de la cuenta, no el de la IP. El almacén de intentos (`LoginAttemptStore`) gana `trust` e `isTrusted`; en Redis la clave lleva el hash, nunca el email.

## Consecuencias

- Saber el email de alguien ya no basta para dejarle sin acceso desde los sitios donde suele entrar. Desde una IP nueva sí puede quedar bloqueada mientras dure un ataque, igual que antes.
- Un ataque repartido entre muchas IP sigue frenado por el contador total, con 20 intentos en lugar de 5 antes del primer bloqueo. Argon2 y el límite por IP siguen ahí.
- Sin IP (no debería pasar detrás del proxy) se usa el contador estricto sobre la cuenta.

## Alternativas descartadas

- CAPTCHA tras varios fallos: añade un proveedor externo y una pantalla más; se puede sumar después.
- Enlace de acceso por email al bloquearse: útil, pero es un flujo nuevo de cuenta. Queda como mejora.
- Quitar el bloqueo por cuenta: dejaría la fuerza bruta distribuida solo frenada por Argon2.
