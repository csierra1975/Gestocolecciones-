/** Puerto de descarga de feeds. Lanza `FeedError` con un código estable si algo falla. */
export interface FeedFetcher {
  /** Devuelve el cuerpo del feed (texto XML) tras aplicar tiempo, tamaño y red permitidos. */
  fetch(url: string): Promise<string>;
}

export const FEED_FETCHER = Symbol('FeedFetcher');
