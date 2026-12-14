/** ETag débil a partir de la versión de un agregado (bloqueo optimista). */
export const versionEtag = (version: number): string => `W/"${String(version)}"`;

/**
 * Versión esperada a partir de la cabecera If-Match. Sin cabecera, undefined; con una que no
 * es un ETag de versión, NaN (no coincidirá con ninguna versión y dará conflicto).
 */
export function expectedVersionFrom(ifMatch: string | undefined): number | undefined {
  if (ifMatch === undefined || ifMatch.trim() === '*') return undefined;
  const match = /^(?:W\/)?"(\d{1,9})"$/.exec(ifMatch.trim());
  return match?.[1] ? Number(match[1]) : Number.NaN;
}
