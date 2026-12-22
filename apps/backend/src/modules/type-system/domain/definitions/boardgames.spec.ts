import { createTypeRegistry } from '../../type-system.module.js';
import { BOARDGAMES_TYPE } from './boardgames.js';

describe('tipo Juegos de mesa (ADR 087)', () => {
  it('está registrado con una sola clase', () => {
    expect(createTypeRegistry().find('boardgames')).toBe(BOARDGAMES_TYPE);
    expect(BOARDGAMES_TYPE.kinds.map(({ kind }) => kind)).toEqual(['boardgame']);
  });

  it('solo tiene alta manual: los datos del juego van en la copia y ninguno es obligatorio', () => {
    const fields = BOARDGAMES_TYPE.kinds[0]?.fields ?? [];

    expect(BOARDGAMES_TYPE.work).toBeUndefined();
    expect(BOARDGAMES_TYPE.marketEstimate).toBe(false);
    expect(fields.map(({ key }) => key)).toEqual([
      'minPlayers',
      'maxPlayers',
      'playingTime',
      'minAge',
      'publisher',
      'edition',
      'languages',
      'completeness',
      'sleeved',
      'ownedExpansions',
      'barcode',
      'playStatus',
    ]);
    expect(fields.filter(({ required }) => required)).toEqual([]);
  });
});
