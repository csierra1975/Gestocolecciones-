import type { Clock } from '../../../../shared-kernel/application/ports/clock.js';
import { z } from 'zod';
import type { HttpFetch } from '../http/allowlisted-fetch.js';

export const TWITCH_TOKEN_URL = 'https://id.twitch.tv/oauth2/token';
/** Margen para renovar el token antes de que caduque. */
const EXPIRY_MARGIN_MS = 60_000;

const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().int().positive(),
  token_type: z.string(),
});

/**
 * Token de aplicación de Twitch (flujo client credentials) para llamar a IGDB. Se guarda en
 * memoria hasta poco antes de caducar; peticiones simultáneas comparten la misma renovación.
 * Nunca se registra el token ni el secreto.
 */
export class TwitchAppToken {
  private token: { value: string; expiresAt: number } | null = null;
  private pending: Promise<string> | null = null;

  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly http: HttpFetch,
    private readonly clock: Clock,
    private readonly timeoutMs: number,
  ) {}

  async get(): Promise<string> {
    const now = this.clock.now().getTime();
    if (this.token && this.token.expiresAt - EXPIRY_MARGIN_MS > now) return this.token.value;
    this.pending ??= this.fetchToken().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  /** Descarta el token (por ejemplo, tras un 401) para pedir uno nuevo. */
  invalidate(): void {
    this.token = null;
  }

  private async fetchToken(): Promise<string> {
    const body = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      grant_type: 'client_credentials',
    });
    const response = await this.http(TWITCH_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) throw new Error(`Twitch respondió ${String(response.status)}`);
    const parsed = tokenResponseSchema.parse(await response.json());
    this.token = {
      value: parsed.access_token,
      expiresAt: this.clock.now().getTime() + parsed.expires_in * 1000,
    };
    return parsed.access_token;
  }
}
