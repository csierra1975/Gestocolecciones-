/** La entrada la escribe un modelo: nada se da por bueno sin comprobarlo. */
export class InvalidInput extends Error {
  constructor(readonly field: string) {
    super(`invalid_${field}`);
  }
}

type Input = Readonly<Record<string, unknown>>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function optionalText(input: Input, field: string, max: number): string | undefined {
  const value = input[field];
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string' || value.length > max) throw new InvalidInput(field);
  return value.trim() || undefined;
}

export function text(input: Input, field: string, max: number): string {
  const value = optionalText(input, field, max);
  if (value === undefined) throw new InvalidInput(field);
  return value;
}

export function optionalId(input: Input, field: string): string | undefined {
  const value = optionalText(input, field, 36);
  if (value !== undefined && !UUID.test(value)) throw new InvalidInput(field);
  return value;
}

export function id(input: Input, field: string): string {
  const value = optionalId(input, field);
  if (value === undefined) throw new InvalidInput(field);
  return value;
}

/** Esquema de un objeto de entrada sin claves de más. */
export function objectSchema(
  properties: Readonly<Record<string, unknown>>,
  required: readonly string[] = [],
): Readonly<Record<string, unknown>> {
  return { type: 'object', properties, required, additionalProperties: false };
}

export const stringSchema = (description: string, maxLength = 100) => ({
  type: 'string',
  description,
  maxLength,
});
