/** Qué dibujo explica cada pantalla; la primera regla que encaja gana. */
const RULES: readonly (readonly [RegExp, string])[] = [
  [/^\/collections(\/new)?$/, 'create-collection'],
  [/^\/collections\/[^/]+(\/items\/new)?$/, 'add-item'],
  [/^\/collections\/[^/]+\/items\/[^/]+/, 'item-actions'],
  [/^\/collections\/[^/]+\/import$/, 'import-csv'],
  [/^\/collections\/[^/]+\/export$/, 'export'],
  [/^\/collections\/[^/]+\/fields$/, 'custom-fields'],
  [/^\/collections\/[^/]+\/stats$/, 'stats'],
  [/^\/collections\/[^/]+\/edit$/, 'share'],
  [/^\/sets$/, 'sets'],
  [/^\/board(\/|$)/, 'board-ad'],
  [/^\/trades(\/|$)/, 'trade'],
  [/^\/c\/[^/]+\/items\//, 'trade'],
  [/^\/agreements(\/|$)/, 'agreement'],
  [/^\/wishlist$/, 'wishlist'],
  [/^\/loans$/, 'loan'],
  [/^\/account(\/profile)?$/, 'profile'],
  [/^\/(portal|feed)$|^\/(u|c)\//, 'follow'],
  [/^\/(challenges|achievements)(\/|$)/, 'challenges'],
  [/^\/messages(\/|$)/, 'messages'],
  [/^\/account\/security$/, 'security'],
  [/^\/notifications(\/|$)/, 'notifications'],
  [/^\/account\/blocks$/, 'report'],
];

export function guideForUrl(url: string): string | null {
  const path = url.split(/[?#]/)[0] ?? '';
  return RULES.find(([pattern]) => pattern.test(path))?.[1] ?? null;
}
