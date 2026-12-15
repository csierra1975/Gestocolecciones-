import { defineCustomFields, MAX_CUSTOM_FIELDS, type KeyGenerator } from './custom-field.js';

/** Claves predecibles: cf_00000001, o_00000002... */
function keys(): KeyGenerator {
  let n = 0;
  return (prefix) => `${prefix}_${String(++n).padStart(8, '0')}`;
}

const issuesOf = (result: ReturnType<typeof defineCustomFields>) =>
  result.ok ? [] : result.error.issues;

describe('defineCustomFields', () => {
  it('da clave a los campos nuevos y a sus opciones, y recorta las etiquetas', () => {
    const result = defineCustomFields(
      [
        { label: '  Horas jugadas ', dataType: 'number', constraints: { min: 0, integer: true } },
        {
          label: 'Estado',
          dataType: 'select',
          required: true,
          options: [{ label: 'Pendiente' }, { label: 'Terminado' }],
        },
      ],
      [],
      keys(),
    );

    expect(result.ok && result.value).toEqual([
      {
        key: 'cf_00000001',
        label: 'Horas jugadas',
        dataType: 'number',
        required: false,
        public: true,
        constraints: { min: 0, integer: true },
      },
      {
        key: 'cf_00000002',
        label: 'Estado',
        dataType: 'select',
        required: true,
        public: true,
        options: [
          { value: 'o_00000003', label: 'Pendiente' },
          { value: 'o_00000004', label: 'Terminado' },
        ],
      },
    ]);
  });

  it('conserva claves y valores existentes al renombrar y deja quitar campos', () => {
    const current = defineCustomFields(
      [
        { label: 'Estado', dataType: 'select', options: [{ label: 'Pendiente' }] },
        { label: 'Notas', dataType: 'longText' },
      ],
      [],
      keys(),
    );
    if (!current.ok) throw new Error('fixture');
    const [state] = current.value;

    const next = defineCustomFields(
      [
        {
          key: state?.key,
          label: 'Progreso',
          dataType: 'select',
          options: [
            { value: state?.options?.[0]?.value, label: 'Sin empezar' },
            { label: 'Hecho' },
          ],
        },
      ],
      current.value,
      () => 'o_zzzzzzzz',
    );

    expect(next.ok && next.value).toEqual([
      {
        key: state?.key,
        label: 'Progreso',
        dataType: 'select',
        required: false,
        public: true,
        options: [
          { value: state?.options?.[0]?.value, label: 'Sin empezar' },
          { value: 'o_zzzzzzzz', label: 'Hecho' },
        ],
      },
    ]);
  });

  it('los importes son privados por defecto y la visibilidad se conserva al editar', () => {
    const first = defineCustomFields(
      [
        { label: 'Valor', dataType: 'money' },
        { label: 'Notas', dataType: 'text', public: false },
      ],
      [],
      keys(),
    );
    if (!first.ok) throw new Error('fixture');
    expect(first.value.map((f) => f.public)).toEqual([false, false]);

    const [value, notes] = first.value;
    const next = defineCustomFields(
      [
        { key: value?.key, label: 'Valor', dataType: 'money', public: true },
        { key: notes?.key, label: 'Notas', dataType: 'text' },
      ],
      first.value,
      keys(),
    );
    expect(next.ok && next.value.map((f) => f.public)).toEqual([true, false]);
  });

  it('no deja cambiar el tipo de un campo existente ni inventar claves', () => {
    const current = defineCustomFields([{ label: 'Horas', dataType: 'number' }], [], keys());
    if (!current.ok) throw new Error('fixture');
    const key = current.value[0]?.key;

    expect(
      issuesOf(
        defineCustomFields([{ key, label: 'Horas', dataType: 'text' }], current.value, keys()),
      ),
    ).toEqual([{ path: 'customFields.0.dataType', code: 'data_type_change' }]);
    expect(
      issuesOf(
        defineCustomFields(
          [{ key: 'cf_inventada', label: 'X', dataType: 'text' }],
          current.value,
          keys(),
        ),
      ),
    ).toEqual([{ path: 'customFields.0.key', code: 'unknown_field' }]);
  });

  it('valida etiquetas, tipos, opciones y restricciones', () => {
    const result = defineCustomFields(
      [
        { label: ' ', dataType: 'text' },
        { label: 'Repetido', dataType: 'text' },
        { label: 'repetido', dataType: 'boolean' },
        { label: 'Plataforma', dataType: 'platform' },
        { label: 'Sin opciones', dataType: 'multiselect' },
        { label: 'Con opciones', dataType: 'text', options: [{ label: 'a' }] },
        { label: 'Rango', dataType: 'number', constraints: { min: 10, max: 1 } },
        { label: 'Largo', dataType: 'text', constraints: { maxLength: 5000 } },
      ],
      [],
      keys(),
    );

    expect(issuesOf(result)).toEqual([
      { path: 'customFields.0.label', code: 'required' },
      { path: 'customFields.2.label', code: 'duplicate_label' },
      { path: 'customFields.3.dataType', code: 'invalid_data_type' },
      { path: 'customFields.4.options', code: 'required' },
      { path: 'customFields.5.options', code: 'unexpected_options' },
      { path: 'customFields.6.constraints', code: 'invalid_constraints' },
      { path: 'customFields.7.constraints', code: 'invalid_constraints' },
    ]);
  });

  it(`admite como mucho ${String(MAX_CUSTOM_FIELDS)} campos`, () => {
    const many = Array.from({ length: MAX_CUSTOM_FIELDS + 1 }, (_, i) => ({
      label: `Campo ${String(i)}`,
      dataType: 'text',
    }));
    expect(issuesOf(defineCustomFields(many, [], keys()))).toEqual([
      { path: 'customFields', code: 'too_many_fields' },
    ]);
  });
});
