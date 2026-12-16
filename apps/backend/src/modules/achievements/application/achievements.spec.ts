import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { RecordingEventPublisher } from '../../../shared-kernel/testing/recording-event-publisher.js';
import { FakeAchievementFacts, FakeAchievementPeople } from '../testing/fakes.js';
import { InMemoryAchievementRepository } from '../testing/in-memory-achievement-repository.js';
import {
  EvaluateAchievements,
  ListMyAchievements,
  ListPublicAchievements,
  SetAchievementVisibility,
  subjectsOf,
} from './achievement-use-cases.js';

const ADA = 'user-ada';
const BOB = 'user-bob';
const NOBODY = 'user-sin-perfil';
const NOW = new Date('2026-06-01T10:00:00.000Z');

function fixture() {
  const achievements = new InMemoryAchievementRepository();
  const facts = new FakeAchievementFacts();
  const people = new FakeAchievementPeople([
    { userId: ADA, handle: 'ada', displayName: 'Ada' },
    { userId: BOB, handle: 'bob', displayName: null },
  ]);
  const clock = new FixedClock(NOW);
  const events = new RecordingEventPublisher();
  const evaluate = new EvaluateAchievements(achievements, facts, people, clock, events);
  return {
    achievements,
    facts,
    events,
    evaluate,
    mine: new ListMyAchievements(achievements, evaluate),
    visibility: new SetAchievementVisibility(achievements),
    publicList: new ListPublicAchievements(achievements, people),
  };
}

const itemAdded = (ownerId: string) => ({
  type: 'ItemAdded',
  occurredAt: NOW,
  itemId: 'i',
  collectionId: 'c',
  ownerId,
  kind: 'game',
  platformId: null,
  catalogEntryId: null,
  hidden: false,
});
const ratingGiven = (userId: string) => ({ type: 'RatingGiven', occurredAt: NOW, userId });
const tradeCompleted = {
  type: 'TradeCompleted',
  occurredAt: NOW,
  tradeId: 't',
  proposerId: ADA,
  receiverId: BOB,
};

describe('motor de logros', () => {
  it('sabe a quién afecta cada evento', () => {
    expect(subjectsOf(itemAdded(ADA))).toEqual([ADA]);
    expect(subjectsOf(tradeCompleted)).toEqual([ADA, BOB]);
    expect(subjectsOf(ratingGiven(BOB))).toEqual([BOB]);
    expect(
      subjectsOf({ type: 'ChallengeWon', occurredAt: NOW, winnerIds: [ADA, BOB] } as never),
    ).toEqual([ADA, BOB]);
    expect(subjectsOf({ type: 'FollowCreated', occurredAt: NOW })).toEqual([]);
  });

  it('concede el primer ítem al catalogar y avisa con el alias', async () => {
    const f = fixture();
    f.facts.set(ADA, 'cataloguedItems', 1);
    await f.evaluate.onEvent(itemAdded(ADA));
    expect((await f.achievements.listByUser(ADA)).map((a) => a.code)).toEqual(['first_item']);
    expect(f.events.published).toEqual([
      expect.objectContaining({ type: 'AchievementUnlocked', code: 'first_item', handle: 'ada' }),
    ]);
  });

  it('solo mira las reglas que despierta el evento y pide cada cifra una vez', async () => {
    const f = fixture();
    f.facts.set(ADA, 'cataloguedItems', 120);
    f.facts.set(ADA, 'completedTrades', 3);
    await f.evaluate.onEvent(itemAdded(ADA));
    expect((await f.achievements.listByUser(ADA)).map((a) => a.code).sort()).toEqual([
      'catalog_100',
      'first_item',
    ]);
    expect(f.facts.asked).toEqual([`${ADA}:cataloguedItems`, `${ADA}:completedSets`]);
  });

  it('un intercambio completado cuenta para las dos partes', async () => {
    const f = fixture();
    f.facts.set(ADA, 'completedTrades', 10);
    f.facts.set(BOB, 'completedTrades', 1);
    await f.evaluate.onEvent(tradeCompleted);
    expect((await f.achievements.listByUser(ADA)).map((a) => a.code)).toEqual([
      'first_trade',
      'trader_10',
    ]);
    expect((await f.achievements.listByUser(BOB)).map((a) => a.code)).toEqual(['first_trade']);
  });

  it('no concede dos veces ni vuelve a avisar', async () => {
    const f = fixture();
    f.facts.set(ADA, 'cataloguedItems', 1);
    await f.evaluate.onEvent(itemAdded(ADA));
    f.facts.asked.length = 0;
    f.events.published.length = 0;
    await f.evaluate.onEvent(itemAdded(ADA));
    expect(f.facts.asked).toEqual([`${ADA}:cataloguedItems`, `${ADA}:completedSets`]);
    expect(f.events.published).toEqual([]);
    expect(await f.achievements.listByUser(ADA)).toHaveLength(1);
  });

  it('sin perfil público concede el logro pero no avisa', async () => {
    const f = fixture();
    f.facts.set(NOBODY, 'ratedTargets', 50);
    await f.evaluate.onEvent(ratingGiven(NOBODY));
    expect((await f.achievements.listByUser(NOBODY)).map((a) => a.code)).toEqual(['critic_50']);
    expect(f.events.published).toEqual([]);
  });
});

describe('mis logros y los públicos', () => {
  it('lista todos los logros y recoge los que ya se cumplían', async () => {
    const f = fixture();
    f.facts.set(ADA, 'completedSets', 1);
    const list = await f.mine.execute({ userId: ADA });
    expect(list).toHaveLength(7);
    expect(list.find((a) => a.code === 'set_completed')).toEqual({
      code: 'set_completed',
      earnedAt: NOW,
      hidden: false,
    });
    expect(list.find((a) => a.code === 'first_item')?.earnedAt).toBeNull();
  });

  it('oculta un logro del perfil público; uno no conseguido es 404', async () => {
    const f = fixture();
    f.facts.set(ADA, 'cataloguedItems', 1);
    f.facts.set(ADA, 'completedTrades', 1);
    await f.mine.execute({ userId: ADA });
    const hidden = await f.visibility.execute({ userId: ADA, code: 'first_item', hidden: true });
    expect(hidden.ok && hidden.value.hidden).toBe(true);
    const shown = await f.publicList.execute({ handle: 'ada' });
    expect(shown.ok && shown.value.map((a) => a.code)).toEqual(['first_trade']);

    const missing = await f.visibility.execute({ userId: BOB, code: 'first_item', hidden: true });
    expect(!missing.ok && missing.error.code).toBe('achievement_not_found');
  });

  it('el perfil público de alguien que no existe es 404', async () => {
    const f = fixture();
    const result = await f.publicList.execute({ handle: 'nadie' });
    expect(!result.ok && result.error.code).toBe('profile_not_found');
  });
});
