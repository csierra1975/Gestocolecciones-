import { createAttributesValidator, createTypeRegistry } from '../type-system.module.js';
import { GetWorkDefinition } from './get-work-definition.use-case.js';
import { ReadWorkFacts } from './read-work-facts.use-case.js';

const registry = createTypeRegistry();

describe('GetWorkDefinition', () => {
  it('da la obra del tipo, o null si el tipo no existe', () => {
    const get = new GetWorkDefinition(registry);

    expect(get.execute({ typeId: 'movies' })?.kind).toBe('movie');
    expect(get.execute({ typeId: 'videogames' })?.kind).toBe('game');
    expect(get.execute({ typeId: 'boardgames' })).toBeNull();
  });
});

describe('ReadWorkFacts', () => {
  const read = (data: Record<string, unknown>, typeId = 'movies') =>
    new ReadWorkFacts(registry, createAttributesValidator()).execute({ typeId, data });

  it('se queda con los datos que declara el tipo y quita los vacíos', () => {
    expect(
      read({ directors: ['Ridley Scott'], cast: [], originalTitle: null, summary: 'Replicantes.' }),
    ).toEqual({ directors: ['Ridley Scott'], cast: [] });
  });

  it('descarta lo que no encaja sin perder el resto', () => {
    expect(
      read({ runtimeMinutes: 'mucho', directors: ['Ridley Scott', 7], genres: ['Drama'] }),
    ).toEqual({ genres: ['Drama'] });
  });

  it('no da nada de un tipo desconocido', () => {
    expect(read({ directors: ['Ridley Scott'] }, 'boardgames')).toEqual({});
  });
});
