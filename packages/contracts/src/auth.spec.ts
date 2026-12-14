import { describe, expect, it } from 'vitest';
import { registerRequestSchema, verifyEmailRequestSchema } from './auth.js';

describe('contratos de auth', () => {
  it('el registro usa español por defecto y rechaza propiedades desconocidas', () => {
    expect(registerRequestSchema.parse({ email: 'a@b.co', password: 'x' }).locale).toBe('es');
    expect(
      registerRequestSchema.safeParse({ email: 'a@b.co', password: 'x', role: 'admin' }).success,
    ).toBe(false);
  });

  it('limita la longitud del token', () => {
    expect(verifyEmailRequestSchema.safeParse({ token: 'corto' }).success).toBe(false);
    expect(verifyEmailRequestSchema.safeParse({ token: 'x'.repeat(43) }).success).toBe(true);
  });
});
