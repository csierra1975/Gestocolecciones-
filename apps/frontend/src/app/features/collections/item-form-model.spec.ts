import { VIDEOGAMES } from './collections.testing';
import { conditionFields, conditionFromForm, conditionToForm } from './item-form-model';

const game = VIDEOGAMES.kinds.find((k) => k.kind === 'game');
if (!game) throw new Error('Falta la clase game');

describe('estado de conservación en el formulario', () => {
  it('ofrece la nota general, el precinto, un campo por componente, los defectos y las notas', () => {
    expect(conditionFields(game).map((f) => f.key)).toEqual([
      'grade',
      'seal',
      'component_box',
      'component_manual',
      'component_media',
      'component_inserts',
      'defects',
      'notes',
    ]);
  });

  it('sin nota general no hay informe', () => {
    expect(conditionFromForm({ component_box: 'good' }, null)).toBeNull();
  });

  it('convierte el bloque en informe y solo admite precinto si está precintado', () => {
    expect(
      conditionFromForm(
        { grade: 'good', seal: 'factory', component_box: 'fair', defects: ['sun_fade'], notes: '' },
        null,
      ),
    ).toEqual({
      grade: 'good',
      components: [{ component: 'box', grade: 'fair' }],
      defects: [{ defect: 'sun_fade' }],
    });
    expect(conditionFromForm({ grade: 'sealed', seal: 'factory' }, null)).toEqual({
      grade: 'sealed',
      seal: 'factory',
    });
  });

  it('ida y vuelta: conserva lo que la pantalla no edita (componente del defecto y gradación)', () => {
    const report = {
      grade: 'very_good' as const,
      components: [{ component: 'manual', grade: 'missing' as const }],
      defects: [{ defect: 'scratches', component: 'media' }],
      professionalGrading: { company: 'WATA', grade: '9.4' },
      notes: 'Caja con algo de desgaste',
    };
    expect(conditionFromForm(conditionToForm(report), report)).toEqual(report);
  });
});
