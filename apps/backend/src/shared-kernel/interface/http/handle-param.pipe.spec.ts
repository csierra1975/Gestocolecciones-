import type { DomainException } from './domain-exception.js';
import { HANDLE_PARAM_MAX, HandleParamPipe } from './handle-param.pipe.js';

describe('HandleParamPipe', () => {
  const pipe = new HandleParamPipe();

  it('deja pasar un alias de longitud posible', () => {
    expect(pipe.transform('ada_retro')).toBe('ada_retro');
    expect(pipe.transform('a'.repeat(HANDLE_PARAM_MAX))).toHaveLength(HANDLE_PARAM_MAX);
  });

  it('un alias demasiado largo no existe', () => {
    try {
      pipe.transform('a'.repeat(HANDLE_PARAM_MAX + 1));
      expect.unreachable();
    } catch (error) {
      expect((error as DomainException).domainError.code).toBe('profile_not_found');
    }
  });
});
