import { STANDARD_GRADES } from '../../type-system/index.js';
import { conditionReportIssues } from './condition-report.js';
import { Item, type ItemContext, type ItemDetailsInput } from './item.js';

const now = new Date('2026-05-01T10:00:00.000Z');
const later = new Date('2026-05-02T10:00:00.000Z');
const PS2 = '01940000-0000-7000-8000-000000000202';
const context: ItemContext = {
  conditionCatalog: {
    grades: STANDARD_GRADES,
    components: ['box', 'manual', 'media'],
    defects: ['sun_fade', 'scratches'],
  },
  platformId: PS2,
};
const details: ItemDetailsInput = {
  title: ' Final Fantasy X ',
  attributes: { platform: PS2, format: 'physical' },
};

const add = (overrides: Partial<ItemDetailsInput> = {}) =>
  Item.add({
    id: 'i1',
    collectionId: 'c1',
    ownerId: 'u1',
    kind: 'game',
    details: { ...details, ...overrides },
    context,
    now,
  });

describe('Item', () => {
  it('nace como alta manual, en propiedad, cantidad 1 y versión 1', () => {
    const result = add();
    expect(result.ok && result.value.toProps()).toMatchObject({
      title: 'Final Fantasy X',
      status: 'owned',
      quantity: 1,
      source: 'manual',
      platformId: PS2,
      catalogEntryId: null,
      condition: null,
      tags: [],
      purchasePrice: null,
      hidden: false,
      version: 1,
    });
  });

  it('se puede ocultar de las vistas públicas al darlo de alta o al editarlo', () => {
    const hidden = add({ hidden: true });
    expect(hidden.ok && hidden.value.hidden).toBe(true);
    if (!hidden.ok) throw new Error('setup');
    const shown = hidden.value.edit({ ...hidden.value.details(), hidden: false }, context, later);
    expect(shown.ok && shown.value.hidden).toBe(false);
  });

  it('emite ItemAdded una sola vez', () => {
    const result = add();
    if (!result.ok) throw new Error('setup');
    expect(result.value.pullEvents()).toEqual([
      {
        type: 'ItemAdded',
        occurredAt: now,
        itemId: 'i1',
        collectionId: 'c1',
        ownerId: 'u1',
        kind: 'game',
        platformId: PS2,
        catalogEntryId: null,
        hidden: false,
      },
    ]);
    expect(result.value.pullEvents()).toEqual([]);
  });

  it('guarda el precio pagado como Money y normaliza etiquetas', () => {
    const result = add({
      purchasePrice: { amountMinor: 2995, currency: 'EUR' },
      purchasePlace: ' Rastro ',
      tags: [' rpg', 'RPG', '', 'joya'],
      acquiredAt: '2024-02-29',
      quantity: 2,
      status: 'lent',
    });
    const props = result.ok ? result.value.toProps() : null;
    expect(props?.purchasePrice?.amountMinor).toBe(2995);
    expect(props?.purchasePrice?.currency).toBe('EUR');
    expect([props?.purchasePlace, props?.tags, props?.acquiredAt]).toEqual([
      'Rastro',
      ['rpg', 'joya'],
      '2024-02-29',
    ]);
  });

  it('valida todos los campos base a la vez', () => {
    const result = add({
      title: '',
      description: 'x'.repeat(10_001),
      status: 'stolen',
      quantity: 0,
      acquiredAt: '2023-02-29',
      tags: Array.from({ length: 21 }, (_, i) => `t${String(i)}`),
      purchasePrice: { amountMinor: 9.99, currency: 'EUR' },
      purchasePlace: 'x'.repeat(201),
    });
    expect(!result.ok && result.error.issues.map((i) => `${i.path}:${i.code}`)).toEqual([
      'title:required',
      'description:too_long',
      'status:invalid_value',
      'quantity:invalid_value',
      'acquiredAt:invalid_date',
      'tags:too_many',
      'purchasePrice.amountMinor:invalid_amount',
      'purchasePlace:too_long',
    ]);
    const long = add({ title: 'x'.repeat(301), tags: ['x'.repeat(51)] });
    expect(!long.ok && long.error.issues.map((i) => i.code)).toEqual(['too_long', 'too_long']);
  });

  it('edita los datos, cambia la plataforma promovida y sube la versión', () => {
    const result = add();
    if (!result.ok) throw new Error('setup');
    const edited = result.value.edit(
      { ...result.value.details(), title: 'FFX', quantity: 3 },
      { ...context, platformId: null },
      later,
    );
    expect(edited.ok && edited.value.toProps()).toMatchObject({
      title: 'FFX',
      quantity: 3,
      platformId: null,
      version: 2,
      createdAt: now,
      updatedAt: later,
    });
    expect(result.value.edit({ ...details, title: '' }, context, later).ok).toBe(false);
  });
});

describe('estado de conservación', () => {
  const catalog = context.conditionCatalog;

  it('acepta un informe completo coherente con el catálogo de la clase', () => {
    expect(
      conditionReportIssues(
        {
          grade: 'sealed',
          seal: 'factory',
          components: [
            { component: 'box', grade: 'like_new' },
            { component: 'manual', grade: 'missing' },
          ],
          defects: [{ defect: 'sun_fade', component: 'box' }, { defect: 'scratches' }],
          professionalGrading: { company: 'WATA', grade: '9.4 A+' },
          notes: 'Esquina superior algo marcada',
        },
        catalog,
      ),
    ).toEqual([]);
  });

  it('señala cada incoherencia con su ruta', () => {
    const issues = conditionReportIssues(
      {
        grade: 'good',
        seal: 'factory',
        components: [
          { component: 'box', grade: 'good' },
          { component: 'box', grade: 'good' },
          { component: 'cartridge', grade: 'shiny' as 'good' },
        ],
        defects: [
          { defect: 'sun_fade' },
          { defect: 'sun_fade' },
          { defect: 'rust', component: 'lid' },
        ],
        professionalGrading: { company: ' ', grade: 'x'.repeat(51) },
        notes: 'x'.repeat(2001),
      },
      catalog,
    );
    expect(issues.map((i) => `${i.path}:${i.code}`)).toEqual([
      'condition.seal:only_when_sealed',
      'condition.components.1.component:duplicate',
      'condition.components.2.component:invalid_value',
      'condition.components.2.grade:invalid_value',
      'condition.defects.1.defect:duplicate',
      'condition.defects.2.defect:invalid_value',
      'condition.defects.2.component:invalid_value',
      'condition.professionalGrading.company:invalid_value',
      'condition.professionalGrading.grade:invalid_value',
      'condition.notes:too_long',
    ]);
  });

  it('rechaza nota global y precinto desconocidos', () => {
    const issues = conditionReportIssues(
      { grade: 'mint' as 'good', seal: 'glued' as 'factory' },
      catalog,
    );
    expect(issues.map((i) => i.path)).toEqual(['condition.grade', 'condition.seal']);
  });

  it('un ítem con informe inválido no se crea', () => {
    expect(add({ condition: { grade: 'good', seal: 'factory' } }).ok).toBe(false);
  });
});
