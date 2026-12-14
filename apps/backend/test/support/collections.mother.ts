import type { CreateCollectionRequest, CreateItemRequest } from '@gestocolecciones/contracts';
import { PS2, SWITCH } from '../../src/modules/catalog/testing/platform.fixtures.js';

/*
 * Object mothers de las peticiones de colecciones e ítems: cuerpos válidos y realistas que
 * cada test ajusta con `overrides` en lo que le importa.
 */

export const aCollectionRequest = (
  overrides: Partial<CreateCollectionRequest> = {},
): CreateCollectionRequest => ({ typeId: 'videogames', name: 'Retro', ...overrides });

/** Un juego físico PAL de PS2 con precio y estado detallado. */
export const aGameRequest = (overrides: Partial<CreateItemRequest> = {}): CreateItemRequest => ({
  kind: 'game',
  title: 'Final Fantasy X',
  purchasePrice: { amountMinor: 2995, currency: 'EUR' },
  purchasePlace: 'Rastro',
  condition: {
    grade: 'very_good',
    components: [
      { component: 'box', grade: 'good' },
      { component: 'manual', grade: 'missing' },
    ],
    defects: [{ defect: 'sun_fade', component: 'box' }],
  },
  attributes: { platform: PS2.id, format: 'physical', region: 'pal' },
  ...overrides,
});

/** Una consola, para los casos que necesitan otra clase. */
export const aConsoleRequest = (overrides: Partial<CreateItemRequest> = {}): CreateItemRequest => ({
  kind: 'hardware',
  title: 'Nintendo Switch OLED',
  attributes: { platform: SWITCH.id, model: 'HEG-001' },
  ...overrides,
});
