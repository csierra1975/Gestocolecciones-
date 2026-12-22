import type { FieldIssue } from '../../../shared-kernel/domain/domain-error.js';

/** Todas las notas que existen; cada clase de ítem admite las de su escala. */
export const CONDITION_GRADES = [
  'sealed',
  'like_new',
  'very_good',
  'good',
  'fair',
  'poor',
  'for_parts',
  'mint',
  'near_mint',
  'excellent',
  'light_played',
  'played',
] as const;
export type ConditionGrade = (typeof CONDITION_GRADES)[number];

export const SEAL_TYPES = ['factory', 'resealed', 'unknown'] as const;
export type SealType = (typeof SEAL_TYPES)[number];

/** Nota de un componente o «no incluido». */
export type ComponentGrade = ConditionGrade | 'missing';

/**
 * Estado de conservación detallado: nota global, precinto, nota por componente, defectos
 * marcables, gradación profesional y notas libres. Los componentes y defectos válidos los
 * define cada clase de ítem en su tipo de colección.
 */
export interface ConditionReport {
  readonly grade: ConditionGrade;
  readonly seal?: SealType;
  readonly components?: readonly { readonly component: string; readonly grade: ComponentGrade }[];
  readonly defects?: readonly { readonly defect: string; readonly component?: string }[];
  readonly professionalGrading?: { readonly company: string; readonly grade: string };
  readonly notes?: string;
}

/** Notas, componentes y defectos admitidos por la clase del ítem. */
export interface ConditionCatalogValues {
  readonly grades: readonly string[];
  readonly components: readonly string[];
  readonly defects: readonly string[];
}

const NOTES_MAX = 2000;
const GRADING_MAX = 50;
const is = <T extends string>(values: readonly T[], value: string): value is T =>
  (values as readonly string[]).includes(value);

/** Incidencias del informe contra el catálogo de su clase (rutas bajo `condition`). */
export function conditionReportIssues(
  report: ConditionReport,
  catalog: ConditionCatalogValues,
): FieldIssue[] {
  const issues: FieldIssue[] = [];
  const issue = (path: string, code: string) => issues.push({ path: `condition.${path}`, code });

  if (!catalog.grades.includes(report.grade)) issue('grade', 'invalid_value');
  if (report.seal !== undefined) {
    if (!is(SEAL_TYPES, report.seal)) issue('seal', 'invalid_value');
    else if (report.grade !== 'sealed') issue('seal', 'only_when_sealed');
  }
  const seen = new Set<string>();
  report.components?.forEach(({ component, grade }, i) => {
    if (!catalog.components.includes(component))
      issue(`components.${String(i)}.component`, 'invalid_value');
    else if (seen.has(component)) issue(`components.${String(i)}.component`, 'duplicate');
    seen.add(component);
    if (grade !== 'missing' && !catalog.grades.includes(grade)) {
      issue(`components.${String(i)}.grade`, 'invalid_value');
    }
  });
  const defects = new Set<string>();
  report.defects?.forEach(({ defect, component }, i) => {
    const key = `${defect}:${component ?? ''}`;
    if (!catalog.defects.includes(defect)) issue(`defects.${String(i)}.defect`, 'invalid_value');
    else if (defects.has(key)) issue(`defects.${String(i)}.defect`, 'duplicate');
    defects.add(key);
    if (component !== undefined && !catalog.components.includes(component)) {
      issue(`defects.${String(i)}.component`, 'invalid_value');
    }
  });
  const grading = report.professionalGrading;
  if (grading) {
    if (!grading.company.trim() || grading.company.length > GRADING_MAX) {
      issue('professionalGrading.company', 'invalid_value');
    }
    if (!grading.grade.trim() || grading.grade.length > GRADING_MAX) {
      issue('professionalGrading.grade', 'invalid_value');
    }
  }
  if (report.notes !== undefined && report.notes.length > NOTES_MAX) issue('notes', 'too_long');
  return issues;
}
