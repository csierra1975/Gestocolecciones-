import { DomainException } from './domain-exception.js';
import { expectedVersionFrom, versionEtag } from './etag.js';
import { UuidParamPipe } from './uuid-param.pipe.js';

describe('UuidParamPipe', () => {
  const pipe = new UuidParamPipe('collection_not_found');

  it('acepta un UUID y lo normaliza a minúsculas', () => {
    expect(pipe.transform('0193B6F0-0000-7000-8000-000000000001')).toBe(
      '0193b6f0-0000-7000-8000-000000000001',
    );
  });

  it('responde 404 con el código indicado ante un id mal formado', () => {
    expect(() => pipe.transform('1 or 1=1')).toThrow(DomainException);
    try {
      pipe.transform('abc');
    } catch (error) {
      expect((error as DomainException).domainError.code).toBe('collection_not_found');
    }
  });
});

describe('ETag de versión', () => {
  it('genera y lee la versión', () => {
    expect(versionEtag(3)).toBe('W/"3"');
    expect(expectedVersionFrom('W/"3"')).toBe(3);
    expect(expectedVersionFrom('"12"')).toBe(12);
  });

  it('sin cabecera o con * no exige versión', () => {
    expect(expectedVersionFrom(undefined)).toBeUndefined();
    expect(expectedVersionFrom('*')).toBeUndefined();
  });

  it('una cabecera que no es de versión nunca coincide', () => {
    expect(expectedVersionFrom('"abc"')).toBeNaN();
  });
});
