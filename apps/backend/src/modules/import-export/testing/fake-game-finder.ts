import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { FoundGame, GameFinder } from '../application/ports/game-finder.js';

/** Buscador de juegos en memoria: por subcadena del título y, si se da, por plataforma. */
export class FakeGameFinder implements GameFinder {
  failing = false;
  readonly calls: string[] = [];

  constructor(private readonly games: readonly FoundGame[]) {}

  search(
    title: string,
    platformId: string | null,
  ): Promise<Result<readonly FoundGame[], 'unavailable'>> {
    this.calls.push(`${title}|${platformId ?? '*'}`);
    if (this.failing) return Promise.resolve(err('unavailable'));
    const text = title.toLowerCase();
    return Promise.resolve(
      ok(
        this.games.filter(
          (game) =>
            game.title.toLowerCase().includes(text) &&
            (platformId === null || game.platformIds.includes(platformId)),
        ),
      ),
    );
  }
}
