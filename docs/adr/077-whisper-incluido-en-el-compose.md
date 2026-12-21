# 077. Whisper incluido en el compose, con el modelo en la imagen

- Estado: Aceptada
- Fecha: 2026-12-21

## Contexto

El [ADR 072](072-alta-por-voz-con-whisper.md) dejó el Whisper propio en un perfil opcional (`voz`) de Docker Compose. Para usarlo había que activar el perfil, definir `SPEECH_API_URL` y, en desarrollo, descargar el modelo a mano. Con un `docker compose up` normal no había Whisper y el alta por voz respondía que no estaba disponible. La persona responsable del proyecto pidió el 2026-12-21 que al arrancar Docker se cree la imagen y el contenedor y que todo el flujo funcione sin más pasos.

## Decisión

Cambia el punto 2 del ADR 072; el resto sigue igual.

1. **Whisper arranca por defecto** en los dos compose (desarrollo y producción), sin perfil.
2. **Imagen propia con el modelo dentro.** `infra/whisper/Dockerfile` parte de speaches (`0.8.3-cpu`) y descarga `WHISPER_MODEL` al construirse. El contenedor arranca listo, trabaja sin conexión a Hugging Face (`HF_HUB_OFFLINE=1`) y no necesita volumen ni paso de descarga.
3. **La API apunta a él sin configurar nada.** En producción, `SPEECH_API_URL` vale `http://whisper:8000/v1` si no se define, y `SPEECH_MODEL` toma el valor de `WHISPER_MODEL`. En desarrollo, los valores vienen en `apps/backend/.env.example`.
4. **El healthcheck comprueba el modelo**, no solo el servidor: si se cambia `WHISPER_MODEL` sin reconstruir la imagen, el contenedor sale como `unhealthy`.
5. **La API no depende de Whisper para arrancar.** Si falla, solo falla el alta por voz.
6. **Se puede quitar** con `WHISPER_REPLICAS=0`, y usar un servicio externo o dejar `SPEECH_API_URL` vacía.
7. **La prueba de humo de la CI** construye la imagen con el modelo `tiny` y transcribe un audio desde el contenedor de la API.

## Alternativas

- Descargar el modelo a un volumen al arrancar (`PRELOAD_MODELS` de speaches o un paso aparte): la imagen pesa menos y cambiar de modelo no obliga a reconstruir, pero el primer arranque depende de Hugging Face y el servicio tarda minutos en estar listo.
- Mantener el perfil opcional y documentarlo mejor: sigue exigiendo pasos manuales, que es lo que se quiere evitar.

## Consecuencias

- Positivas: `docker compose up` deja el alta por voz funcionando; el arranque es repetible y no depende de terceros; la CI prueba la integración.
- Negativas o riesgos: la primera construcción descarga la imagen de speaches y el modelo, y falla si Hugging Face no responde; el despliegue ocupa 1-2 GB más de RAM por defecto; cambiar de modelo exige `up -d --build`.
