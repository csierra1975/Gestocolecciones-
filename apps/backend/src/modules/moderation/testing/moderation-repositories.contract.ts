import type { AuditLog } from '../application/ports/audit-log.js';
import type { BlockRepository } from '../application/ports/block-repository.js';
import type { ReportRepository } from '../application/ports/report-repository.js';
import { Report } from '../domain/report.js';

export const MOD_ADA = '00000000-0000-7000-8000-000000000001';
export const MOD_BOB = '00000000-0000-7000-8000-000000000002';
export const MOD_CAT = '00000000-0000-7000-8000-000000000003';
const reportId = (n: number) => `00000000-0000-7000-8000-0000000a000${String(n)}`;
const auditId = (n: number) => `00000000-0000-7000-8000-0000000b000${String(n)}`;
const at = (minutes: number) => new Date(Date.UTC(2026, 5, 1, 10, minutes));

const aReport = (n: number, reporterId = MOD_ADA, target = `target-${String(n)}`) => {
  const created = Report.create({
    id: reportId(n),
    reporterId,
    kind: 'user',
    target,
    ownerId: MOD_CAT,
    reason: 'spam',
    details: 'detalle',
    label: '@cat',
    context: { collectionId: null, itemId: null, handle: 'cat' },
    now: at(n),
  });
  if (!created.ok) throw new Error('denuncia de prueba inválida');
  return created.value;
};

