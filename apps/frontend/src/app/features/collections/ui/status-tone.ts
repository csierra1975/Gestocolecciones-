import type { ItemStatus } from '@gestocolecciones/contracts';
import { toneClass, type Tone } from '../../../shared/ui/tone';

/** Color de cada estado de un ítem; siempre acompaña al texto del estado. */
const STATUS_TONES: Readonly<Record<ItemStatus, Tone>> = {
  owned: 'mint',
  wishlist: 'bubblegum',
  ordered: 'grape',
  lent: 'sky',
  sold: 'sun',
};

export const statusToneClass = (status: ItemStatus): string =>
  `tone-chip ${toneClass(STATUS_TONES[status])}`;

/** Solo las clases del tono del estado, para teñir otros elementos (p. ej. el lomo). */
export const statusTone = (status: ItemStatus): string => toneClass(STATUS_TONES[status]);
