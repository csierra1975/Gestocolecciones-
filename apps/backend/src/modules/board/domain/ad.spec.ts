import { Ad } from './ad.js';

const now = new Date('2026-06-01T10:00:00.000Z');
const create = (over: Partial<Parameters<typeof Ad.create>[0]> = {}) =>
  Ad.create({ id: 'a1', ownerId: 'u1', type: 'sell', title: ' Chrono Trigger ', now, ...over });

describe('Ad', () => {
  it('nace abierto, con título limpio, versión 1 y caducidad a los 60 días', () => {
    const ad = create({
      description: '  En buen estado\u0000 ',
      price: { amountMinor: 4500, currency: 'EUR' },
    });
    expect(ad.ok && ad.value.toProps()).toMatchObject({
      status: 'open',
      title: 'Chrono Trigger',
      description: 'En buen estado',
      version: 1,
      expiresAt: new Date('2026-07-31T10:00:00.000Z'),
    });
    expect(ad.ok && ad.value.toProps().price?.amountMinor).toBe(4500);
  });

  it('un precio ausente es «a convenir»', () => {
    const ad = create({ type: 'buy' });
    expect(ad.ok && ad.value.toProps().price).toBeNull();
  });

  const issues = (over: Partial<Parameters<typeof Ad.create>[0]>) => {
    const ad = create(over);
    return ad.ok ? [] : ad.error.issues.map((i) => `${i.path}:${i.code}`);
  };

  it('valida tipo, título, descripción y precio', () => {
    expect(issues({ type: 'rent' })).toEqual(['type:invalid_value']);
    expect(issues({ title: '   ' })).toEqual(['title:required']);
    expect(issues({ title: 'x'.repeat(121) })).toEqual(['title:too_long']);
    expect(issues({ description: 'x'.repeat(2001) })).toEqual(['description:too_long']);
    expect(issues({ price: { amountMinor: -1, currency: 'EUR' } })).toEqual([
      'price.amountMinor:invalid_amount',
    ]);
    expect(issues({ price: { amountMinor: 100, currency: 'XX' } })).toEqual([
      'price.currency:invalid_currency',
    ]);
  });

  it('un cambio no lleva precio', () => {
    expect(issues({ type: 'swap', price: { amountMinor: 100, currency: 'EUR' } })).toEqual([
      'price:not_allowed_in_swap',
    ]);
  });

  it('no admite enlaces ni correos, para que el trato pase por los mensajes', () => {
    expect(issues({ description: 'Mira https://tienda.es' })).toEqual([
      'description:links_not_allowed',
    ]);
    expect(issues({ title: 'www.tienda.es' })).toEqual(['title:links_not_allowed']);
    expect(issues({ description: 'Escribe a yo@correo.es' })).toEqual([
      'description:contact_info_not_allowed',
    ]);
  });

  it('cierra con la versión siguiente y cerrar uno cerrado no cambia nada', () => {
    const ad = create();
    if (!ad.ok) throw new Error('setup');
    const later = new Date('2026-06-02T10:00:00.000Z');
    const closed = ad.value.close(later);
    expect(closed.toProps()).toMatchObject({ status: 'closed', version: 2, updatedAt: later });
    expect(closed.close(later)).toBe(closed);
  });

  it('está abierto solo si no está cerrado ni ha caducado', () => {
    const ad = create();
    if (!ad.ok) throw new Error('setup');
    expect(ad.value.isOpenAt(now)).toBe(true);
    expect(ad.value.isOpenAt(new Date('2026-07-31T10:00:00.000Z'))).toBe(false);
    expect(ad.value.close(now).isOpenAt(now)).toBe(false);
  });
});
