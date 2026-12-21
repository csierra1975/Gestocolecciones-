# syntax=docker/dockerfile:1
# Whisper propio para el alta por voz (ADR 072 y 077): speaches (API de transcripción de OpenAI
# con faster-whisper, en CPU) con el modelo ya descargado dentro de la imagen. Así el contenedor
# arranca listo para transcribir y no necesita Internet. Lo construyen los dos compose:
#   docker compose build whisper
# Para otro modelo, cambia WHISPER_MODEL y vuelve a construir la imagen.
FROM ghcr.io/speaches-ai/speaches:0.8.3-cpu

ARG WHISPER_MODEL=Systran/faster-whisper-small
# Se descarga con el usuario sin privilegios de la imagen base, en su caché de Hugging Face.
RUN python -c "import sys; from huggingface_hub import snapshot_download; snapshot_download(sys.argv[1])" "${WHISPER_MODEL}"

# Sin conexión a Hugging Face en ejecución; modelo cuantizado (int8: en CPU, más rápido y con
# menos memoria) y siempre cargado tras la primera grabación.
ENV WHISPER_MODEL=${WHISPER_MODEL} \
    HF_HUB_OFFLINE=1 \
    ENABLE_UI=false \
    LOG_LEVEL=info \
    WHISPER__COMPUTE_TYPE=int8 \
    STT_MODEL_TTL=-1

# Sano = el servidor responde y tiene el modelo que va a pedir la API.
HEALTHCHECK --interval=10s --timeout=5s --start-period=60s --retries=6 \
  CMD curl --fail --silent --output /dev/null "http://localhost:8000/v1/models/${WHISPER_MODEL}"
