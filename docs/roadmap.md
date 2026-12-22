# Roadmap de Gestocolecciones

Tareas del [documento de diseño](https://claude.ai/artifact/6DsUTr6A75boDoL3Qg4eF7), organizadas en issues de GitHub con un milestone por fase. Las fases 0 a 4 forman el MVP, las 5 a 7 la comunidad y las 8 y 9 las funcionalidades ampliadas.

El progreso se sigue en la pestaña [Milestones](https://github.com/csierra1975/gestocolecciones-/milestones) (porcentaje completado por fase) y en [Issues](https://github.com/csierra1975/gestocolecciones-/issues).

Flujo de trabajo: cada tarea se desarrolla en su propia rama y se cierra con un pull request que incluya `Closes #N`.

## Fase 0: Cimientos

Monorepo, CI, Docker Compose, esqueleto hexagonal, configuración, logs y health checks. Parte del MVP.

- [#1 Monorepo con backend, frontend y paquete de contratos](https://github.com/csierra1975/Gestocolecciones-/issues/1) (infra)
- [#2 CI en GitHub Actions: lint, tipos y tests](https://github.com/csierra1975/Gestocolecciones-/issues/2) (infra, testing)
- [#3 Docker Compose para desarrollo](https://github.com/csierra1975/Gestocolecciones-/issues/3) (infra)
- [#4 Esqueleto hexagonal del backend (NestJS + Fastify)](https://github.com/csierra1975/Gestocolecciones-/issues/4) (backend)
- [#5 Configuración validada, logs y health checks](https://github.com/csierra1975/Gestocolecciones-/issues/5) (backend, infra)
- [#6 Esqueleto del frontend Angular](https://github.com/csierra1975/Gestocolecciones-/issues/6) (frontend)
- [#7 ADRs iniciales en docs/adr](https://github.com/csierra1975/Gestocolecciones-/issues/7) (documentation)

## Fase 1: Cuentas

Registro, verificación de email, login, refresh con rotación, logout, recuperación de contraseña y rate limiting. Parte del MVP.

- [#8 Módulo identity: usuarios y credenciales](https://github.com/csierra1975/Gestocolecciones-/issues/8) (backend, seguridad)
- [#9 Registro y verificación de email](https://github.com/csierra1975/Gestocolecciones-/issues/9) (backend)
- [#10 Login, refresh con rotación y logout](https://github.com/csierra1975/Gestocolecciones-/issues/10) (backend, seguridad)
- [#11 Recuperación de contraseña](https://github.com/csierra1975/Gestocolecciones-/issues/11) (backend, seguridad)
- [#12 Rate limiting, bloqueo progresivo y cabeceras de seguridad](https://github.com/csierra1975/Gestocolecciones-/issues/12) (backend, seguridad)
- [#13 Pantallas de autenticación en Angular](https://github.com/csierra1975/Gestocolecciones-/issues/13) (frontend)
- [#14 Tests de cuentas: API y end-to-end](https://github.com/csierra1975/Gestocolecciones-/issues/14) (testing)

## Fase 2: Colecciones e ítems manuales

TypeRegistry con el tipo Videojuegos, colecciones, ítems con alta manual, formulario dinámico, catálogo de plataformas, listado con filtros y paginación. Primer MVP usable.

- [#15 TypeRegistry y tipo de colección Videojuegos](https://github.com/csierra1975/Gestocolecciones-/issues/15) (backend)
- [#16 Catálogo de plataformas](https://github.com/csierra1975/Gestocolecciones-/issues/16) (backend)
- [#17 Colecciones: crear, editar, listar y borrar](https://github.com/csierra1975/Gestocolecciones-/issues/17) (backend)
- [#18 Ítems con alta manual](https://github.com/csierra1975/Gestocolecciones-/issues/18) (backend)
- [#19 Listado de ítems con filtros y paginación](https://github.com/csierra1975/Gestocolecciones-/issues/19) (backend)
- [#20 Formulario dinámico en Angular](https://github.com/csierra1975/Gestocolecciones-/issues/20) (frontend)
- [#21 Pantallas de colecciones e ítems](https://github.com/csierra1975/Gestocolecciones-/issues/21) (frontend)
- [#22 Tests de aislamiento entre usuarios y e2e de colecciones](https://github.com/csierra1975/Gestocolecciones-/issues/22) (testing, seguridad)

## Fase 3: Metadatos externos

Puerto MetadataProvider, adaptador IGDB, alta asistida, refresco de ficha y atribución; después RAWG como respaldo. Parte del MVP.

IGDB es gratis solo para uso no comercial: antes de monetizar la app hace falta su acuerdo de partner ([ADR 028](adr/028-terminos-igdb-rawg.md)).

- [#23 Revisar términos de uso de IGDB y RAWG](https://github.com/csierra1975/Gestocolecciones-/issues/23) (decisión)
- [#24 Puerto MetadataProvider y contract tests](https://github.com/csierra1975/Gestocolecciones-/issues/24) (backend, testing)
- [#25 Adaptador IGDB con caché, rate limit y circuit breaker](https://github.com/csierra1975/Gestocolecciones-/issues/25) (backend)
- [#26 Alta asistida en la UI](https://github.com/csierra1975/Gestocolecciones-/issues/26) (frontend)
- [#27 Refresco de ficha y atribución](https://github.com/csierra1975/Gestocolecciones-/issues/27) (backend, frontend)
- [#28 Adaptador RAWG como respaldo](https://github.com/csierra1975/Gestocolecciones-/issues/28) (backend)

## Fase 4: Campos personalizados y fotos

Campos personalizados, filtros, fotos, estadísticas, importación CSV y exportación CSV/JSON. Cierra el MVP.

- [#29 Campos personalizados por colección](https://github.com/csierra1975/Gestocolecciones-/issues/29) (backend, frontend)
- [#30 Filtros por campos personalizados](https://github.com/csierra1975/Gestocolecciones-/issues/30) (backend, frontend)
- [#31 Subida de fotos de ítems](https://github.com/csierra1975/Gestocolecciones-/issues/31) (backend, frontend, seguridad)
- [#32 Estadísticas de colección](https://github.com/csierra1975/Gestocolecciones-/issues/32) (backend, frontend)
- [#33 Importación CSV con identificación y revisión](https://github.com/csierra1975/Gestocolecciones-/issues/33) (backend, frontend)
- [#34 Exportación CSV y JSON](https://github.com/csierra1975/Gestocolecciones-/issues/34) (backend, frontend)
- [#35 Decidir plataforma de despliegue](https://github.com/csierra1975/Gestocolecciones-/issues/35) (infra, decisión)

## Fase 5: Perfil y colecciones públicas

Perfil público, visibilidad, vistas públicas, seguir, portal con novedades y feed. Primera fase de comunidad.

- [#36 Perfil público de usuario](https://github.com/csierra1975/Gestocolecciones-/issues/36) (backend, frontend)
- [#37 Visibilidad de colecciones, ítems y campos](https://github.com/csierra1975/Gestocolecciones-/issues/37) (backend, frontend, seguridad)
- [#38 Seguir a otros coleccionistas](https://github.com/csierra1975/Gestocolecciones-/issues/38) (backend, frontend)
- [#39 Portal con novedades y feed](https://github.com/csierra1975/Gestocolecciones-/issues/39) (backend, frontend)

## Fase 6: Interacción

Comentarios, me gusta, valoraciones, notificaciones con SSE y outbox, mensajes privados, reportes, bloqueos y moderación.

- [#40 Comentarios y me gusta](https://github.com/csierra1975/Gestocolecciones-/issues/40) (backend, frontend, seguridad)
- [#41 Valoraciones por dimensión y de colecciones](https://github.com/csierra1975/Gestocolecciones-/issues/41) (backend, frontend)
- [#42 Notificaciones en la app con SSE y outbox](https://github.com/csierra1975/Gestocolecciones-/issues/42) (backend, frontend)
- [#43 Mensajes privados](https://github.com/csierra1975/Gestocolecciones-/issues/43) (backend, frontend, seguridad)
- [#44 Reportes, bloqueos y cola de moderación](https://github.com/csierra1975/Gestocolecciones-/issues/44) (backend, frontend)
- [#45 Decidir quién modera al principio](https://github.com/csierra1975/Gestocolecciones-/issues/45) (decisión)

## Fase 7: Intercambios y noticias

Intercambios con máquina de estados, conversación y reputación, tablón de anuncios, agregador de noticias y notificaciones por email.

- [#46 Intercambios con máquina de estados](https://github.com/csierra1975/Gestocolecciones-/issues/46) (backend, frontend)
- [#47 Conversación y reputación de intercambios](https://github.com/csierra1975/Gestocolecciones-/issues/47) (backend, frontend)
- [#48 Tablón de anuncios](https://github.com/csierra1975/Gestocolecciones-/issues/48) (backend, frontend)
- [#49 Agregador de noticias](https://github.com/csierra1975/Gestocolecciones-/issues/49) (backend, frontend, seguridad)
- [#50 Notificaciones por email](https://github.com/csierra1975/Gestocolecciones-/issues/50) (backend)
- [#51 Decidir fuentes de noticias](https://github.com/csierra1975/Gestocolecciones-/issues/51) (decisión)
- [#52 Decidir si los intercambios admiten compensación en dinero](https://github.com/csierra1975/Gestocolecciones-/issues/52) (decisión)

## Fase 8: Coleccionista avanzado

PWA con escaneo, lista de deseos, préstamos, fotos por componente, completitud de sets e informe de tasación.

- [#53 PWA con escaneo de códigos de barras por cámara](https://github.com/csierra1975/Gestocolecciones-/issues/53) (frontend, backend)
- [#54 Lista de deseos con avisos](https://github.com/csierra1975/Gestocolecciones-/issues/54) (backend, frontend)
- [#56 Préstamos](https://github.com/csierra1975/Gestocolecciones-/issues/56) (backend, frontend)
- [#57 Fotos por componente y defecto](https://github.com/csierra1975/Gestocolecciones-/issues/57) (backend, frontend)
- [#58 Completitud de sets](https://github.com/csierra1975/Gestocolecciones-/issues/58) (backend, frontend)
- [#59 Informe PDF de tasación](https://github.com/csierra1975/Gestocolecciones-/issues/59) (backend, frontend)

## Fase 9: Comunidad avanzada

Reputación, logros e insignias, retos y eventos, compartir en redes y valor de mercado con histórico.

- [#60 Reputación de usuarios](https://github.com/csierra1975/Gestocolecciones-/issues/60) (backend, frontend)
- [#61 Logros e insignias](https://github.com/csierra1975/Gestocolecciones-/issues/61) (backend, frontend)
- [#62 Retos y eventos](https://github.com/csierra1975/Gestocolecciones-/issues/62) (backend, frontend)
- [#63 Compartir en redes con tarjetas](https://github.com/csierra1975/Gestocolecciones-/issues/63) (frontend, backend)
- [#64 Valor de mercado con histórico](https://github.com/csierra1975/Gestocolecciones-/issues/64) (backend, frontend)

## Después de la fase 9

Candidatas sin fase asignada.

- [#65 Segundo tipo de colección (películas con TMDB)](https://github.com/csierra1975/Gestocolecciones-/issues/65) (backend, frontend)
- Tipos de colección enchufables (ADR 084): base común, cartas Pokémon y Magic (ADR 085), libros (ADR 086) y juegos de mesa con alta manual (ADR 087); queda buscarles una fuente de datos
- Herramientas para agentes de IA con WebMCP (ADR 088); queda estudiar cómo restringir a los agentes que controlan la pantalla
- [#66 2FA y passkeys](https://github.com/csierra1975/Gestocolecciones-/issues/66) (seguridad, backend, frontend)
- [#67 Foro general de coleccionismo](https://github.com/csierra1975/Gestocolecciones-/issues/67) (backend, frontend, decisión)
- [#68 Conversión de moneda en estadísticas](https://github.com/csierra1975/Gestocolecciones-/issues/68) (backend)
- [#155 Identificar juegos con una foto de la portada](https://github.com/csierra1975/Gestocolecciones-/issues/155) (backend, frontend, decisión)
