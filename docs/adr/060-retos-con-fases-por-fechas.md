# 060. Retos y eventos con fases por fechas y resultados periódicos

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

El documento de diseño (#62) pide retos de comunidad («mi estantería retro», «la mejor colección de Game Boy»): alguien los propone con un tema y unas fechas, la gente inscribe una colección o un ítem públicos, la comunidad vota y al final hay ganadores, que se llevan una insignia. Hay que decidir quién crea retos, cómo se vota y cuándo se dan los resultados.

## Decisión

1. **Módulo `challenges` propio** con tres tablas: `challenges` (título, tema, tipo de inscripción `collection` o `item` y tres fechas), `challenge_entries` (una por persona y reto, y cada cosa una sola vez) y `challenge_votes` (clave primaria `(challenge_id, voter_id)`: un voto por persona y reto).
2. **Las fases salen de las fechas**, no de un estado guardado: `upcoming` antes de abrir inscripciones, `entries` hasta que abre la votación, `voting` hasta el cierre y `closed` después. Cada fase dura al menos una hora y el reto entero como mucho 120 días. Solo `finalized_at` se guarda, para saber qué resultados faltan por dar.
3. **Crean retos moderación y administración** (`POST /challenges` con `@Roles`). Son eventos de la comunidad que alguien tiene que cuidar; abrirlo a todo el mundo pediría moderar también los retos.
4. **Inscribirse** (`POST /challenges/{id}/entries`) exige perfil público y algo propio y público del tipo del reto; lo ajeno, lo privado y lo inexistente responden igual (404). **Votar** (`POST /challenges/{id}/votes`) es un único voto definitivo, nunca a lo propio y nunca entre personas bloqueadas (ADR 057).
5. **Privacidad al leer**: lo inscrito no lleva clave foránea. El detalle pide a `collections` (`FindPublicContent`) lo que sigue siendo público y a `profiles` sus dueños; lo que deja de ser público o se borra desaparece del reto sin tocar la inscripción.
6. **Votos ocultos hasta el cierre**: durante la votación el detalle devuelve `votes: null` para no arrastrar el voto. `GET /challenges/{id}/me` dice a cada persona en qué se inscribió y a qué votó.
7. **Resultados con una pasada periódica** (`PublishChallengeResults`, como los avisos de préstamos): cada `CHALLENGES_RESULTS_INTERVAL_MINUTES` (15 por defecto) cierra los retos cuya votación acabó, marca ganadoras las inscripciones con más votos (empate: ganan todas; sin votos: no gana nadie) y publica `ChallengeWon`. Se puede apagar con `CHALLENGES_RESULTS_ENABLED=false`.
8. **Insignia**: `achievements` añade la regla `challenge_winner`, que escucha `ChallengeWon` y cuenta las victorias con `CountChallengesWon`.
9. Migración 0037: las tres tablas, con claves foráneas a `users` (inscripciones y votos se borran con la cuenta; el creador queda a `null`).

## Alternativas

- Guardar la fase como estado y moverla con tareas programadas: más piezas que pueden desincronizarse; las fechas ya la determinan.
- Votos visibles en directo: más vistoso, pero empuja a votar al que va ganando.
- Dar los resultados al leer el reto: la primera lectura tras el cierre cargaría con el cálculo y la insignia dependería de que alguien mire.
- Retos propuestos por cualquiera: abre otra vía de spam que moderar; se puede revisar cuando haya comunidad suficiente.

## Consecuencias

- Positivas: crear un reto es un formulario; la fase siempre es coherente con el reloj; la insignia llega sola.
- Negativas o riesgos: los resultados pueden tardar hasta un intervalo tras el cierre. Los votos a algo que luego se hace privado siguen contando aunque no se enseñe.
