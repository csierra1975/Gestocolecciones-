import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ApiError } from '../../core/http/api-error';
import { HealthApi } from './health.api';
import { HealthStore } from './health.store';

function setup(api: Partial<HealthApi>) {
  TestBed.configureTestingModule({ providers: [{ provide: HealthApi, useValue: api }] });
  return TestBed.inject(HealthStore);
}

describe('HealthStore', () => {
  it('pasa a "up" con la versión del backend', async () => {
    const store = setup({ liveness: () => of({ status: 'up' as const, version: '1.0.0' }) });
    expect(store.status()).toBe('idle');

    await store.check();

    expect(store.status()).toBe('up');
    expect(store.isUp()).toBe(true);
    expect(store.version()).toBe('1.0.0');
  });

  it('pasa a "down" y guarda el código de error', async () => {
    const store = setup({ liveness: () => throwError(() => new ApiError(0, 'network_error')) });

    await store.check();

    expect(store.status()).toBe('down');
    expect(store.errorCode()).toBe('network_error');
  });

  it('usa un código genérico ante errores desconocidos', async () => {
    const store = setup({ liveness: () => throwError(() => new Error('x')) });
    await store.check();
    expect(store.errorCode()).toBe('unexpected_error');
  });
});
