# 058. Reputación compuesta por niveles con desglose

- Estado: Aceptada
- Fecha: 2026-12-16

## Contexto

La reputación de la ADR 045 solo cuenta intercambios completados y la media de sus valoraciones. El documento de diseño (#60) pide una reputación global: una puntuación compuesta de las valoraciones recibidas (peso principal), la antigüedad de la cuenta, los intercambios completados y las denuncias confirmadas en contra, que se muestre como nivel y desglose («12 intercambios, 4,9 de media») y nunca como un número opaco.

## Decisión

1. **Sigue en `trading`.** La reputación dice cómo intercambia una persona y ya vive en `GET /profiles/{handle}/reputation`. El caso de uso `GetReputation` reúne los datos por puertos: intercambios y valoraciones (su repositorio), antigüedad (`Directory`, la fecha del perfil) y denuncias confirmadas (`ConductRecord`, a través del caso de uso `CountConfirmedReports` que exporta `moderation`).
2. **Puntuación interna de 0 a 100**, calculada en el dominio (`trading/domain/reputation.ts`) y que no sale de la API:
   - Valoraciones, hasta 60 puntos: media bayesiana que parte de un 3 con el peso de 5 valoraciones, llevada de la escala 1–5 a 0–60. Una sola nota no lleva a nadie al máximo ni al mínimo. Sin valoraciones, 0.
   - Intercambios completados: 2 puntos cada uno, hasta 20.
   - Antigüedad del perfil: 1 punto por mes, hasta 20.
   - Denuncias confirmadas: 20 puntos menos cada una. Se cuenta una vez cada cosa denunciada (comentario, colección, ítem o la persona), aunque varias personas la denunciaran.
3. **Niveles**: `newcomer` (menos de 25 o ningún intercambio completado), `reliable` (desde 25), `trusted` (desde 50) y `exemplary` (desde 75). Sin intercambios completados se es `newcomer`, por antigua que sea la cuenta.
4. **Qué se publica**: el nivel, los intercambios completados, el número y la media de valoraciones y la fecha de alta del perfil. El número de denuncias confirmadas no se publica: solo baja el nivel. Así no se expone el historial de moderación de nadie y el nivel sigue explicándose por un desglose visible.
5. Migración 0035: índice parcial de denuncias `actioned` por dueño, para contarlas sin recorrer la tabla.

## Alternativas

- Módulo `reputation` propio: más piezas para un único caso de uso de lectura; se puede extraer si la reputación llega a sumar señales de otros módulos.
- Publicar la puntuación numérica: el diseño lo descarta porque no se entiende sin desglose y anima a perseguir el número.
- Publicar las denuncias confirmadas: daría transparencia, pero señala a la persona de forma permanente por decisiones de moderación que la comunidad no puede revisar.

## Consecuencias

- Positivas: el nivel resume la confianza sin ocultar de qué sale; las denuncias confirmadas pesan sin convertirse en una marca pública.
- Negativas o riesgos: los pesos son una primera estimación y se recalculan en cada consulta; si cambian, cambia el nivel de todo el mundo a la vez. Una persona puede bajar de nivel sin una causa visible para los demás (una denuncia confirmada).
