import { FormControl, FormGroup } from '@angular/forms';
import { MAGIC_CARDS, VIDEOGAMES } from './collections.testing';
import {
  conditionFields,
  conditionFromForm,
  conditionToForm,
  recheckGrading,
  requireCompleteGrading,
} from './item-form-model';

const game = VIDEOGAMES.kinds.find((k) => k.kind === 'game');
const card = MAGIC_CARDS.kinds.find((k) => k.kind === 'card');
if (!game || !card) throw new Error('Faltan clases');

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

  it('en las cartas usa su escala, sin precinto, y pide la gradación profesional', () => {
    const fields = conditionFields(card);
    expect(fields.map((f) => f.key)).toEqual([
      'grade',
      'defects',
      'gradingCompany',
      'gradingGrade',
      'notes',
    ]);
    expect(fields[0]?.options?.map(({ value }) => value)).toEqual([
      'mint',
      'near_mint',
      'excellent',
      'good',
      'light_played',
      'played',
      'poor',
    ]);
  });

  it('guarda, cambia y quita la gradación desde el formulario', () => {
    const previous = {
      grade: 'near_mint' as const,
      professionalGrading: { company: 'PSA', grade: '9' },
    };
    const form = conditionToForm(previous);
    expect(conditionFromForm({ ...form, gradingGrade: ' 10 ' }, previous)).toEqual({
      grade: 'near_mint',
      professionalGrading: { company: 'PSA', grade: '10' },
    });
    expect(
      conditionFromForm({ ...form, gradingCompany: null, gradingGrade: null }, previous),
    ).toEqual({ grade: 'near_mint' });
  });

  it('no deja enviar una gradación a medias ni sin nota general', () => {
    const form = new FormGroup({
      grade: new FormControl<string | null>(null),
      gradingCompany: new FormControl('PSA'),
      gradingGrade: new FormControl(''),
    });
    requireCompleteGrading(form);
    const invalid = () => {
      recheckGrading(form);
      return Object.entries(form.controls).flatMap(([key, c]) => (c.invalid ? [key] : []));
    };
    expect(invalid()).toEqual(['grade', 'gradingGrade']);
    form.patchValue({ grade: 'mint', gradingGrade: '10' });
    expect(invalid()).toEqual([]);
    form.patchValue({ grade: null, gradingCompany: '', gradingGrade: '' });
    expect(invalid()).toEqual([]);
  });
});
