# 088. Herramientas para agentes de IA con WebMCP, apagadas por defecto y sin datos privados

- Estado: Aceptada
- Fecha: 2026-12-22

## Contexto

Queremos que un agente de IA que navega con la persona pueda saber qué se puede hacer en la
aplicación, consultar, navegar y rellenar formularios sin rastrear la página. [WebMCP](https://webmachinelearning.github.io/webmcp/)
lo permite: la web registra herramientas en el navegador. Es un borrador de un grupo comunitario
del W3C, la API ya ha cambiado de sitio (`navigator.modelContext`, `document.modelContext` y, en
el borrador actual, `window.toolManager`) y solo algunos navegadores y agentes la usan.

La condición de la persona: los datos privados (precio pagado, notas, estado de la copia...)
nunca salen hacia los agentes; solo datos públicos y notorios de cada obra.

## Decisión

- **Un solo adaptador** (`core/agent/model-context.ts`) conoce la API del navegador. Hoy usa
  `document.modelContext`, que es lo que publican los navegadores. Sin API, la aplicación funciona igual.
- **Apagado por defecto.** Se enciende en «Mi cuenta», por persona y navegador, y solo con sesión
  iniciada. El código de las herramientas se descarga solo entonces.
- **Lista de lo permitido.** Cada respuesta se construye campo a campo. De un ítem salen título,
  clase, plataforma, año y subtítulo; los ocultos al compartir no salen. De una colección propia,
  id, nombre y tipo. No hay estadísticas, perfiles ni retos: no son datos de la obra.
- **Consultar y navegar:** `list_my_collections`, `list_collection_types`, `search_my_items`,
  `get_public_collection`, `search_catalog` y `open_screen` (lista cerrada, sin ficha de ítem,
  edición, estadísticas, cuenta, mensajes ni tratos).
- **Rellenar sin enviar:** `fill_collection_form`, `fill_item_form` (solo alta: título, clase,
  plataforma y ficha del catálogo) y `fill_wishlist_form` (solo el título). Guarda la persona.
- **Nunca** hay herramientas para borrar, compartir o publicar, enviar mensajes, cerrar tratos,
  importar, exportar, moderar ni tocar la cuenta. Un test fija la lista exacta.
- Las descripciones de las herramientas van en inglés: las lee un modelo, no son interfaz.
- Cada pantalla tiene su título traducido y hay un enlace para saltar al contenido.

## Alternativas

- Formularios declarativos (`toolname`): encajan mal con los componentes de PrimeNG.
- Un servidor MCP aparte: necesita su propia autorización; se valorará si hace falta usar la
  aplicación sin navegador.

## Consecuencias

- Positivas: el agente actúa sin adivinar la pantalla y sin recibir datos privados por las herramientas.
- **Límite:** WebMCP no es una barrera. Un agente que controle la pantalla o el ratón ve lo mismo
  que la persona (por ejemplo, precios en la colección o notas en la lista de deseos) y puede pulsar
  cualquier botón. Restringirlo (un «modo agente» aplicado por el servidor) queda **pendiente de
  estudio**.
- El título lo escribe la persona y se entrega tal cual, igual que el nombre de sus colecciones.
- La API puede volver a cambiar: se adapta en un fichero.
- Para usuarios reales en Chrome hay que registrar el dominio en la prueba de origen (cabecera
  `Origin-Trial`); en local basta `chrome://flags/#enable-webmcp-testing`.
