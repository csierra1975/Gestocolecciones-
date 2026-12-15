# 042. Mensajes privados entre dos personas

- Estado: Aceptada
- Fecha: 2026-12-15

## Contexto

La comunidad necesita hablar en privado (#43), y los intercambios futuros (ADR 021) reutilizarán el mismo canal. Es un punto de entrada claro para el spam y la estafa, así que los límites y el tratamiento de enlaces importan tanto como la mensajería.

## Decisión

1. **Módulo `messaging`** con conversaciones de **exactamente dos personas**. Los participantes se guardan ordenados (`user_a < user_b`, con restricción en la base) y hay una sola conversación por pareja: escribir a alguien con quien ya se habla reutiliza la conversación. Cada conversación guarda el último mensaje y hasta cuándo ha leído cada participante; lo "sin leer" es lo escrito por la otra persona después de esa fecha.
2. **Se escribe por alias y hace falta perfil propio.** Quien no tiene perfil recibe 409 `profile_required`; un alias inexistente, 404 `recipient_not_found`. Una conversación ajena es indistinguible de una inexistente (404): nadie puede comprobar si existe.
3. **Privacidad**: la API nunca devuelve el id de la otra persona, solo su alias, y marca los mensajes propios con `mine`.
4. **Texto plano.** El servidor quita HTML, controles y caracteres invisibles; no hay Markdown. Máximo 2000 caracteres.
5. **Límites diarios** por persona: mensajes (10 si el perfil tiene menos de 7 días, 100 si no) y conversaciones nuevas (3 y 20). Se aplican con el puerto `RateLimiter`.
6. **Detección de spam**, en el servidor: una cuenta nueva no puede enviar enlaces (400 `links_not_allowed_yet`); nadie puede enviar más de dos enlaces por mensaje (400 `too_many_links`); el mismo texto a tres personas distintas en una hora se rechaza (403 `message_flagged_as_spam`).
7. **Enlaces externos marcados y sin vista previa.** El servidor no sigue ni resuelve ningún enlace. El cliente solo reconoce `http(s)`, los abre con `rel="noopener noreferrer nofollow ugc"` y `target="_blank"`, los marca visualmente como enlace externo y nunca carga una vista previa.
8. **Guardado atómico**: el mensaje y la conversación actualizada se escriben en una transacción.

## Consecuencias

- Los bloqueos y las denuncias (#44) se apoyarán en este módulo; el bloqueo se comprobará al abrir y al enviar.
- No hay entrega en tiempo real: el cliente consulta la lista. Si hiciera falta, se puede reutilizar el flujo SSE de avisos (ADR 041).
- Borrar la cuenta borra sus conversaciones (ON DELETE CASCADE sobre `users`).
