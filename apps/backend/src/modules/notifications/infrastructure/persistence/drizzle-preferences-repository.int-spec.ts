import { connectTestDatabase } from '../../../../../test/support/test-database.js';
import { NotificationPreferences } from '../../domain/notification-preferences.js';
import { DrizzlePreferencesRepository } from './drizzle-preferences-repository.js';

const ADA_ID = '00000000-0000-7000-8000-000000000001';
const NOW = new Date('2026-06-01T10:00:00.000Z');
const database = connectTestDatabase();

afterAll(() => database.close());

describe('DrizzlePreferencesRepository', () => {
  beforeEach(async () => {
    await database.truncate();
    await database.pool.query(
      `insert into users (id, email, password_hash, created_at, updated_at)
       values ($1, 'ada@example.com', 'hash', now(), now())`,
      [ADA_ID],
    );
  });

  it('no hay nada hasta guardar, y guardar de nuevo actualiza', async () => {
    const repo = new DrizzlePreferencesRepository(database.db);
    expect(await repo.find(ADA_ID)).toBeNull();
    const first = NotificationPreferences.defaults(ADA_ID, NOW).with(
      { emailNewFollower: true, emailNewComment: false },
      NOW,
    );
    await repo.save(first);
    expect((await repo.find(ADA_ID))?.toProps()).toEqual(first.toProps());
    await repo.save(first.with({ emailNewFollower: false, emailNewComment: true }, NOW));
    expect((await repo.find(ADA_ID))?.wantsEmailFor('new_comment')).toBe(true);
    expect((await repo.find(ADA_ID))?.wantsEmailFor('new_follower')).toBe(false);
  });
});
