import { InMemoryPlatformCatalog } from './in-memory-platform-catalog.js';
import { platformCatalogContract } from './platform-catalog.contract.js';
import { GAME_BOY, PS2, SWITCH } from './platform.fixtures.js';

platformCatalogContract('en memoria', () =>
  Promise.resolve(
    new InMemoryPlatformCatalog([SWITCH, PS2, GAME_BOY], {
      igdb: { [PS2.id]: '8', [SWITCH.id]: '130', [GAME_BOY.id]: '33' },
    }),
  ),
);
