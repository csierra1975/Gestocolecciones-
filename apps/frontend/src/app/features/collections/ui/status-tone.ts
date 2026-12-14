import type { ItemStatus } from '@gestocolecciones/contracts';
import { toneClass, type Tone } from '../../../shared/ui/tone';

/** Color de cada estado de un ítem; siempre acompaña al texto del estado. */
const STATUS_TONES: Readonly<Record<ItemStatus, Tone>> = {
  owned: 'mint',
  wishlist: 'rose',
  ordered: 'lilac',
  lent: 'sky',
  sold: 'sun',
};

export const statusToneClass = (status: ItemStatus): string =>
  `tone-chip ${toneClass(STATUS_TONES[status])}`;