/** Contrato de las denuncias, los bloqueos y la auditoría, para el fake y PostgreSQL. */
export function moderationRepositoriesContract(
  name: string,
  setup: () => Promise<{ reports: ReportRepository; blocks: BlockRepository; audit: AuditLog }>,
) {
  describe(`ReportRepository (${name})`, () => {
    let reports: ReportRepository;
    beforeEach(async () => {
      ({ reports } = await setup());
    });

    it('guarda, encuentra y resuelve una denuncia', async () => {
      await reports.save(aReport(1));
      expect(await reports.findById(reportId(9))).toBeNull();
      const stored = await reports.findById(reportId(1));
      expect(stored?.toProps()).toMatchObject({
        status: 'open',
        label: '@cat',
        details: 'detalle',
      });

      const resolved = stored?.resolve({
        resolution: 'actioned',
        moderatorId: MOD_BOB,
        note: 'hecho',
        now: at(5),
      });
      if (!resolved?.ok) throw new Error('debería resolverse');
      await reports.save(resolved.value);
      expect((await reports.findById(reportId(1)))?.toProps()).toMatchObject({
        status: 'actioned',
        resolvedBy: MOD_BOB,
        resolutionNote: 'hecho',
      });
    });

    it('sabe si hay una denuncia abierta de la misma persona sobre lo mismo', async () => {
      await reports.save(aReport(1, MOD_ADA, 'cat'));
      expect(await reports.hasOpen(MOD_ADA, 'user', 'cat')).toBe(true);
      expect(await reports.hasOpen(MOD_BOB, 'user', 'cat')).toBe(false);
      expect(await reports.hasOpen(MOD_ADA, 'comment', 'cat')).toBe(false);
      const stored = await reports.findById(reportId(1));
      const resolved = stored?.resolve({
        resolution: 'dismissed',
        moderatorId: MOD_BOB,
        note: null,
        now: at(2),
      });
      if (!resolved?.ok) throw new Error('debería resolverse');
      await reports.save(resolved.value);
      expect(await reports.hasOpen(MOD_ADA, 'user', 'cat')).toBe(false);
    });

    it('pagina por estado, la más antigua primero', async () => {
      for (const n of [1, 2, 3]) await reports.save(aReport(n));
      const one = await reports.page('open', 2);
      expect(one.items.map((r) => r.id)).toEqual([reportId(1), reportId(2)]);
      const two = await reports.page('open', 2, one.next ?? undefined);
      expect(two.items.map((r) => r.id)).toEqual([reportId(3)]);
      expect(two.next).toBeNull();
      expect((await reports.page('dismissed', 10)).items).toEqual([]);
    });

    it('cuenta lo confirmado contra una persona, una vez por cosa denunciada', async () => {
      const resolve = async (n: number, resolution: 'actioned' | 'dismissed') => {
        const stored = await reports.findById(reportId(n));
        const resolved = stored?.resolve({
          resolution,
          moderatorId: MOD_BOB,
          note: null,
          now: at(9),
        });
        if (!resolved?.ok) throw new Error('debería resolverse');
        await reports.save(resolved.value);
      };
      await reports.save(aReport(1, MOD_ADA, 'mismo'));
      await reports.save(aReport(2, MOD_BOB, 'mismo'));
      await reports.save(aReport(3, MOD_ADA, 'otro'));
      await reports.save(aReport(4, MOD_ADA, 'descartado'));
      await reports.save(aReport(5, MOD_ADA, 'abierto'));
      expect(await reports.countActionedAgainst(MOD_CAT)).toBe(0);
      await resolve(1, 'actioned');
      await resolve(2, 'actioned');
      await resolve(3, 'actioned');
      await resolve(4, 'dismissed');
      expect(await reports.countActionedAgainst(MOD_CAT)).toBe(2);
      expect(await reports.countActionedAgainst(MOD_ADA)).toBe(0);
    });
  });

  describe(`BlockRepository (${name})`, () => {
    let blocks: BlockRepository;
    beforeEach(async () => {
      ({ blocks } = await setup());
    });

    it('bloquea una vez, consulta en un sentido o en los dos y desbloquea', async () => {
      expect(await blocks.add(MOD_ADA, MOD_BOB, at(1))).toBe(true);
      expect(await blocks.add(MOD_ADA, MOD_BOB, at(2))).toBe(false);
      expect(await blocks.exists(MOD_ADA, MOD_BOB)).toBe(true);
      expect(await blocks.exists(MOD_BOB, MOD_ADA)).toBe(false);
      expect(await blocks.existsEitherWay(MOD_BOB, MOD_ADA)).toBe(true);
      expect(await blocks.existsEitherWay(MOD_ADA, MOD_CAT)).toBe(false);
      await blocks.remove(MOD_ADA, MOD_BOB);
      await blocks.remove(MOD_ADA, MOD_BOB);
      expect(await blocks.existsEitherWay(MOD_ADA, MOD_BOB)).toBe(false);
    });

    it('lista los bloqueos de una persona, el más reciente primero', async () => {
      await blocks.add(MOD_ADA, MOD_BOB, at(1));
      await blocks.add(MOD_ADA, MOD_CAT, at(2));
      await blocks.add(MOD_BOB, MOD_ADA, at(3));
      const one = await blocks.page(MOD_ADA, 1);
      expect(one.items.map((b) => b.blockedId)).toEqual([MOD_CAT]);
      const two = await blocks.page(MOD_ADA, 1, one.next ?? undefined);
      expect(two.items.map((b) => b.blockedId)).toEqual([MOD_BOB]);
      expect(two.next).toBeNull();
    });
  });

  describe(`AuditLog (${name})`, () => {
    let audit: AuditLog;
    beforeEach(async () => {
      ({ audit } = await setup());
    });

    it('guarda los accesos y los pagina del más reciente al más antiguo', async () => {
      for (const n of [1, 2, 3]) {
        await audit.record({
          id: auditId(n),
          actorId: MOD_BOB,
          action: n === 2 ? 'view_report' : 'list_reports',
          reportId: null,
          createdAt: at(n),
        });
      }
      const one = await audit.page(2);
      expect(one.items.map((e) => e.id)).toEqual([auditId(3), auditId(2)]);
      expect(one.items[1]?.action).toBe('view_report');
      const two = await audit.page(2, one.next ?? undefined);
      expect(two.items.map((e) => e.id)).toEqual([auditId(1)]);
    });
  });
}
