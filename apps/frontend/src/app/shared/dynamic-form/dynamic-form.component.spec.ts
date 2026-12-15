import { Component, inject, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import type { CollectionType, FieldDefinition } from '@gestocolecciones/contracts';
import en from '../../../../public/i18n/en.json';
import es from '../../../../public/i18n/es.json';
import { provideTestingI18n } from '../testing/i18n.testing';
import videogames from '../testing/videogames-type.json';
import { DynamicFormBuilder } from './dynamic-form-builder';
import { DynamicFormComponent } from './dynamic-form.component';

const type = videogames as CollectionType;
const gameFields = type.kinds.find((k) => k.kind === 'game')?.fields ?? [];
const PS2 = '01940000-0000-7000-8000-000000000202';

@Component({
  selector: 'app-host',
  imports: [ReactiveFormsModule, DynamicFormComponent],
  template: `<form [formGroup]="form">
    <app-dynamic-form
      [fields]="fields"
      [form]="form"
      [submitted]="submitted()"
      [serverErrors]="serverErrors()"
      [lookups]="{
        platforms: [{ id: ps2, name: 'PlayStation 2' }],
        currency: 'EUR',
        literalLabels: false,
      }"
    />
  </form>`,
})
class HostComponent {
  readonly fields: FieldDefinition[] = gameFields;
  readonly form = inject(DynamicFormBuilder).build(gameFields);
  readonly submitted = signal(false);
  readonly serverErrors = signal<Record<string, string>>({});
  readonly ps2 = PS2;
}

async function setup() {
  const view = await render(HostComponent, { imports: [provideTestingI18n()] });
  return { ...view, host: view.fixture.componentInstance };
}

describe('DynamicFormComponent', () => {
  it('pinta cada campo con su etiqueta traducida y su control accesible', async () => {
    await setup();
    expect(screen.getByRole('textbox', { name: 'Edición' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Con manual' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: /Plataforma/ })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: /Formato/ })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'Código de barras' })).toBeTruthy();
  });

  it('muestra los errores locales al enviar y los enlaza al campo', async () => {
    const { host, fixture } = await setup();
    host.submitted.set(true);
    fixture.detectChanges();
    const errors = await screen.findAllByText('Este campo es obligatorio.');
    expect(errors).toHaveLength(2);
    expect(errors[0]?.id).toBe('field-platform-error');
  });

  it('muestra el error que devuelve el backend para un campo', async () => {
    const { host, fixture } = await setup();
    host.serverErrors.set({ edition: 'too_big' });
    fixture.detectChanges();
    const input = screen.getByRole('textbox', { name: 'Edición' });
    expect(await screen.findByText('El valor está fuera del rango permitido.')).toBeTruthy();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('field-edition-error');
  });

  it('el usuario escribe y el formulario recoge el valor', async () => {
    const { host } = await setup();
    await userEvent.type(screen.getByRole('textbox', { name: 'Edición' }), 'Platinum');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Con manual' }));
    expect(host.form.value).toMatchObject({ edition: 'Platinum', hasManual: true });
  });
});

describe('traducciones del tipo Videojuegos', () => {
  const lookup = (dict: object, key: string): unknown =>
    key
      .split('.')
      .reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], dict);

  it('todas las claves del esquema existen en español e inglés', () => {
    const keys = [
      type.labelKey,
      ...type.kinds.flatMap((kind) => [
        kind.labelKey,
        ...kind.fields.flatMap((f) => [f.labelKey, ...(f.options ?? []).map((o) => o.labelKey)]),
        ...kind.condition.components.map((c) => c.labelKey),
        ...kind.condition.defects.map((d) => d.labelKey),
      ]),
    ];
    const missing = keys.filter(
      (key) => typeof lookup(es, key) !== 'string' || typeof lookup(en, key) !== 'string',
    );
    expect(missing).toEqual([]);
  });
});
