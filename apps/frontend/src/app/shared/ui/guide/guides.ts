/**
 * Dibujos de pasos de la guía. Aquí solo va la forma (iconos, colores y orden); los textos están
 * en `guide.flows.<id>` de Transloco.
 */
export type GuideTone = 'grape' | 'mint' | 'coral' | 'sky' | 'sun' | 'bubblegum';

export interface GuideStep {
  key: string;
  icon: string;
  tone: GuideTone;
  /** En los flujos entre dos personas, quién hace el paso. */
  who?: 'you' | 'them' | 'both';
}

/** Con `choose`, los pasos son alternativas entre las que se elige; sin él, van en orden. */
export interface GuideBlock {
  choose?: string;
  steps: readonly GuideStep[];
}

export const GUIDE_GROUPS = ['organize', 'trade', 'community', 'account'] as const;

export interface Guide {
  id: string;
  group: (typeof GUIDE_GROUPS)[number];
  tone: GuideTone;
  icon: string;
  /** Pantalla donde se hace. */
  link: string;
  hasNote: boolean;
  blocks: readonly GuideBlock[];
}

export const GUIDES: readonly Guide[] = [
  {
    id: 'create-collection',
    group: 'organize',
    tone: 'sun',
    icon: 'folder-plus',
    link: '/collections/new',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'folder',
            tone: 'sun',
          },
          {
            key: 's2',
            icon: 'tags',
            tone: 'coral',
          },
          {
            key: 's3',
            icon: 'pencil',
            tone: 'sky',
          },
          {
            key: 's4',
            icon: 'check',
            tone: 'mint',
          },
        ],
      },
    ],
  },
  {
    id: 'add-item',
    group: 'organize',
    tone: 'coral',
    icon: 'plus',
    link: '/collections',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'folder-open',
            tone: 'sun',
          },
          {
            key: 's2',
            icon: 'plus',
            tone: 'coral',
          },
        ],
      },
      {
        choose: 'o1',
        steps: [
          {
            key: 's3',
            icon: 'search',
            tone: 'sky',
          },
          {
            key: 's4',
            icon: 'barcode',
            tone: 'mint',
          },
          {
            key: 's5',
            icon: 'camera',
            tone: 'bubblegum',
          },
          {
            key: 's6',
            icon: 'microphone',
            tone: 'grape',
          },
          {
            key: 's7',
            icon: 'pencil',
            tone: 'sun',
          },
        ],
      },
      {
        steps: [
          {
            key: 's8',
            icon: 'list-check',
            tone: 'mint',
          },
          {
            key: 's9',
            icon: 'save',
            tone: 'sky',
          },
        ],
      },
    ],
  },
  {
    id: 'item-actions',
    group: 'organize',
    tone: 'grape',
    icon: 'box',
    link: '/collections',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'eye',
            tone: 'sun',
          },
        ],
      },
      {
        choose: 'o1',
        steps: [
          {
            key: 's2',
            icon: 'images',
            tone: 'sky',
          },
          {
            key: 's3',
            icon: 'users',
            tone: 'mint',
          },
          {
            key: 's4',
            icon: 'megaphone',
            tone: 'coral',
          },
          {
            key: 's5',
            icon: 'file-check',
            tone: 'grape',
          },
          {
            key: 's6',
            icon: 'pencil',
            tone: 'bubblegum',
          },
        ],
      },
    ],
  },
  {
    id: 'import-csv',
    group: 'organize',
    tone: 'sky',
    icon: 'upload',
    link: '/collections',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'download',
            tone: 'sun',
          },
          {
            key: 's2',
            icon: 'upload',
            tone: 'coral',
          },
          {
            key: 's3',
            icon: 'search',
            tone: 'sky',
          },
          {
            key: 's4',
            icon: 'check',
            tone: 'mint',
          },
        ],
      },
    ],
  },
  {
    id: 'export',
    group: 'organize',
    tone: 'mint',
    icon: 'download',
    link: '/collections',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'download',
            tone: 'sun',
          },
          {
            key: 's2',
            icon: 'file',
            tone: 'coral',
          },
          {
            key: 's3',
            icon: 'hourglass',
            tone: 'sky',
          },
          {
            key: 's4',
            icon: 'check',
            tone: 'mint',
          },
        ],
      },
    ],
  },
  {
    id: 'custom-fields',
    group: 'organize',
    tone: 'grape',
    icon: 'sliders-h',
    link: '/collections',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'sliders-h',
            tone: 'grape',
          },
          {
            key: 's2',
            icon: 'plus',
            tone: 'coral',
          },
          {
            key: 's3',
            icon: 'save',
            tone: 'sky',
          },
          {
            key: 's4',
            icon: 'pencil',
            tone: 'mint',
          },
        ],
      },
    ],
  },
  {
    id: 'stats',
    group: 'organize',
    tone: 'bubblegum',
    icon: 'chart-bar',
    link: '/collections',
    hasNote: false,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'folder-open',
            tone: 'sun',
          },
          {
            key: 's2',
            icon: 'chart-bar',
            tone: 'bubblegum',
          },
          {
            key: 's3',
            icon: 'eye',
            tone: 'mint',
          },
        ],
      },
    ],
  },
  {
    id: 'sets',
    group: 'organize',
    tone: 'sun',
    icon: 'th-large',
    link: '/sets',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'th-large',
            tone: 'sun',
          },
          {
            key: 's2',
            icon: 'list',
            tone: 'coral',
          },
          {
            key: 's3',
            icon: 'chart-line',
            tone: 'mint',
          },
        ],
      },
    ],
  },
  {
    id: 'share',
    group: 'organize',
    tone: 'sky',
    icon: 'share-alt',
    link: '/collections',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'pencil',
            tone: 'sun',
          },
        ],
      },
      {
        choose: 'o1',
        steps: [
          {
            key: 's2',
            icon: 'lock',
            tone: 'grape',
          },
          {
            key: 's3',
            icon: 'link',
            tone: 'sky',
          },
          {
            key: 's4',
            icon: 'globe',
            tone: 'mint',
          },
        ],
      },
    ],
  },
  {
    id: 'board-ad',
    group: 'trade',
    tone: 'mint',
    icon: 'megaphone',
    link: '/board/new',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'megaphone',
            tone: 'mint',
          },
          {
            key: 's2',
            icon: 'pencil',
            tone: 'sun',
          },
          {
            key: 's3',
            icon: 'envelope',
            tone: 'grape',
          },
          {
            key: 's4',
            icon: 'check',
            tone: 'sky',
          },
        ],
      },
    ],
  },
  {
    id: 'trade',
    group: 'trade',
    tone: 'coral',
    icon: 'arrow-right-arrow-left',
    link: '/trades',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'eye',
            tone: 'sun',
            who: 'you',
          },
          {
            key: 's2',
            icon: 'send',
            tone: 'coral',
            who: 'you',
          },
          {
            key: 's3',
            icon: 'inbox',
            tone: 'sky',
            who: 'them',
          },
          {
            key: 's4',
            icon: 'check',
            tone: 'grape',
            who: 'both',
          },
          {
            key: 's5',
            icon: 'sync',
            tone: 'mint',
            who: 'both',
          },
        ],
      },
    ],
  },
  {
    id: 'agreement',
    group: 'trade',
    tone: 'grape',
    icon: 'file-check',
    link: '/agreements/new',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'pencil',
            tone: 'sun',
            who: 'you',
          },
          {
            key: 's2',
            icon: 'inbox',
            tone: 'sky',
            who: 'them',
          },
          {
            key: 's3',
            icon: 'check',
            tone: 'grape',
            who: 'both',
          },
          {
            key: 's4',
            icon: 'flag',
            tone: 'mint',
            who: 'both',
          },
        ],
      },
    ],
  },
  {
    id: 'wishlist',
    group: 'trade',
    tone: 'bubblegum',
    icon: 'heart',
    link: '/wishlist',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'eye',
            tone: 'sun',
          },
          {
            key: 's2',
            icon: 'money-bill',
            tone: 'mint',
          },
          {
            key: 's3',
            icon: 'bell',
            tone: 'bubblegum',
          },
        ],
      },
    ],
  },
  {
    id: 'loan',
    group: 'trade',
    tone: 'sky',
    icon: 'users',
    link: '/loans',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'box',
            tone: 'sun',
          },
          {
            key: 's2',
            icon: 'user',
            tone: 'coral',
          },
          {
            key: 's3',
            icon: 'bell',
            tone: 'grape',
          },
          {
            key: 's4',
            icon: 'check',
            tone: 'mint',
          },
        ],
      },
    ],
  },
  {
    id: 'profile',
    group: 'community',
    tone: 'sun',
    icon: 'id-card',
    link: '/account/profile',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'user',
            tone: 'sun',
          },
          {
            key: 's2',
            icon: 'id-card',
            tone: 'coral',
          },
          {
            key: 's3',
            icon: 'globe',
            tone: 'mint',
          },
        ],
      },
    ],
  },
  {
    id: 'follow',
    group: 'community',
    tone: 'coral',
    icon: 'user-plus',
    link: '/portal',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'compass',
            tone: 'sun',
          },
          {
            key: 's2',
            icon: 'user-plus',
            tone: 'coral',
          },
          {
            key: 's3',
            icon: 'heart',
            tone: 'bubblegum',
          },
        ],
      },
    ],
  },
  {
    id: 'challenges',
    group: 'community',
    tone: 'mint',
    icon: 'trophy',
    link: '/challenges',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'trophy',
            tone: 'mint',
          },
          {
            key: 's2',
            icon: 'plus',
            tone: 'coral',
          },
          {
            key: 's3',
            icon: 'star',
            tone: 'sun',
          },
          {
            key: 's4',
            icon: 'verified',
            tone: 'grape',
          },
        ],
      },
    ],
  },
  {
    id: 'messages',
    group: 'community',
    tone: 'grape',
    icon: 'envelope',
    link: '/messages',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'user',
            tone: 'sun',
          },
          {
            key: 's2',
            icon: 'envelope',
            tone: 'grape',
          },
          {
            key: 's3',
            icon: 'comments',
            tone: 'mint',
          },
        ],
      },
    ],
  },
  {
    id: 'security',
    group: 'account',
    tone: 'sky',
    icon: 'shield',
    link: '/account/security',
    hasNote: false,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'user',
            tone: 'sun',
          },
        ],
      },
      {
        choose: 'o1',
        steps: [
          {
            key: 's2',
            icon: 'mobile',
            tone: 'mint',
          },
          {
            key: 's3',
            icon: 'key',
            tone: 'grape',
          },
        ],
      },
    ],
  },
  {
    id: 'notifications',
    group: 'account',
    tone: 'bubblegum',
    icon: 'bell',
    link: '/notifications',
    hasNote: false,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'bell',
            tone: 'bubblegum',
          },
          {
            key: 's2',
            icon: 'eye',
            tone: 'sun',
          },
          {
            key: 's3',
            icon: 'envelope',
            tone: 'sky',
          },
        ],
      },
    ],
  },
  {
    id: 'report',
    group: 'account',
    tone: 'coral',
    icon: 'flag',
    link: '/account/blocks',
    hasNote: true,
    blocks: [
      {
        steps: [
          {
            key: 's1',
            icon: 'flag',
            tone: 'coral',
          },
          {
            key: 's2',
            icon: 'pencil',
            tone: 'sun',
          },
          {
            key: 's3',
            icon: 'shield',
            tone: 'mint',
          },
        ],
      },
    ],
  },
];
