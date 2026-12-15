import type { FeedFetcher } from '../application/ports/feed-fetcher.js';
import { FeedError } from '../domain/feed-errors.js';

/** Fake del puerto FeedFetcher: sirve el XML (o el fallo) que se le programe por URL. */
export class FakeFeedFetcher implements FeedFetcher {
  readonly requested: string[] = [];
  private readonly responses = new Map<string, string | FeedError>();

  serve(url: string, response: string | FeedError): void {
    this.responses.set(url, response);
  }

  fetch(url: string): Promise<string> {
    this.requested.push(url);
    const response = this.responses.get(url);
    if (response === undefined) return Promise.reject(new FeedError('feed_http_status'));
    return typeof response === 'string' ? Promise.resolve(response) : Promise.reject(response);
  }
}
