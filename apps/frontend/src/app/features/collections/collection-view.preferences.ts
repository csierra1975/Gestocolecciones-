import { DOCUMENT, inject, Injectable } from '@angular/core';
import {
  CARD_FIELDS,
  COLLECTION_VIEWS,
  GROUPINGS,
  SORT_OPTIONS,
  type CardField,
  type CollectionView,
  type ItemArrangement,
} from './collection-view-model';

export const VIEW_PREFERENCES_KEY = 'gc.collection-view';

export interface CollectionViewPreferences extends ItemArrangement {
  readonly view?: CollectionView;
  readonly fields?: readonly CardField[];
}

/** Lo guardado puede ser de otra versión de la app o estar tocado: cada dato vale por separado. */
function sanitize(stored: unknown): CollectionViewPreferences {
  if (typeof stored !== 'object' || stored === null) return {};
  const raw = stored as Record<string, unknown>;
  const view = COLLECTION_VIEWS.find((v) => v === raw['view']);
  const fields = raw['fields'];
  const sorting = SORT_OPTIONS.find((o) => o.sort === raw['sort'] && o.order === raw['order']);
  const group = GROUPINGS.find((g) => g === raw['group']);
  return {
    ...(view ? { view } : {}),
    ...(Array.isArray(fields) ? { fields: CARD_FIELDS.filter((f) => fields.includes(f)) } : {}),
    ...(sorting ? { sort: sorting.sort, order: sorting.order } : {}),
    ...(group ? { group } : {}),
  };
}

/**
 * Cómo le gusta ver sus colecciones a quien usa este dispositivo (ADR 076). Vive en el navegador:
 * en el móvil y en el ordenador se suelen querer vistas distintas. Sin almacenamiento (modo
 * privado, cookies bloqueadas) la pantalla funciona igual, sin recordar.
 */
@Injectable({ providedIn: 'root' })
export class CollectionViewPreferencesService {
  private readonly window = inject(DOCUMENT).defaultView;

  read(): CollectionViewPreferences {
    try {
      const raw = this.window?.localStorage.getItem(VIEW_PREFERENCES_KEY);
      return raw ? sanitize(JSON.parse(raw)) : {};
    } catch {
      return {};
    }
  }

  save(change: CollectionViewPreferences): void {
    try {
      this.window?.localStorage.setItem(
        VIEW_PREFERENCES_KEY,
        JSON.stringify({ ...this.read(), ...change }),
      );
    } catch {
      // Sin almacenamiento no se recuerda; la elección sigue valiendo en esta visita.
    }
  }

  /** Pantalla compacta (< 600 px, DESIGN.md): ahí la vista por defecto son las tarjetas. */
  isCompact(): boolean {
    const window = this.window;
    return window !== null && 'matchMedia' in window
      ? window.matchMedia('(max-width: 599px)').matches
      : false;
  }
}
