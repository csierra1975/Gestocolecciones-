/** Qué hay en el menú principal y para quién. */
export interface MenuOption {
  link: string;
  /** Icono de PrimeIcons; es único en todo el menú y sirve de identificador. */
  icon: string;
  label: string;
  hint: string;
}

export interface MenuGroup {
  id: 'collections' | 'community' | 'deals' | 'account';
  icon: string;
  label: string;
  /** Nombre corto para la barra inferior. */
  short: string;
  options: MenuOption[];
}

export interface MenuViewer {
  signedIn: boolean;
  moderator: boolean;
  superAdmin: boolean;
}

type Entry = [link: string, icon: string, label: string, key: string, audience?: keyof MenuViewer];

const GROUPS: [MenuGroup['id'], string, string, string, Entry[]][] = [
  [
    'collections',
    'th-large',
    'app.collections',
    'app.menu.collections',
    [
      ['/collections', 'th-large', 'app.collections', 'collections', 'signedIn'],
      ['/sets', 'objects-column', 'app.sets', 'sets', 'signedIn'],
      ['/wishlist', 'heart', 'app.wishlist', 'wishlist', 'signedIn'],
      ['/achievements', 'trophy', 'app.achievements', 'achievements', 'signedIn'],
    ],
  ],
  [
    'community',
    'users',
    'app.menu.community',
    'app.menu.community',
    [
      ['/portal', 'compass', 'app.portal', 'portal'],
      ['/feed', 'user-plus', 'app.feed', 'feed', 'signedIn'],
      ['/challenges', 'flag', 'app.challenges', 'challenges'],
      ['/news', 'book', 'app.news', 'news'],
    ],
  ],
  [
    'deals',
    'arrow-right-arrow-left',
    'app.menu.deals',
    'app.menu.deals',
    [
      ['/board', 'megaphone', 'app.board', 'board'],
      ['/trades', 'arrow-right-arrow-left', 'app.trades', 'trades', 'signedIn'],
      ['/agreements', 'file-edit', 'app.agreements', 'agreements', 'signedIn'],
      ['/loans', 'clock', 'app.loans', 'loans', 'signedIn'],
    ],
  ],
  [
    'account',
    'user',
    'app.accountNav',
    'app.accountNav',
    [
      ['/account', 'user', 'app.menu.myAccount', 'account', 'signedIn'],
      ['/guide', 'question-circle', 'guide.nav', 'guide'],
      ['/moderation', 'shield', 'app.moderation', 'moderation', 'moderator'],
      ['/admin/access', 'key', 'app.access', 'access', 'superAdmin'],
    ],
  ],
];

/** Los grupos que ve cada persona; un grupo sin opciones no aparece. */
export function menuGroups(viewer: MenuViewer): MenuGroup[] {
  return GROUPS.map(([id, icon, label, short, entries]) => ({
    id,
    icon,
    label,
    short,
    options: entries
      .filter(([, , , , audience]) => !audience || viewer[audience])
      .map(([link, optionIcon, optionLabel, key]) => ({
        link,
        icon: optionIcon,
        label: optionLabel,
        hint: `app.menu.hints.${key}`,
      })),
  })).filter((group) => group.options.length > 0);
}
