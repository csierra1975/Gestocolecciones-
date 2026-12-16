import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryRateLimiter } from '../../../shared-kernel/testing/in-memory-rate-limiter.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import {
  InMemoryAuditLog,
  InMemoryBlockRepository,
  InMemoryReportRepository,
} from '../testing/in-memory-moderation.js';
import {
  AreBlocked,
  BlockUser,
  GetBlockStatus,
  ListAudit,
  ListBlocks,
  UnblockUser,
} from './block-use-cases.js';
import type {
  CommentRemover,
  Follows,
  People,
  PersonRef,
  ReportableTarget,
  ReportTargets,
} from './ports/moderation-sources.js';
import {
  CountConfirmedReports,
  CreateReport,
  GetReport,
  ListReports,
  REPORTS_PER_HOUR,
  ResolveReport,
} from './report-use-cases.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';
const CAT = '00000000-0000-7000-8000-000000000003';
const MOD = '00000000-0000-7000-8000-0000000000aa';
const COMMENT = '00000000-0000-7000-8000-0000000c0001';

class FakeWorld implements ReportTargets, CommentRemover {
  readonly targets = new Map<string, ReportableTarget>();
  readonly removed: string[] = [];
  readonly people = new Map<string, PersonRef>();

  find(kind: string, target: string) {
    return Promise.resolve(this.targets.get(`${kind}:${target}`) ?? null);
  }
  remove(commentId: string) {
    this.removed.push(commentId);
    return Promise.resolve();
  }
  findByHandle(handle: string) {
    return Promise.resolve([...this.people.values()].find((p) => p.handle === handle) ?? null);
  }
}

const codeOf = (result: {
  ok: boolean;
  error?: { code?: string; issues?: readonly { code: string }[] };
}) => (result.ok ? null : (result.error?.issues?.[0]?.code ?? result.error?.code));

function setup() {
  const clock = new FixedClock(new Date('2026-06-01T10:00:00.000Z'));
  const reports = new InMemoryReportRepository();
  const blocks = new InMemoryBlockRepository();
  const audit = new InMemoryAuditLog();
  const world = new FakeWorld();
  const people: People = {
    findByHandle: (handle) => world.findByHandle(handle),
    find: (ids) => Promise.resolve(ids.flatMap((id) => world.people.get(id) ?? [])),
  };
  const severed: [string, string][] = [];
  const follows: Follows = {
    sever: (first, second) => {
      severed.push([first, second]);
      return Promise.resolve();
    },
  };
  const limiter = new InMemoryRateLimiter(clock);
  const ids = new SequentialIdGenerator('00000000-0000-7000-8000-0000000000');
  for (const [id, handle] of [
    [ADA, 'ada'],
    [BOB, 'bob'],
    [CAT, 'cat'],
    [MOD, 'mod'],
  ] as const) {
    world.people.set(id, { userId: id, handle, displayName: null });
  }
  world.targets.set(`comment:${COMMENT}`, {
    ownerId: BOB,
    label: 'Un comentario ofensivo',
    context: { collectionId: null, itemId: null, handle: null },
  });
  world.targets.set('user:cat', {
    ownerId: CAT,
    label: '@cat',
    context: { collectionId: null, itemId: null, handle: 'cat' },
  });
  return {
    clock,
    world,
    audit,
    severed,
    reports,
    create: new CreateReport(reports, world, limiter, ids, clock),
    list: new ListReports(reports, people, audit, ids, clock),
    get: new GetReport(reports, people, audit, ids, clock),
    resolve: new ResolveReport(reports, world, people, audit, ids, clock),
    listAudit: new ListAudit(audit, people, ids, clock),
    block: new BlockUser(blocks, people, follows, clock),
    unblock: new UnblockUser(blocks, people),
    status: new GetBlockStatus(blocks, people),
    listBlocks: new ListBlocks(blocks, people),
    areBlocked: new AreBlocked(blocks),
    confirmed: new CountConfirmedReports(reports),
  };
}

