import type { WorkIdentifierScheme } from '../../type-system/index.js';
import { toIsbn13 } from './isbn.js';

/** Identificador de una obra que vale en cualquier proveedor (un ISBN). */
export interface WorkIdentifier {
  readonly scheme: WorkIdentifierScheme;
  readonly value: string;
}

const READERS: Readonly<Record<WorkIdentifierScheme, (text: string) => string | null>> = {
  isbn13: toIsbn13,
};

/** El identificador que se ha escrito o escaneado en el buscador, si es uno de los del tipo. */
export function readIdentifier(
  text: string,
  schemes: readonly WorkIdentifierScheme[],
): WorkIdentifier | null {
  for (const scheme of schemes) {
    const value = READERS[scheme](text);
    if (value !== null) return { scheme, value };
  }
  return null;
}
