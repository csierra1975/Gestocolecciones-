/** Firma mínima de `fetch` que usan los adaptadores HTTP (se sustituye en los tests). */
export type HttpFetch = (url: string, init: RequestInit) => Promise<Response>;

export class HostNotAllowedError extends Error {
  constructor(readonly host: string) {
    super(`Host no permitido: ${host}`);
    this.name = 'HostNotAllowedError';
  }
}

/**
 * Envuelve `fetch` para que solo llegue por HTTPS a los hosts de la lista blanca (defensa
 * contra SSRF si alguna URL llegara a construirse con datos externos). Sin redirecciones:
 * un 3xx hacia otro host no se sigue.
 */
export function allowlistedFetch(
  allowedHosts: readonly string[],
  inner: HttpFetch = fetch,
): HttpFetch {
  const allowed = new Set(allowedHosts.map((host) => host.toLowerCase()));
  return (url, init) => {
    const target = new URL(url);
    if (target.protocol !== 'https:' || !allowed.has(target.hostname.toLowerCase())) {
      return Promise.reject(new HostNotAllowedError(target.hostname));
    }
    return inner(target.toString(), { ...init, redirect: 'error' });
  };
}
