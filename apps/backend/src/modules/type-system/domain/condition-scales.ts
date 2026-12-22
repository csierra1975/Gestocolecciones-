/** Escala general del estado de conservación, de mejor a peor. */
export const STANDARD_GRADES = [
  'sealed',
  'like_new',
  'very_good',
  'good',
  'fair',
  'poor',
  'for_parts',
] as const;

/** Escala habitual en Europa para cartas sueltas, de mejor a peor. */
export const CARD_GRADES = [
  'mint',
  'near_mint',
  'excellent',
  'good',
  'light_played',
  'played',
  'poor',
] as const;

export type ConditionScaleGrade = (typeof STANDARD_GRADES)[number] | (typeof CARD_GRADES)[number];
