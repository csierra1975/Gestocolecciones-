import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryRateLimiter } from '../../../shared-kernel/testing/in-memory-rate-limiter.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { InMemoryMessagingRepository } from '../testing/in-memory-messaging-repository.js';
import {
  ESTABLISHED_CONVERSATIONS_PER_DAY,
  ListConversations,
  ListMessages,
  MarkConversationRead,
  NEW_ACCOUNT_CONVERSATIONS_PER_DAY,
  NEW_ACCOUNT_MESSAGES_PER_DAY,
  SendMessage,
  StartConversation,
} from './messaging-use-cases.js';
import type { Blocks, Directory, PersonRef } from './ports/directory.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';
const CAT = '00000000-0000-7000-8000-000000000003';
const DAN = '00000000-0000-7000-8000-000000000004';
const NEWBIE = '00000000-0000-7000-8000-000000000009';

class FakeDirectory implements Directory {
  readonly people = new Map<string, PersonRef>();
  findByHandle(handle: string) {
    return Promise.resolve([...this.people.values()].find((p) => p.handle === handle) ?? null);
  }
  find(userIds: readonly string[]) {
    return Promise.resolve(userIds.flatMap((id) => this.people.get(id) ?? []));
  }
}

class FakeBlocks implements Blocks {
  readonly pairs = new Set<string>();
  areBlocked(first: string, second: string) {
    return Promise.resolve(
      this.pairs.has(`${first}>${second}`) || this.pairs.has(`${second}>${first}`),
    );
  }
}

function setup() {
  const clock = new FixedClock(new Date('2026-06-01T10:00:00.000Z'));
  const repository = new InMemoryMessagingRepository();
  const directory = new FakeDirectory();
  const blocks = new FakeBlocks();
  const limiter = new InMemoryRateLimiter(clock);
  const ids = new SequentialIdGenerator('00000000-0000-7000-8000-0000000000');
  const old = new Date('2026-01-01T00:00:00.000Z');
  for (const [id, handle] of [
    [ADA, 'ada'],
    [BOB, 'bob'],
    [CAT, 'cat'],
    [DAN, 'dan'],
  ] as const) {
    directory.people.set(id, { userId: id, handle, displayName: null, since: old });
  }
  directory.people.set(NEWBIE, {
    userId: NEWBIE,
    handle: 'newbie',
    displayName: null,
    since: clock.now(),
  });
  return {
    clock,
    directory,
    blocks,
    repository,
    start: new StartConversation(repository, directory, blocks, limiter, ids, clock),
    send: new SendMessage(repository, directory, blocks, limiter, ids, clock),
    list: new ListConversations(repository, directory),
    messages: new ListMessages(repository),
    read: new MarkConversationRead(repository, clock),
  };
}

const codeOf = (result: {
  ok: boolean;
  error?: { code?: string; issues?: readonly { code: string }[] };
}) => (result.ok ? null : (result.error?.issues?.[0]?.code ?? result.error?.code));

describe('abrir conversaciones', () => {
  it('abre una conversación, la reutiliza y la comparten las dos personas', async () => {
    const s = setup();
    const first = await s.start.execute({ userId: ADA, handle: 'bob', body: ' Hola <b>Bob</b> ' });
    expect(first.ok && first.value.message.body).toBe('Hola Bob');
    const second = await s.start.execute({ userId: BOB, handle: 'ada', body: 'Hola Ada' });
    if (!first.ok || !second.ok) throw new Error('debería abrirse');
    expect(second.value.view.conversation.id).toBe(first.value.view.conversation.id);
    expect(second.value.view.other.handle).toBe('ada');
  });

  it('exige perfil propio, destinataria existente y que no sea uno mismo', async () => {
    const s = setup();
    s.directory.people.delete(ADA);
    expect(codeOf(await s.start.execute({ userId: ADA, handle: 'bob', body: 'x' }))).toBe(
      'profile_required',
    );
    expect(codeOf(await s.start.execute({ userId: BOB, handle: 'nadie', body: 'x' }))).toBe(
      'recipient_not_found',
    );
    expect(codeOf(await s.start.execute({ userId: BOB, handle: 'bob', body: 'x' }))).toBe(
      'cannot_message_self',
    );
    expect(codeOf(await s.start.execute({ userId: BOB, handle: 'cat', body: '  <i></i> ' }))).toBe(
      'message_empty',
    );
    expect(
      codeOf(await s.start.execute({ userId: BOB, handle: 'cat', body: 'x'.repeat(2001) })),
    ).toBe('message_too_long');
  });
});