describe('denunciar', () => {
  it('crea una denuncia con lo denunciado tal como estaba y no deja repetirla', async () => {
    const s = setup();
    const created = await s.create.execute({
      userId: ADA,
      kind: 'comment',
      target: COMMENT,
      reason: 'harassment',
      details: '  me insulta  ',
    });
    expect(created.ok).toBe(true);
    const page = await s.reports.page('open', 10);
    expect(page.items[0]?.toProps()).toMatchObject({
      label: 'Un comentario ofensivo',
      details: 'me insulta',
      ownerId: BOB,
    });
    expect(
      codeOf(
        await s.create.execute({ userId: ADA, kind: 'comment', target: COMMENT, reason: 'spam' }),
      ),
    ).toBe('already_reported');
    // Otra persona sí puede denunciar lo mismo.
    expect(
      (await s.create.execute({ userId: CAT, kind: 'comment', target: COMMENT, reason: 'spam' }))
        .ok,
    ).toBe(true);
  });

  it('no deja denunciar lo propio, lo inexistente ni textos demasiado largos', async () => {
    const s = setup();
    expect(
      codeOf(
        await s.create.execute({ userId: BOB, kind: 'comment', target: COMMENT, reason: 'spam' }),
      ),
    ).toBe('cannot_report_own');
    expect(
      codeOf(
        await s.create.execute({ userId: ADA, kind: 'user', target: 'nadie', reason: 'spam' }),
      ),
    ).toBe('target_not_found');
    expect(
      codeOf(
        await s.create.execute({
          userId: ADA,
          kind: 'user',
          target: 'cat',
          reason: 'other',
          details: 'x'.repeat(501),
        }),
      ),
    ).toBe('text_too_long');
  });

  it('limita las denuncias por hora', async () => {
    const s = setup();
    for (let i = 0; i < REPORTS_PER_HOUR; i += 1) {
      const target = `00000000-0000-7000-8000-0000000c01${String(i).padStart(2, '0')}`;
      s.world.targets.set(`comment:${target}`, {
        ownerId: BOB,
        label: 'x',
        context: { collectionId: null, itemId: null, handle: null },
      });
      expect(
        (await s.create.execute({ userId: ADA, kind: 'comment', target, reason: 'spam' })).ok,
      ).toBe(true);
    }
    const blocked = await s.create.execute({
      userId: ADA,
      kind: 'user',
      target: 'cat',
      reason: 'spam',
    });
    expect(!blocked.ok && blocked.error.constructor.name).toBe('TooManyRequestsError');
  });
});

