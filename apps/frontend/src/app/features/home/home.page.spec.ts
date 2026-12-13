import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { HealthStore } from '../../data-access/health/health.store';
import { HomePage } from './home.page';

describe('HomePage', () => {
  it('comprueba el backend al entrar y muestra su estado', async () => {
    const check = vi.fn().mockResolvedValue(undefined);
    const fakeStore = { status: signal('up'), version: signal('1.2.3'), check };

    await TestBed.configureTestingModule({
      imports: [
        HomePage,
        TranslocoTestingModule.forRoot({
          langs: { es: { home: { title: 'Gestocolecciones' }, status: { up: 'Conectado' } } },
          translocoConfig: { availableLangs: ['es'], defaultLang: 'es' },
        }),
      ],
      providers: [{ provide: HealthStore, useValue: fakeStore }],
    }).compileComponents();

    const fixture = TestBed.createComponent(HomePage);
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent;

    expect(check).toHaveBeenCalledOnce();
    expect(text).toContain('Gestocolecciones');
    expect(text).toContain('Conectado');
    expect(text).toContain('v1.2.3');
  });
});
