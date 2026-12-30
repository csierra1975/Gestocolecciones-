# Registro de decisiones de arquitectura (ADR)

Cada decisión relevante se registra aquí con su contexto, la decisión, las alternativas y sus consecuencias. Copia [`000-plantilla.md`](000-plantilla.md) para crear una nueva.

Las ADR 009 a 024 del documento de diseño se añadirán cuando se aborden sus fases.

| ADR                                                                      | Decisión                                                                                | Estado    |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | --------- |
| [001](001-monolito-modular-hexagonal.md)                                 | Monolito modular con arquitectura hexagonal                                             | Aceptada  |
| [002](002-nestjs-capa-exterior.md)                                       | NestJS (con Fastify) solo como capa exterior                                            | Aceptada  |
| [003](003-postgresql-columnas-jsonb.md)                                  | PostgreSQL con columnas relacionales y JSONB                                            | Aceptada  |
| [004](004-tipos-coleccion-en-codigo.md)                                  | Tipos de colección como definiciones en código y versionadas                            | Propuesta |
| [005](005-ficha-y-copia.md)                                              | Separar la ficha de la obra (CatalogEntry) de la copia (Item)                           | Propuesta |
| [006](006-igdb-rawg.md)                                                  | IGDB como proveedor principal y RAWG como respaldo                                      | Propuesta |
| [007](007-jwt-y-refresh-cookie.md)                                       | JWT corto en memoria y refresh token opaco en cookie HttpOnly                           | Aceptada  |
| [008](008-drizzle-orm.md)                                                | Drizzle ORM detrás de repositorios                                                      | Aceptada  |
| [009](009-credenciales-argon2id-hibp.md)                                 | Credenciales con Argon2id y comprobación de contraseñas filtradas                       | Aceptada  |
| [010](010-registro-sin-enumeracion-y-emails.md)                          | Registro sin enumeración de cuentas y emails por puerto                                 | Aceptada  |
| [011](011-rate-limiting-y-bloqueo-progresivo.md)                         | Rate limiting en Redis y bloqueo progresivo de login                                    | Aceptada  |
| [012](012-openapi-desde-zod-y-cliente-generado.md)                       | OpenAPI 3.1 desde Zod y cliente Angular generado                                        | Aceptada  |
| [013](013-opentelemetry-trazas.md)                                       | OpenTelemetry: trazas HTTP, PostgreSQL y Redis enlazadas con los logs                   | Aceptada  |
| [014](014-validacion-de-campos-por-estrategias.md)                       | Validación de campos con estrategias por tipo de dato detrás de un puerto               | Aceptada  |
| [025](025-primeng.md)                                                    | PrimeNG como librería de componentes del frontend                                       | Aceptada  |
| [026](026-monorepo-npm-workspaces.md)                                    | Monorepo con npm workspaces                                                             | Aceptada  |
| [027](027-despliegue-portable.md)                                        | Despliegue portable: imágenes por pieza, configuración por entorno y migraciones aparte | Aceptada  |
| [028](028-terminos-igdb-rawg.md)                                         | Uso de IGDB y RAWG según sus términos: uso no comercial, atribución y caché acotada     | Aceptada  |
| [029](029-tareas-en-segundo-plano-bullmq.md)                             | Tareas en segundo plano con BullMQ sobre el Redis de la app                             | Aceptada  |
| [030](030-campos-propios-por-coleccion.md)                               | Campos propios por colección: definición en JSONB con claves estables                   | Aceptada  |
| [031](031-fotos-almacenamiento-privado.md)                               | Fotos de los ítems en almacenamiento privado con URLs firmadas                          | Aceptada  |
| [032](032-importacion-csv-en-dos-pasos.md)                               | Importación de CSV en dos pasos: identificar y revisar, después confirmar               | Aceptada  |
| [033](033-exportacion-en-segundo-plano.md)                               | Exportación CSV y JSON en segundo plano, guardada 24 horas en la base de datos          | Aceptada  |
| [034](034-perfiles-publicos.md)                                          | Perfiles públicos en su propio módulo, con alias único y vista pública propia           | Aceptada  |
| [035](035-visibilidad-y-vistas-publicas.md)                              | Visibilidad de colecciones, ítems y campos, con vistas públicas de lista blanca         | Aceptada  |
| [036](036-seguir-coleccionistas.md)                                      | Seguir a coleccionistas dentro del módulo de perfiles                                   | Aceptada  |
| [037](037-portal-y-feed.md)                                              | Portal de novedades y feed con una proyección de actividad alimentada por eventos       | Aceptada  |
| [038](038-moderacion-inicial-y-rol-moderador.md)                         | Moderación inicial: rol moderator y comando de administración                           | Aceptada  |
| [039](039-comentarios-y-me-gusta.md)                                     | Comentarios y me gusta en un módulo social                                              | Aceptada  |
| [040](040-valoraciones-por-dimension.md)                                 | Valoraciones por dimensión con mediana y mínimo de votos                                | Aceptada  |
| [041](041-notificaciones-outbox-y-sse.md)                                | Notificaciones en la app con bandeja de salida y SSE                                    | Aceptada  |
| [042](042-mensajes-privados.md)                                          | Mensajes privados entre dos personas                                                    | Aceptada  |
| [043](043-denuncias-bloqueos-y-cola-de-moderacion.md)                    | Denuncias, bloqueos y cola de moderación auditada                                       | Aceptada  |
| [044](044-intercambios-con-maquina-de-estados.md)                        | Intercambios de ítems por ítems con máquina de estados                                  | Aceptada  |
| [045](045-reputacion-por-valoraciones-de-intercambios.md)                | Reputación a partir de valoraciones de intercambios completados                         | Aceptada  |
| [046](046-tablon-de-anuncios.md)                                         | Tablón de anuncios de venta, compra y cambio                                            | Aceptada  |
| [047](047-agregador-de-noticias-con-descarga-segura.md)                  | Agregador de noticias con descarga segura de feeds                                      | Aceptada  |
| [048](048-avisos-por-correo-con-preferencias.md)                         | Avisos por correo con preferencias                                                      | Aceptada  |
| [049](049-lista-de-deseos-con-avisos-del-tablon.md)                      | Lista de deseos con avisos del tablón                                                   | Aceptada  |
| [050](050-prestamos-con-aviso-de-vencimiento.md)                         | Préstamos con aviso de vencimiento                                                      | Aceptada  |
| [051](051-fotos-por-componente-y-defectos.md)                            | Fotos por componente y marcado de defectos                                              | Aceptada  |
| [052](052-sets-por-completar-con-progreso.md)                            | Sets por completar con progreso                                                         | Aceptada  |
| [053](053-informe-de-coleccion-en-pdf.md)                                | Informe de colección en PDF                                                             | Aceptada  |
| [054](054-pwa-y-escaner-de-codigos-con-indice-propio.md)                 | PWA y escáner de códigos con índice propio                                              | Aceptada  |
| [055](055-rol-releido-y-sesiones-revocadas-al-cambiar-el-rol.md)         | Rol releído en rutas protegidas y sesiones revocadas al cambiar el rol                  | Aceptada  |
| [056](056-indice-de-codigos-sin-reescritura.md)                          | Índice de códigos: la primera identificación se conserva                                | Aceptada  |
| [057](057-bloqueos-en-toda-la-comunidad.md)                              | Los bloqueos se aplican en toda la comunidad                                            | Aceptada  |
| [058](058-reputacion-compuesta-por-niveles.md)                           | Reputación compuesta por niveles con desglose                                           | Aceptada  |
| [059](059-logros-con-motor-de-reglas-por-eventos.md)                     | Logros e insignias con un motor de reglas que escucha eventos                           | Aceptada  |
| [060](060-retos-con-fases-por-fechas.md)                                 | Retos y eventos con fases por fechas y resultados periódicos                            | Aceptada  |
| [061](061-tarjetas-para-redes-con-open-graph.md)                         | Compartir en redes con páginas Open Graph y tarjetas PNG                                | Aceptada  |
| [062](062-valor-de-mercado-con-instantaneas-semanales.md)                | Valor de mercado estimado con instantáneas semanales                                    | Aceptada  |
| [063](063-verificacion-en-dos-pasos-con-totp.md)                         | Verificación en dos pasos con TOTP y códigos de recuperación                            | Aceptada  |
| [064](064-passkeys-con-webauthn.md)                                      | Passkeys con WebAuthn para entrar sin contraseña                                        | Aceptada  |
| [065](065-identificar-juegos-por-foto-con-ocr-propio.md)                 | Identificar juegos por la foto de la portada con OCR propio                             | Aceptada  |
| [066](066-bloqueo-de-login-por-cuenta-e-ip.md)                           | Bloqueo de login por cuenta e IP, con IP de confianza                                   | Aceptada  |
| [067](067-configuracion-segura-por-defecto.md)                           | Configuración segura por defecto y bloqueo de login cerrado sin Redis                   | Aceptada  |
| [068](068-contenedores-y-base-de-datos-con-minimo-privilegio.md)         | Contenedores y base de datos con el mínimo privilegio                                   | Aceptada  |
| [069](069-busqueda-escrita-primero-en-el-catalogo.md)                    | La búsqueda de juegos escrita a mano mira primero en nuestro catálogo                   | Aceptada  |
| [070](070-peliculas-con-tmdb.md)                                         | Películas como segundo tipo de colección, con TMDB                                      | Aceptada  |
| [071](071-escrituras-concurrentes-sin-actualizaciones-perdidas.md)       | Escrituras concurrentes sin actualizaciones perdidas                                    | Aceptada  |
| [072](072-alta-por-voz-con-whisper.md)                                   | Alta de juegos por voz con Whisper detrás de un puerto                                  | Aceptada  |
| [073](073-etiquetas-de-igdb-para-desambiguar.md)                         | Etiquetas de IGDB para distinguir juegos con el mismo nombre                            | Aceptada  |
| [074](074-acuerdos-de-compraventa-e-intercambio-con-reserva-de-items.md) | Acuerdos de compraventa e intercambio, con reserva de ítems                             | Aceptada  |
| [075](075-conversion-de-moneda-con-tipos-del-bce.md)                     | Conversión de moneda en las estadísticas con los tipos del BCE                          | Aceptada  |
| [076](076-vistas-de-coleccion-con-orden-y-grupos.md)                     | Vistas de colección con orden y grupos calculados en el dominio                         | Aceptada  |
| [077](077-whisper-incluido-en-el-compose.md)                             | Whisper incluido en el compose, con el modelo en la imagen                              | Aceptada  |
| [078](078-login-con-google.md)                                           | Login con Google por OpenID Connect                                                     | Aceptada  |
| [079](079-observabilidad-con-otlp-y-grafana.md)                          | Métricas, trazas y logs por OTLP, con Grafana opcional en un contenedor                 | Aceptada  |
| [080](080-respaldo-y-fichas-antiguas-al-filtrar-por-etiquetas.md)        | Respaldo y fichas antiguas al filtrar por etiquetas                                     | Aceptada  |
| [081](081-enlace-secreto-renovable.md)                                   | Enlace secreto renovable para las colecciones no listadas                               | Aceptada  |
| [082](082-silo-en-lugar-de-minio.md)                                     | Silo en lugar de MinIO en el compose de desarrollo                                      | Aceptada  |
| [083](083-copias-de-seguridad-cifradas-con-restauracion-probada.md)      | Copias de seguridad cifradas, con restauración probada en la CI                         | Aceptada  |
| [084](084-tipos-de-coleccion-enchufables.md)                             | Tipos de colección enchufables: un modelo común y solo lo que cambia en cada tipo       | Propuesta |
| [085](085-cartas-pokemon-y-magic.md)                                     | Cartas Pokémon y Magic sobre la base común                                              | Propuesta |
| [086](086-libros-con-open-library.md)                                    | Libros con Open Library sobre la base común                                             | Propuesta |
| [087](087-juegos-de-mesa-con-alta-manual.md)                             | Juegos de mesa solo con alta manual, a la espera de una fuente de búsqueda              | Propuesta |
| [088](088-herramientas-para-agentes-webmcp.md)                           | Herramientas para agentes con WebMCP, apagadas por defecto y sin datos privados         | Aceptada  |
| [089](089-feeds-comprimidos-autor-y-extracto-breve.md)                   | Feeds comprimidos y en otras codificaciones, autor y extracto breve                     | Aceptada  |
| [090](090-super-administrador.md)                                        | Súper administrador, permisos delegados y diario de administración                      | Aceptada  |
| [091](091-migraciones-automaticas-en-desarrollo.md)                      | Migraciones automáticas al arrancar en desarrollo                                       | Aceptada  |
| [092](092-fallos-de-envio-de-correos-de-cuenta.md)                       | Un fallo al enviar un correo de cuenta no cambia la respuesta                           | Aceptada  |
| [093](093-fotos-ligeras.md)                                              | Fotos ligeras: reducción en el dispositivo y WebP de 1600 px                            | Aceptada  |