describe('cola de moderación', () => {
  const open = async (s: ReturnType<typeof setup>) => {
    const created = await s.create.execute({
      userId: ADA,
      kind: 'comment',
      target: COMMENT,
      reason: 'harassment',
    });
    if (!created.ok) throw new Error('debería crearse');
    return created.value.id;
  };

  it('lista, abre y cierra denuncias y deja cada acceso en el diario', async () => {
    const s = setup();
    const id = await open(s);

    const listed = await s.list.execute({ moderatorId: MOD, status: 'open', limit: 10 });
    expect(listed.views[0]?.reporter?.handle).toBe('ada');
    expect(listed.views[0]?.owner?.handle).toBe('bob');
    const viewed = await s.get.execute({ moderatorId: MOD, reportId: id });
    expect(viewed.ok).toBe(true);

    const resolved = await s.resolve.execute({
      moderatorId: MOD,
      role: 'moderator',
      reportId: id,
      resolution: 'actioned',
      note: 'Incumple las normas',
    });
    expect(resolved.ok && resolved.value.report.toProps().status).toBe('actioned');
    expect(resolved.ok && resolved.value.resolver?.handle).toBe('mod');
    expect(s.world.removed).toEqual([COMMENT]);
    expect(s.audit.all().map((e) => e.action)).toEqual([
      'list_reports',
      'view_report',
      'resolve_report',
    ]);
    expect((await s.list.execute({ moderatorId: MOD, status: 'open', limit: 10 })).views).toEqual(
      [],
    );
  });

  it('cuenta las denuncias confirmadas contra el dueño de lo denunciado', async () => {
    const s = setup();
    const id = await open(s);
    expect(await s.confirmed.execute({ userId: BOB })).toBe(0);
    await s.resolve.execute({
      moderatorId: MOD,
      role: 'moderator',
      reportId: id,
      resolution: 'actioned',
    });
    expect(await s.confirmed.execute({ userId: BOB })).toBe(1);
    expect(await s.confirmed.execute({ userId: ADA })).toBe(0);
  });

  it('descartar no retira nada y una denuncia solo se cierra una vez', async () => {
    const s = setup();
    const id = await open(s);
    const dismissed = await s.resolve.execute({
      moderatorId: MOD,
      role: 'moderator',
      reportId: id,
      resolution: 'dismissed',
    });
    expect(dismissed.ok).toBe(true);
    expect(s.world.removed).toEqual([]);
    expect(
      codeOf(
        await s.resolve.execute({
          moderatorId: MOD,
          role: 'moderator',
          reportId: id,
          resolution: 'actioned',
        }),
      ),
    ).toBe('report_already_resolved');
    expect(
      codeOf(
        await s.resolve.execute({
          moderatorId: MOD,
          role: 'moderator',
          reportId: 'no',
          resolution: 'dismissed',
        }),
      ),
    ).toBe('report_not_found');
    expect(codeOf(await s.get.execute({ moderatorId: MOD, reportId: 'no' }))).toBe(
      'report_not_found',
    );
  });

  it('rechaza una nota demasiado larga sin cerrar la denuncia', async () => {
    const s = setup();
    const id = await open(s);
    expect(
      codeOf(
        await s.resolve.execute({
          moderatorId: MOD,
          role: 'moderator',
          reportId: id,
          resolution: 'dismissed',
          note: 'x'.repeat(501),
        }),
      ),
    ).toBe('text_too_long');
    expect((await s.reports.findById(id))?.isOpen).toBe(true);
  });

  it('el diario se lee del más reciente al más antiguo y leerlo también queda anotado', async () => {
    const s = setup();
    await open(s);
    await s.list.execute({ moderatorId: MOD, status: 'open', limit: 10 });
    s.clock.advance(1000);
    const page = await s.listAudit.execute({ adminId: ADA, limit: 10 });
    expect(page.entries.map((e) => e.entry.action)).toEqual(['view_audit', 'list_reports']);
    expect(page.entries.map((e) => e.actor?.handle)).toEqual(['ada', 'mod']);
    expect(s.audit.all().map((e) => e.action)).toEqual(['list_reports', 'view_audit']);
  });
});

describe('bloqueos', () => {
  it('bloquea por alias, es idempotente, se consulta, se lista y se deshace', async () => {
    const s = setup();
    expect((await s.block.execute({ userId: ADA, handle: 'bob' })).ok).toBe(true);
    expect((await s.block.execute({ userId: ADA, handle: 'bob' })).ok).toBe(true);
    s.clock.advance(1000);
    expect((await s.block.execute({ userId: ADA, handle: 'cat' })).ok).toBe(true);

    const status = await s.status.execute({ userId: ADA, handle: 'bob' });
    expect(status.ok && status.value.blocked).toBe(true);
    const reverse = await s.status.execute({ userId: BOB, handle: 'ada' });
    expect(reverse.ok && reverse.value.blocked).toBe(false);
    expect(await s.areBlocked.execute({ firstId: BOB, secondId: ADA })).toBe(true);

    const listed = await s.listBlocks.execute({ userId: ADA, limit: 10 });
    expect(listed.people.map((p) => p.handle).sort()).toEqual(['bob', 'cat']);

    expect((await s.unblock.execute({ userId: ADA, handle: 'bob' })).ok).toBe(true);
    expect(await s.areBlocked.execute({ firstId: BOB, secondId: ADA })).toBe(false);
  });

  it('al bloquear se cortan los seguimientos entre las dos personas', async () => {
    const s = setup();
    await s.block.execute({ userId: ADA, handle: 'bob' });
    expect(s.severed).toEqual([[ADA, BOB]]);
  });

  it('no deja bloquearse a uno mismo ni a quien no existe', async () => {
    const s = setup();
    expect(codeOf(await s.block.execute({ userId: ADA, handle: 'ada' }))).toBe('cannot_block_self');
    expect(codeOf(await s.block.execute({ userId: ADA, handle: 'nadie' }))).toBe(
      'profile_not_found',
    );
    expect(codeOf(await s.unblock.execute({ userId: ADA, handle: 'nadie' }))).toBe(
      'profile_not_found',
    );
    expect(codeOf(await s.status.execute({ userId: ADA, handle: 'nadie' }))).toBe(
      'profile_not_found',
    );
  });
});
