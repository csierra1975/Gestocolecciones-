# 093. Fotos ligeras: reducción en el dispositivo y WebP de 1600 px

- Estado: Aceptada
- Fecha: 2026-12-30

## Contexto

Con muchas personas y hasta 12 fotos por ítem, el almacenamiento crece con el peso de cada foto. Prima que ocupen poco sobre conservar toda la calidad. Hasta ahora el servidor guardaba WebP de 2048 px y calidad 82 (ADR 031), y el dispositivo subía el fichero original salvo que pasara de 5 MB.

Media por foto con seis fotos reales de prueba (de 0,9 a 10 megapíxeles):

| Formato guardado             | Media  |
| ---------------------------- | ------ |
| PNG original                 | 5,1 MB |
| WebP 2048 px, calidad 82     | 228 KB |
| JPEG 1600 px, calidad 75     | 214 KB |
| **WebP 1600 px, calidad 75** | 139 KB |

## Decisión

1. **El dispositivo reduce siempre** la foto antes de subirla: 1600 px por el lado mayor, en JPEG (también los PNG). Si el original ya ocupaba menos, o el navegador no sabe reducirla, se sube el original.
2. **El servidor guarda WebP de 1600 px y calidad 75.** Ocupa menos que JPEG con los mismos ajustes, y el límite se cumple aunque el cliente no haya reducido la foto.
3. El lado máximo está en `PHOTO_MAX_SIDE` (`@gestocolecciones/contracts`), compartido por los dos.

## Alternativas descartadas

- **Guardar JPEG**: en la prueba ocupaba alrededor de un 50 % más que WebP con los mismos ajustes.
- **1280 px**: baja a unos 106 KB, pero al ampliar la foto se pierden detalles útiles para ver defectos.

## Consecuencias

- Las fotos ya guardadas se quedan como están; solo cambia lo que se suba a partir de ahora.
- Un PNG con transparencia pasa a tener fondo blanco si se reduce.
