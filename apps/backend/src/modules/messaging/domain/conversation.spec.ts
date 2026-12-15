import { Conversation } from './conversation.js';

const A = '00000000-0000-7000-8000-000000000001';
const B = '00000000-0000-7000-8000-000000000002';
const C = '00000000-0000-7000-8000-000000000003';
const t = (s: number) => new Date(Date.UTC(2026, 5, 1, 10, 0, s));

describe('Conversation', () => {
  it('ordena a los participantes sea quien sea quien abra', () => {
    const one = Conversation.open({ id: 'x', firstId: B, secondId: A, body: 'hola', now: t(0) });
    expect(one.toProps()).toMatchObject({ userA: A, userB: B, lastSenderId: B });
    expect(one.includes(A) && one.includes(B) && !one.includes(C)).toBe(true);
    expect(one.otherThan(A)).toBe(B);
    expect(one.otherThan(B)).toBe(A);
  });

  it('lo sin leer es lo que escribió la otra persona después de que se leyera', () => {
    const open = Conversation.open({ id: 'x', firstId: A, secondId: B, body: 'hola', now: t(0) });
    expect(open.isUnreadFor(A)).toBe(false);
    expect(open.isUnreadFor(B)).toBe(true);
    const read = open.markRead(B, t(1));
    expect(read.isUnreadFor(B)).toBe(false);
    const reply = read.withMessage(A, 'otra', t(2));
    expect(reply.isUnreadFor(B)).toBe(true);
    expect(reply.withMessage(B, 'vale', t(3)).isUnreadFor(B)).toBe(false);
    expect(reply.withMessage(B, 'vale', t(3)).isUnreadFor(A)).toBe(true);
  });

  it('recorta la vista previa', () => {
    expect(Conversation.preview('a'.repeat(300))).toHaveLength(140);
    expect(Conversation.preview('corto')).toBe('corto');
  });
});
