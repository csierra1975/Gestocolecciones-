# Arquitectura del frontend

## Estructura

```
apps/frontend/src/app/
  core/            singletons: interceptores, guards, layout (shell, navegación), config de PrimeNG y Transloco
  shared/          componentes de presentación, pipes, directivas y utilidades sin estado de negocio
  data-access/     clientes generados desde OpenAPI + servicios finos sobre ellos
  features/
    <feature>/     auth, collections, items, profile...
      <feature>.routes.ts      rutas con lazy loading
      pages/                   contenedores (smart) enrutados
      components/              presentación específica de la feature
      <feature>.store.ts       NgRx Signal Store
      *.spec.ts                tests junto al código
```

Dependencias permitidas: `features → shared | core | data-access`; `shared → nada de features`; `data-access → contracts`. Una feature nunca importa otra; si dos la necesitan, sube la pieza a `shared`.

## Componentes

```ts
@Component({
  selector: 'gc-item-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Card, Tag, TranslocoPipe, MoneyPipe],
  templateUrl: './item-card.html',
})
export class ItemCard {
  readonly item = input.required<ItemSummary>();
  readonly open = output<ItemId>();
  protected readonly cover = computed(() => this.item().coverUrl ?? null);
}
```

- Prefijo de selector `gc-`.
- Plantillas y estilos en ficheros aparte cuando pasan de unas pocas líneas.
- Sin lógica en plantillas más allá de lecturas de signals y `computed`.
- `@defer` para bloques pesados por debajo del pliegue (galerías, estadísticas).
- `NgOptimizedImage` para portadas y fotos.

## Estado con NgRx Signal Store

```ts
export const ItemsStore = signalStore(
  withState<ItemsState>({ items: [], cursor: null, status: 'idle', filters: initialFilters }),
  withComputed(({ items }) => ({ isEmpty: computed(() => items().length === 0) })),
  withMethods((store, api = inject(ItemsApi)) => ({
    load: rxMethod<ItemFilters>(
      pipe(
        tap(() => patchState(store, { status: 'loading' })),
        switchMap((f) =>
          api.list(f).pipe(
            tapResponse({
              next: (page) =>
                patchState(store, { items: page.items, cursor: page.next, status: 'ready' }),
              error: (e: ProblemDetails) => patchState(store, { status: 'error', error: e.code }),
            }),
          ),
        ),
      ),
    ),
  })),
);
```

- Un store por feature, proporcionado en las rutas de la feature (no `providedIn: 'root'` salvo estado global como la sesión).
- Estado mínimo y serializable; lo derivado va en `withComputed`.
- `status: 'idle' | 'loading' | 'ready' | 'error'` explícito para pintar los estados de la UI.

## Data-access

- Clientes generados desde el OpenAPI del backend: un cambio de contrato rompe la compilación, no la ejecución.
- Esquemas Zod compartidos en `@gestocolecciones/contracts` para validar formularios con las mismas reglas que el backend.
- Paginación por cursor; bloqueo optimista con `ETag` / `If-Match` al editar.

## Formularios dinámicos

La UI no conoce los campos de un videojuego: los pinta a partir del esquema de `/collections/{id}/schema`.

- `DynamicFormBuilder` crea un `FormGroup` tipado desde el esquema.
- Un registro de componentes de campo (Strategy + Registry, igual que en el backend) asocia cada `dataType` a su componente: texto, número, moneda, fecha, select, plataforma, rating...
- Añadir un tipo de campo = un componente nuevo + registrarlo. Ningún `@switch` gigante por tipo.
- Etiquetas de campos del tipo: claves de traducción. Campos personalizados: texto del usuario, no se traducen.
- Alta asistida: buscador con debounce de 300 ms, selector de plataforma, candidatos con portada; al elegir, se precarga el formulario. Si el buscador falla, aviso y el formulario manual sigue disponible.

## Transversales en `core`

- **Interceptor de autenticación**: añade el token de acceso (en memoria); ante un 401 renueva con la cookie de refresco una sola vez, encolando las peticiones concurrentes.
- **Interceptor de errores**: traduce Problem Details a mensajes de usuario (claves de Transloco) mostrados con `Toast` / `Message` de PrimeNG.
- **Guards funcionales** (`CanActivateFn`) para zonas autenticadas y roles.
- **Tema**: `providePrimeNG({ theme: { preset: GestoPreset, options: { darkModeSelector: '.app-dark' } } })` en `app.config.ts`; ver `ui-guidelines.md`.
- **i18n**: `provideTransloco` con `es` por defecto e `en`; idioma desde el perfil o el navegador.

## Rutas

- Lazy loading por feature con `loadChildren` / `loadComponent`.
- `withComponentInputBinding()` para recibir parámetros de ruta como `input()`.
- Títulos de página traducidos (`TitleStrategy`).
