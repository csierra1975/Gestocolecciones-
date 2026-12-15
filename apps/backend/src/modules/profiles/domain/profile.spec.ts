import { normalizeHandle, Profile } from './profile.js';

const NOW = new Date('2026-03-01T10:00:00.000Z');
const details = (overrides = {}) => ({
  handle: 'ada_retro',
  displayName: 'Ada',
  bio: 'Coleccionista de PS2',
  country: 'es',
  ...overrides,
});
const issuesOf = (overrides: object) => {
  const result = Profile.create({ userId: 'u1', details: details(overrides), now: NOW });
  return result.ok ? [] : result.error.issues;
};

describe('Profile', () => {
  it('normaliza el alias y los textos opcionales', () => {
    const created = Profile.create({
      userId: 'u1',
      details: details({ handle: ' @Ada_Retro ', displayName: '  ', bio: ' Hola ' }),
      now: NOW,
    });
    expect(created.ok && created.value.toProps()).toEqual({
      userId: 'u1',
      handle: 'ada_retro',
      displayName: null,
      bio: 'Hola',
      country: 'ES',
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(normalizeHandle('@ADA')).toBe('ada');
  });

  it('valida el alias: longitud, caracteres y alias reservados', () => {
    expect(issuesOf({ handle: 'ab' })).toEqual([{ path: 'handle', code: 'too_short' }]);
    expect(issuesOf({ handle: 'a'.repeat(31) })).toEqual([{ path: 'handle', code: 'too_long' }]);
    expect(issuesOf({ handle: '1ada' })).toEqual([{ path: 'handle', code: 'invalid_handle' }]);
    expect(issuesOf({ handle: 'ada-retro' })).toEqual([{ path: 'handle', code: 'invalid_handle' }]);
    expect(issuesOf({ handle: 'Admin' })).toEqual([{ path: 'handle', code: 'handle_reserved' }]);
  });

  it('valida nombre, biografía y país', () => {
    expect(issuesOf({ displayName: 'x'.repeat(51), bio: 'x'.repeat(501), country: 'ESP' })).toEqual(
      [
        { path: 'displayName', code: 'too_long' },
        { path: 'bio', code: 'too_long' },
        { path: 'country', code: 'invalid_country' },
      ],
    );
    expect(issuesOf({ displayName: null, bio: null, country: null })).toEqual([]);
  });

  it('al editar conserva la fecha de alta y actualiza la de cambio', () => {
    const created = Profile.create({ userId: 'u1', details: details(), now: NOW });
    if (!created.ok) throw new Error('debería crearse');
    const later = new Date('2026-03-02T10:00:00.000Z');
    const edited = created.value.edit(details({ handle: 'ada2' }), later);
    expect(edited.ok && edited.value.toProps()).toMatchObject({
      handle: 'ada2',
      createdAt: NOW,
      updatedAt: later,
    });
    expect(created.value.edit(details({ handle: 'x' }), later).ok).toBe(false);
  });
});
