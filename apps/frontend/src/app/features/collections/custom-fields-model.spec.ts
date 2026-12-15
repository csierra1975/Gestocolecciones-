import type { FieldDefinition } from '@gestocolecciones/contracts';
import { aCollection, CUSTOM_FIELDS } from './collections.testing';
import {
  customFieldGroup,
  customFieldsForm,
  customFieldsRequest,
  draftFromTemplate,
  optionGroup,
} from './custom-fields-model';

describe('custom-fields-model', () => {
  it('parte de los campos guardados y bloquea su tipo de dato', () => {
    const form = customFieldsForm(aCollection({ customFields: CUSTOM_FIELDS }));
    expect(form.length).toBe(2);
    expect(form.at(0).controls.dataType.disabled).toBe(true);
    expect(customFieldsRequest(form)).toEqual({
      fields: [
        {
          key: 'cf_hours001',
          label: 'Horas',
          dataType: 'number',
          required: false,
          public: true,
          constraints: { integer: true, min: 0 },
        },
        {
          key: 'cf_shelf001',
          label: 'Balda',
          dataType: 'select',
          required: false,
          public: true,
          options: [
            { value: 'o_top00001', label: 'Arriba' },
            { value: 'o_down0001', label: 'Abajo' },
          ],
        },
      ],
    });
  });

  it('un campo nuevo va sin clave y sus opciones nuevas sin valor; quita espacios', () => {
    const form = customFieldsForm(null);
    const group = customFieldGroup({ label: '  Caja  ', dataType: 'multiselect' });
    group.controls.options.push(optionGroup({ label: 'Grande ' }));
    form.push(group);
    expect(customFieldsRequest(form).fields).toEqual([
      {
        label: 'Caja',
        dataType: 'multiselect',
        required: false,
        public: true,
        options: [{ label: 'Grande' }],
      },
    ]);
  });

  it('si se cambia el tipo de un campo nuevo, deja de enviar sus opciones y límites', () => {
    const form = customFieldsForm(null);
    const group = customFieldGroup({
      label: 'Horas',
      dataType: 'number',
      constraints: { integer: true },
    });
    form.push(group);
    group.controls.dataType.setValue('text');
    expect(customFieldsRequest(form).fields).toEqual([
      { label: 'Horas', dataType: 'text', required: false, public: true },
    ]);
  });

  it('los importes nacen privados y, si la persona no lo toca, la visibilidad sigue al tipo', () => {
    const group = customFieldGroup({ label: 'Valor', dataType: 'money' });
    expect(group.controls.public.value).toBe(false);
    group.controls.dataType.setValue('text');
    expect(group.controls.public.value).toBe(true);
    group.controls.public.setValue(false);
    group.controls.public.markAsDirty();
    group.controls.dataType.setValue('number');
    expect(group.controls.public.value).toBe(false);
    expect(customFieldGroup({ label: 'Notas', dataType: 'text', public: false }).value.public).toBe(
      false,
    );
  });

  it('una plantilla se convierte en un campo nuevo con las etiquetas traducidas', () => {
    const template: FieldDefinition = {
      key: 'difficultyPlayed',
      labelKey: 'tpl.label',
      dataType: 'select',
      required: false,
      options: [{ value: 'easy', labelKey: 'tpl.easy' }],
    };
    const translate = (key: string) =>
      ({ 'tpl.label': 'Dificultad', 'tpl.easy': 'Fácil' })[key] ?? key;
    expect(draftFromTemplate(template, translate)).toEqual({
      label: 'Dificultad',
      dataType: 'select',
      required: false,
      options: [{ label: 'Fácil' }],
    });
    expect(
      draftFromTemplate({ ...template, dataType: 'platform', options: undefined }, translate),
    ).toBeNull();
  });
});
