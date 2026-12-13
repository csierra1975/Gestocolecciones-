import { createHash } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { BreachedPasswordChecker } from '../application/ports/breached-password-checker.js';

export const HIBP_RANGE_URL = 'https://api.pwnedpasswords.com/range/';

export interface HibpOptions {
  readonly timeoutMs: number;
  readonly fetch: typeof fetch;
}

/**
 * Consulta Have I Been Pwned por k-anonimato: solo sale de la aplicación el prefijo de
 * 5 caracteres del SHA-1, y se pide relleno (`Add-Padding`) para que el tamaño de la
 * respuesta no revele nada. Si el servicio no responde se deja pasar la contraseña
 * (fail-open) y se registra un aviso: la política local de longitud sigue aplicándose.
 */
export class HibpBreachedPasswordChecker implements BreachedPasswordChecker {
  private readonly logger = new Logger(HibpBreachedPasswordChecker.name);
  private readonly options: HibpOptions;

  constructor(options: Partial<HibpOptions> = {}) {
    this.options = { timeoutMs: 2_000, fetch: globalThis.fetch, ...options };
  }

  async isBreached(plain: string): Promise<boolean> {
    // SHA-1 lo impone el protocolo de HIBP y aquí no protege nada: solo sirve para buscar
    // el prefijo en el rango. El hash de la contraseña que se guarda es Argon2id.
    // nosemgrep: ajinabraham.njsscan.crypto.crypto_node.node_sha1
    const digest = createHash('sha1').update(plain, 'utf8').digest('hex').toUpperCase();
    const prefix = digest.slice(0, 5);
    const suffix = digest.slice(5);
    try {
      const response = await this.options.fetch(`${HIBP_RANGE_URL}${prefix}`, {
        headers: { 'Add-Padding': 'true', 'User-Agent': 'gestocolecciones' },
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
      if (!response.ok) {
        this.logger.warn(`HIBP respondió ${response.status}; se omite la comprobación`);
        return false;
      }
      return containsSuffix(await response.text(), suffix);
    } catch (error) {
      this.logger.warn(`HIBP no disponible (${describe(error)}); se omite la comprobación`);
      return false;
    }
  }
}

/** Cada línea es `SUFIJO:APARICIONES`; las de relleno llevan 0 apariciones. */
function containsSuffix(body: string, suffix: string): boolean {
  return body.split('\n').some((line) => {
    const [candidate = '', count = '0'] = line.trim().split(':');
    return candidate === suffix && Number(count) > 0;
  });
}

function describe(error: unknown): string {
  return error instanceof Error ? error.name : 'error desconocido';
}
