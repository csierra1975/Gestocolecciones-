# 071. Alta de juegos por voz con Whisper detrás de un puerto

- Estado: Propuesta
- Fecha: 2026-12-21

## Contexto

Igual que con la foto de la portada ([ADR 065](065-identificar-juegos-por-foto-con-ocr-propio.md)), la persona responsable del proyecto quiere poder decirle a la app qué juego tiene: «Tengo el Metal Gear Solid Master Collection volumen 2 de la Play 5 y está precintado, en físico», o «la edición coleccionista del Spider-Man 2, la que salió en 2023». De la frase interesan el título (para buscar), la plataforma, el año y la edición (para elegir entre varios resultados con el mismo nombre) y los datos de la copia (formato y estado), que ahora se rellenan a mano. La transcripción la hace el backend.

Para pasar voz a texto hay tres caminos: un servicio externo (OpenAI Whisper, Groq), un Whisper propio en otro contenedor (speaches o faster-whisper-server, que hablan la misma API que OpenAI) o Whisper dentro del proceso de la API (ONNX con transformers.js o whisper.cpp).

## Decisión

1. **Una API, cualquier Whisper.** El caso de uso `IdentifyGameFromVoice` (módulo `metadata`) depende del puerto `SpeechTranscriber`. Su adaptador, `OpenAiCompatibleSpeechTranscriber`, habla `POST /audio/transcriptions`, la API de OpenAI que también ofrecen Groq y los servidores de Whisper autoalojados (speaches, faster-whisper-server). Qué servicio se usa es configuración: `SPEECH_API_URL`, `SPEECH_API_KEY` (solo los externos; con clave, la URL debe ser `https`) y `SPEECH_MODEL`. Sin `SPEECH_API_URL`, el endpoint responde 503 `voice.not_configured` y la interfaz lo dice. Se manda el idioma (`SPEECH_LANGUAGE`, `es`) para que no lo adivine con frases cortas y un vocabulario como `prompt` (PS5, precintado, edición coleccionista...) para que escriba los nombres como los reconocen las reglas.
2. **Recomendación de despliegue: Whisper propio.** Para mantener el criterio del ADR 065 (sin coste por uso y sin que la voz salga de nuestra infraestructura), la opción recomendada es un contenedor de speaches o faster-whisper-server junto a la API con un modelo `small` o `turbo` en CPU. Para empezar sin montar nada, OpenAI (`whisper-1`) o Groq (`whisper-large-v3-turbo`, con plan gratuito) funcionan con el mismo adaptador cambiando dos variables.
3. **De la frase a los datos, con reglas.** El dominio (`extractVoiceClues`) reconoce por frases habituales en español la plataforma («de la Play 5», «para Switch 2»), el año («del 2023», «que salió en 2005»; un año sin conector, como «FIFA 2004», es parte del título), la edición («edición coleccionista del...», «Game of the Year Edition»), el formato («en físico», «en digital») y el estado («precintado», «completo con caja y manual», «solo el cartucho»), los quita de la frase junto con las muletillas («tengo», «pues también») y lo que queda es el título. «volumen 2» pasa a «Vol. 2», como en los catálogos. Precintado implica físico.
4. **Búsqueda como la escrita y orden por lo dicho.** El título se busca con `SearchGames` (primero el catálogo compartido, [ADR 069](069-busqueda-escrita-primero-en-el-catalogo.md)) y la plataforma dicha. Los candidatos se ordenan (`rankByVoice`): primero el año exacto, luego un año de diferencia (lanzamientos regionales), la plataforma y la edición en el título. No se quita ninguno, para que un año mal dicho no esconda el juego.
5. **Lo dicho de la copia precarga el alta.** La respuesta trae `copy` con valores de los campos del tipo Videojuegos (`format`, `completeness`, `edition`); al elegir el juego, el formulario los rellena. La persona ve la transcripción y el resumen de lo entendido antes de elegir.
6. **Grabación en el navegador, sin guardarla.** El navegador graba con `MediaRecorder` (WebM/Opus en Chrome, Firefox y Edge; MP4/AAC en Safari) a 32 kbit/s y corta a los 30 s. La API comprueba la firma del audio (WebM, Ogg, MP4, MP3 o WAV) y como mucho 1 MB; la grabación solo vive en memoria durante la petición y se reenvía tal cual al servicio de transcripción.
7. **Límites.** Cada persona puede transcribir `VOICE_NOTES_PER_DAY` grabaciones al día (30 por defecto; 429 `voice.daily_limit`) y 6 por minuto. Cada transcripción tiene un tiempo máximo (`SPEECH_TIMEOUT_MS`, 20 s); si se pasa o el servicio falla, 503 `voice.unavailable`. Lo que no es audio, o pasa de 1 MB, se rechaza con 400 sin gastar cupo.
8. **Endpoint.** `POST /metadata/voice-identifications` con la grabación tal cual en el cuerpo, con sesión. Responde la transcripción, el título buscado, la plataforma, el año, los datos de la copia, el proveedor (atribución, [ADR 028](028-terminos-igdb-rawg.md)) y los candidatos ordenados.

## Alternativas

- Whisper dentro del proceso de la API (transformers.js con ONNX, whisper.cpp): sin servicio aparte, pero añade cientos de MB de modelo a la imagen, compite por CPU con las peticiones y hay que decodificar WebM/MP4 a PCM (ffmpeg o hacerlo en el navegador). Si se quiere más adelante, es otra implementación del puerto.
- Reconocimiento de voz del navegador (Web Speech API): gratis y sin servidor, pero en Chrome manda el audio a Google, Firefox no lo tiene y la calidad depende del navegador. Se descarta por la petición de que lo haga el backend.
- Sacar los datos de la frase con un modelo de lenguaje: entendería frases más libres, pero añade otro servicio, coste y respuestas no deterministas. Las reglas cubren las frases habituales y se prueban; si se quedan cortas, se puede poner un extractor con LLM detrás de la misma función.
- Varios juegos en una sola grabación: complica la interfaz del alta, que es de un ítem. Queda para la importación o para un cambio posterior.

## Consecuencias

- Positivas: dar de alta un juego es decir una frase; los detalles dichos afinan la búsqueda cuando hay varias ediciones o remakes y ahorran rellenar formato, estado y edición; el servicio de transcripción se cambia sin tocar código.
- Negativas o riesgos: hace falta montar un servicio de transcripción (o pagar uno externo) para que funcione. Con un servicio externo, la voz sale a un tercero. Las reglas solo entienden español y frases habituales: lo que no reconocen se queda en el título y la persona lo corrige en el buscador.