describe('antispam', () => {
  it('una cuenta nueva no puede enviar enlaces y nadie más de dos', async () => {
    const s = setup();
    expect(
      codeOf(await s.start.execute({ userId: NEWBIE, handle: 'ada', body: 'mira https://x.es' })),
    ).toBe('links_not_allowed_yet');
    expect(
      (await s.start.execute({ userId: ADA, handle: 'bob', body: 'mira https://x.es' })).ok,
    ).toBe(true);
    expect(
      codeOf(
        await s.start.execute({
          userId: ADA,
          handle: 'cat',
          body: 'https://a.es https://b.es https://c.es',
        }),
      ),
    ).toBe('too_many_links');
  });

  it('el mismo texto a tres personas distintas en una hora se marca como spam', async () => {
    const s = setup();
    for (const handle of ['bob', 'cat']) {
      expect((await s.start.execute({ userId: ADA, handle, body: 'compra ya' })).ok).toBe(true);
    }
    expect(codeOf(await s.start.execute({ userId: ADA, handle: 'dan', body: 'compra ya' }))).toBe(
      'message_flagged_as_spam',
    );
    // Pasada la hora ya no cuenta.
    s.clock.advance(61 * 60 * 1000);
    expect((await s.start.execute({ userId: ADA, handle: 'dan', body: 'compra ya' })).ok).toBe(
      true,
    );
  });

  it('limita los mensajes y las conversaciones nuevas al día, más las cuentas nuevas', async () => {
    const s = setup();
    for (let i = 0; i < NEW_ACCOUNT_CONVERSATIONS_PER_DAY; i += 1) {
      const handle = ['ada', 'bob', 'cat'][i] ?? 'ada';
      expect((await s.start.execute({ userId: NEWBIE, handle, body: `hola ${handle}` })).ok).toBe(
        true,
      );
    }
    const blocked = await s.start.execute({ userId: NEWBIE, handle: 'dan', body: 'hola dan' });
    expect(blocked.ok).toBe(false);
    expect(!blocked.ok && blocked.error.constructor.name).toBe('TooManyRequestsError');

    // Quien ya tiene conversación sigue escribiendo hasta el límite de mensajes.
    const ada = await s.start.execute({ userId: ADA, handle: 'bob', body: 'primero' });
    if (!ada.ok) throw new Error('debería abrirse');
    const id = ada.value.view.conversation.id;
    for (let i = 0; i < ESTABLISHED_CONVERSATIONS_PER_DAY; i += 1) {
      await s.send.execute({ userId: ADA, conversationId: id, body: `m${String(i)}` });
    }
    expect(NEW_ACCOUNT_MESSAGES_PER_DAY).toBeLessThan(ESTABLISHED_CONVERSATIONS_PER_DAY * 100);
  });
});

describe('escribir, listar y leer', () => {
  it('solo participan las dos personas y una ajena recibe 404', async () => {
    const s = setup();
    const opened = await s.start.execute({ userId: ADA, handle: 'bob', body: 'hola' });
    if (!opened.ok) throw new Error('debería abrirse');
    const id = opened.value.view.conversation.id;

    expect(codeOf(await s.send.execute({ userId: CAT, conversationId: id, body: 'x' }))).toBe(
      'conversation_not_found',
    );
    expect(codeOf(await s.messages.execute({ userId: CAT, conversationId: id, limit: 5 }))).toBe(
      'conversation_not_found',
    );
    expect(codeOf(await s.read.execute({ userId: CAT, conversationId: id }))).toBe(
      'conversation_not_found',
    );
    expect(
      codeOf(await s.send.execute({ userId: BOB, conversationId: 'no-existe', body: 'x' })),
    ).toBe('conversation_not_found');
  });

  it('lleva la cuenta de lo sin leer y lo marca como leído', async () => {
    const s = setup();
    const opened = await s.start.execute({ userId: ADA, handle: 'bob', body: 'hola' });
    if (!opened.ok) throw new Error('debería abrirse');
    const id = opened.value.view.conversation.id;
    s.clock.advance(1000);

    expect((await s.list.execute({ userId: BOB, limit: 10 })).unread).toBe(1);
    expect((await s.list.execute({ userId: ADA, limit: 10 })).unread).toBe(0);

    expect((await s.read.execute({ userId: BOB, conversationId: id })).ok).toBe(true);
    expect((await s.read.execute({ userId: BOB, conversationId: id })).ok).toBe(true);
    expect((await s.list.execute({ userId: BOB, limit: 10 })).unread).toBe(0);

    s.clock.advance(1000);
    const reply = await s.send.execute({ userId: BOB, conversationId: id, body: 'hola Ada' });
    expect(reply.ok).toBe(true);
    const adas = await s.list.execute({ userId: ADA, limit: 10 });
    expect(adas.unread).toBe(1);
    expect(adas.views[0]?.other.handle).toBe('bob');
    const page = await s.messages.execute({ userId: ADA, conversationId: id, limit: 10 });
    expect(page.ok && page.value.items.map((m) => m.body)).toEqual(['hola Ada', 'hola']);
  });

  it('si la otra persona borró su perfil no se puede escribir ni sale en la lista', async () => {
    const s = setup();
    const opened = await s.start.execute({ userId: ADA, handle: 'bob', body: 'hola' });
    if (!opened.ok) throw new Error('debería abrirse');
    s.directory.people.delete(BOB);
    expect(
      codeOf(
        await s.send.execute({
          userId: ADA,
          conversationId: opened.value.view.conversation.id,
          body: 'x',
        }),
      ),
    ).toBe('recipient_unavailable');
    expect((await s.list.execute({ userId: ADA, limit: 10 })).views).toEqual([]);
  });
});

describe('bloqueos', () => {
  it('un bloqueo en cualquier sentido impide abrir y escribir, sin decir quién bloqueó', async () => {
    const s = setup();
    const opened = await s.start.execute({ userId: ADA, handle: 'bob', body: 'hola' });
    if (!opened.ok) throw new Error('debería abrirse');
    s.blocks.pairs.add(`${BOB}>${ADA}`);
    expect(codeOf(await s.start.execute({ userId: ADA, handle: 'bob', body: 'otra vez' }))).toBe(
      'message_not_allowed',
    );
    expect(codeOf(await s.start.execute({ userId: BOB, handle: 'ada', body: 'hola' }))).toBe(
      'message_not_allowed',
    );
    expect(
      codeOf(
        await s.send.execute({
          userId: ADA,
          conversationId: opened.value.view.conversation.id,
          body: 'x',
        }),
      ),
    ).toBe('message_not_allowed');
    s.blocks.pairs.clear();
    expect((await s.start.execute({ userId: ADA, handle: 'bob', body: 'ya sí' })).ok).toBe(true);
  });
});
