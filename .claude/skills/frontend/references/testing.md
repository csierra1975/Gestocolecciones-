# Testing del frontend

| Nivel                   | Qué cubre                                                                                     | Herramientas                                               |
| ----------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Unitario                | Componentes de presentación, pipes, utilidades                                                | Vitest + Angular Testing Library                           |
| Store                   | Estado, `computed`, métodos con el servicio de data-access sustituido                         | Vitest                                                     |
| Integración de pantalla | Contenedor + store + componentes con HTTP simulado                                            | Angular Testing Library + `provideHttpClientTesting` o MSW |
| Formularios dinámicos   | `DynamicFormBuilder` y el registro de campos con esquemas reales                              | Vitest                                                     |
| Interceptores           | Renovación única ante 401 con peticiones en cola; traducción de Problem Details               | Vitest + `HttpTestingController`                           |
| End-to-end              | Flujos críticos: registro, crear colección, alta asistida, alta manual, campos personalizados | Playwright, backend con proveedores simulados              |
| Accesibilidad           | Reglas automáticas en pantallas clave                                                         | `@axe-core/playwright`                                     |

## Reglas

- **Prueba comportamiento, no implementación**: busca por rol y texto accesible (`getByRole('button', { name: ... })`), no por clases CSS ni por `data-testid` salvo que no haya alternativa.
- Interactúa como un usuario (`userEvent`), incluido el teclado.
- Cubre los estados: cargando, vacío, error y datos.
- Ejecuta los tests con el idioma por defecto (`es`) cargado, para detectar claves sin traducir.
- Sin esperas arbitrarias; usa `findBy*` o los relojes falsos de Vitest.
- Los e2e no llaman a IGDB ni a ningún servicio real.

## Comandos

Desde la raíz: `npm test`, `npm run lint`, `npm run typecheck`. Para iterar, ejecuta solo el fichero que tocas.
