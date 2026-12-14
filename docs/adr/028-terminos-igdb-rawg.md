# 028. Uso de IGDB y RAWG según sus términos: uso no comercial, atribución y caché acotada

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

El ADR 006 eligió IGDB como proveedor principal de metadatos y RAWG como respaldo, con los términos de uso pendientes de revisar (#23). La app será pública y con comunidad, así que hay que saber qué permiten antes de integrarlos (fase 3). Revisión hecha el 2026-12-14 sobre las fuentes oficiales:

- **IGDB** ([documentación de la API](https://api-docs.igdb.com/)): gratis para uso **no comercial**, bajo el [Twitch Developer Services Agreement](https://legal.twitch.com/legal/developer-agreement). Para uso comercial ofrecen un acuerdo de partner (partner@igdb.com). Límite de **4 peticiones por segundo** y **8 peticiones abiertas** a la vez. Autenticación con credenciales de una aplicación de Twitch (flujo client credentials contra `id.twitch.tv`). La documentación no exige una atribución concreta.
- **RAWG** ([términos de la API](https://rawg.io/tos_api)): el plan gratuito admite uso comercial hasta **20.000 peticiones al mes**, mientras el proyecto no pase de **100.000 usuarios activos al mes o 500.000 páginas vistas**. Exige **citar a RAWG como fuente y poner un enlace activo a RAWG en cada página que use sus datos**. Prohíbe copiar partes del servicio o del contenido a otros servidores sin permiso escrito.

## Decisión

1. **La app se trata como no comercial** mientras no tenga ingresos (ni publicidad, ni suscripciones, ni ventas). Así puede usar IGDB gratis. Antes de cualquier monetización hay que firmar el acuerdo de partner de IGDB o dejar de usarlo; queda como condición de salida en #35 y en el roadmap.
2. **Atribución siempre visible**:
   - Cada ficha guarda su proveedor de origen (`source`) y su id externo.
   - Toda pantalla que muestre datos o imágenes de un proveedor muestra «Datos de IGDB» o «Datos de RAWG» con un enlace activo a la ficha en el proveedor (o a su portada). Para RAWG es obligatorio; para IGDB se hace igual por cortesía y coherencia.
   - El buscador del alta asistida muestra la atribución del proveedor que ha respondido.
3. **Caché acotada, sin rehospedar contenido**:
   - Las búsquedas se cachean en Redis con TTL corto (horas), solo para no repetir llamadas.
   - La ficha (`CatalogEntry`, ADR 005) guarda solo los campos que la app necesita (título, plataformas, fecha, géneros, desarrolladora, editora, id de imagen) y se refresca en segundo plano (#27). No se descarga ni se vuelve a servir ninguna imagen: las portadas se enlazan a la CDN del proveedor (`images.igdb.com`, `media.rawg.io`).
4. **Límites técnicos en el adaptador** (#25):
   - IGDB: limitador propio de 4 peticiones por segundo y como máximo 8 a la vez, compartido entre réplicas a través de Redis.
   - RAWG: presupuesto mensual por debajo de 20.000 peticiones (alerta al 80 %); solo se consulta cuando IGDB falla o no encuentra resultados (#28).
   - Las búsquedas de los usuarios pasan por la caché y por un límite propio en `/metadata/search` antes de llegar al proveedor.
5. **Credenciales por entorno** (ADR 027): `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET` y `RAWG_API_KEY`, opcionales. Si faltan, el proveedor se desactiva y la app sigue funcionando con el alta manual.

## Alternativas

- Solo RAWG: permite uso comercial, pero su cuota gratuita (20.000 al mes) no aguanta las búsquedas de una comunidad sin una caché muy agresiva, y sus datos de ediciones y plataformas son más pobres. Se mantiene como respaldo.
- Pedir ya el acuerdo de partner de IGDB: no hace falta mientras la app no tenga ingresos.
- Descargar y servir las portadas desde nuestro almacenamiento: más rápido y sin depender de la CDN del proveedor, pero RAWG lo prohíbe sin permiso y para IGDB no está claro. Se descarta.

## Consecuencias

- Positivas: la integración cumple los términos de ambos proveedores desde el primer día, y cuándo hay que renegociar queda escrito.
- Positivas: sin credenciales la app sigue funcionando, lo que permite desplegarla antes de dar de alta las aplicaciones en Twitch y RAWG.
- Negativas o riesgos: monetizar la app exige antes un acuerdo con IGDB. Los términos pueden cambiar; se revisan antes de abrir la comunidad (fase 5) y en cada cambio de modelo de negocio.
- Negativas o riesgos: las portadas dependen de la disponibilidad de la CDN del proveedor; si falla, se muestra el placeholder.
