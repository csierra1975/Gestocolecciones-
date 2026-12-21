import type { MessagingRepository } from '../application/ports/messaging-repository.js';
import { Conversation } from '../domain/conversation.js';
import { Message } from '../domain/message.js';

export const MSG_ADA = '00000000-0000-7000-8000-000000000001';
export const MSG_BOB = '00000000-0000-7000-8000-000000000002';
export const MSG_CAT = '00000000-0000-7000-8000-000000000003';
const conversationId = (n: number) => `00000000-0000-7000-8000-0000000c000${String(n)}`;
const messageId = (n: number) => `00000000-0000-7000-8000-0000000d000${String(n)}`;
const at = (minutes: number) => new Date(Date.UTC(2026, 5, 1, 10, minutes));

const aMessage = (n: number, conv: number, senderId: string, body: string, minutes = n) => {
  const created = Message.create({
    id: messageId(n),
    conversationId: conversationId(conv),
    senderId,
    rawBody: body,
    now: at(minutes),
  });
  if (!created.ok) throw new Error('mensaje de prueba inválido');
  return created.value;
};

/** Contrato de la persistencia de mensajes, para el fake y PostgreSQL. */
export function messagingRepositoryContract(
  name: string,
  setup: () => Promise<MessagingRepository>,
) {
  describe(`MessagingRepository (${name})`, () => {
    let repo: MessagingRepository;
    beforeEach(async () => {
      repo = await setup();
    });

    const open = async (n: number, from: string, to: string, body: string, minutes = n) => {
      const conversation = Conversation.open({
        id: conversationId(n),
        firstId: from,
        secondId: to,
        body,
        now: at(minutes),
      });
      await repo.saveWithMessage(conversation, aMessage(n, n, from, body, minutes));
      return conversation;
    };

    it('encuentra la conversación de una pareja sea cual sea el orden', async () => {
      await open(1, MSG_BOB, MSG_ADA, 'hola');
      expect((await repo.findBetween(MSG_ADA, MSG_BOB))?.id).toBe(conversationId(1));
      expect((await repo.findBetween(MSG_BOB, MSG_ADA))?.id).toBe(conversationId(1));
      expect(await repo.findBetween(MSG_ADA, MSG_CAT)).toBeNull();
      expect(await repo.findConversation(conversationId(9))).toBeNull();
    });

    it('guarda mensajes nuevos y actualiza la conversación', async () => {
      const first = await open(1, MSG_ADA, MSG_BOB, 'hola');
      const second = first.withMessage(MSG_BOB, 'qué tal', at(5));
      await repo.saveWithMessage(second, aMessage(2, 1, MSG_BOB, 'qué tal', 5));

      const stored = await repo.findConversation(conversationId(1));
      expect(stored?.toProps()).toMatchObject({ lastSenderId: MSG_BOB, lastPreview: 'qué tal' });
      const page = await repo.pageMessages(conversationId(1), 10);
      expect(page.items.map((m) => m.body)).toEqual(['qué tal', 'hola']);
    });

    it('lo que se guarda a la vez desde dos peticiones no se pisa', async () => {
      const first = await open(1, MSG_ADA, MSG_BOB, 'hola');
      // Bob lee y Ada escribe a la vez, las dos partiendo de la misma conversación.
      const read = first.markRead(MSG_BOB, at(4));
      const byAda = first.withMessage(MSG_ADA, 'sigues ahí', at(3));
      const byBob = first.withMessage(MSG_BOB, 'sí', at(5));
      await repo.saveWithMessage(byBob, aMessage(3, 1, MSG_BOB, 'sí', 5));
      await repo.saveRead(read);
      // El mensaje de Ada es anterior pero se guarda el último: no cambia el último mensaje.
      await repo.saveWithMessage(byAda, aMessage(2, 1, MSG_ADA, 'sigues ahí', 3));

      const stored = (await repo.findConversation(conversationId(1)))?.toProps();
      expect(stored).toMatchObject({
        lastMessageAt: at(5),
        lastSenderId: MSG_BOB,
        lastPreview: 'sí',
      });
      // Ada es `user_a` (el id menor) y Bob `user_b`: cada marca conserva la más reciente.
      expect(stored?.readAtA).toEqual(at(3));
      expect(stored?.readAtB).toEqual(at(5));
    });

    it('pagina los mensajes del más reciente al más antiguo', async () => {
      let conversation = await open(1, MSG_ADA, MSG_BOB, 'uno');
      for (const n of [2, 3]) {
        conversation = conversation.withMessage(MSG_ADA, `m${String(n)}`, at(n));
        await repo.saveWithMessage(conversation, aMessage(n, 1, MSG_ADA, `m${String(n)}`));
      }
      const one = await repo.pageMessages(conversationId(1), 2);
      expect(one.items.map((m) => m.body)).toEqual(['m3', 'm2']);
      expect(one.next).not.toBeNull();
      const two = await repo.pageMessages(conversationId(1), 2, one.next ?? undefined);
      expect(two.items.map((m) => m.body)).toEqual(['uno']);
      expect(two.next).toBeNull();
    });

    it('lista las conversaciones de una persona, la más reciente primero, y cuenta las sin leer', async () => {
      await open(1, MSG_BOB, MSG_ADA, 'de bob', 1);
      await open(2, MSG_CAT, MSG_ADA, 'de cat', 2);
      await open(3, MSG_BOB, MSG_CAT, 'ajena', 3);

      const page = await repo.pageConversations(MSG_ADA, 1);
      expect(page.items.map((c) => c.id)).toEqual([conversationId(2)]);
      const rest = await repo.pageConversations(MSG_ADA, 10, page.next ?? undefined);
      expect(rest.items.map((c) => c.id)).toEqual([conversationId(1)]);
      expect(await repo.countUnread(MSG_ADA)).toBe(2);
      expect(await repo.countUnread(MSG_BOB)).toBe(0);

      const read = (await repo.findConversation(conversationId(1)))?.markRead(MSG_ADA, at(10));
      if (!read) throw new Error('falta la conversación');
      await repo.saveRead(read);
      expect(await repo.countUnread(MSG_ADA)).toBe(1);
      // Quien escribió el último mensaje no lo tiene sin leer; a quien se lo escribieron, sí.
      expect(await repo.countUnread(MSG_CAT)).toBe(1);
    });

    it('cuenta a cuántas personas distintas se envió el mismo texto desde una fecha', async () => {
      await open(1, MSG_ADA, MSG_BOB, 'oferta', 1);
      const second = await open(2, MSG_ADA, MSG_CAT, 'oferta', 2);
      await repo.saveWithMessage(
        second.withMessage(MSG_ADA, 'otra cosa', at(3)),
        aMessage(3, 2, MSG_ADA, 'otra cosa', 3),
      );
      expect(await repo.countRecipientsOfBody(MSG_ADA, 'oferta', at(0))).toBe(2);
      expect(await repo.countRecipientsOfBody(MSG_ADA, 'oferta', at(1))).toBe(1);
      expect(await repo.countRecipientsOfBody(MSG_BOB, 'oferta', at(0))).toBe(0);
    });
  });
}
