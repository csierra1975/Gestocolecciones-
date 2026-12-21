/**
 * Parámetros de la consulta que no deben guardarse en trazas ni en logs: la firma de las URLs
 * de fotos y el código y el estado de la vuelta del login social.
 */
export const SENSITIVE_QUERY_PARAMS = [
  'signature',
  'X-Amz-Signature',
  'X-Amz-Credential',
  'code',
  'state',
] as const;

export const REDACTED = '[REDACTED]';

const SENSITIVE_PARAM = new RegExp(`([?&](?:${SENSITIVE_QUERY_PARAMS.join('|')})=)[^&#]*`, 'gi');

/**
 * Censura los parámetros sensibles de una URL y todo su fragmento, donde viaja el ticket del
 * login social.
 */
export function redactSensitiveUrl(url: string): string {
  return url.replace(SENSITIVE_PARAM, `$1${REDACTED}`).replace(/#.*$/, `#${REDACTED}`);
}
