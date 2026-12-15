import { normalizeText } from './text-normalization.js';

export interface PlatformRef {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly manufacturer: string;
}

/**
 * Abreviaturas habituales en las hojas de cálculo de coleccionistas, por slug del catálogo.
 * El nombre, el slug y «fabricante + nombre» se reconocen siempre.
 */
const ALIASES: Readonly<Record<string, readonly string[]>> = {
  ps1: ['psx', 'psone', 'ps one', 'playstation', 'playstation 1'],
  ps2: ['playstation2'],
  ps3: ['playstation3'],
  ps4: ['playstation4'],
  ps5: ['playstation5'],
  'ps-vita': ['vita', 'psvita'],
  nes: ['famicom'],
  snes: ['super nintendo', 'super famicom', 'sfc'],
  n64: ['nintendo64'],
  gamecube: ['gc', 'ngc'],
  'wii-u': ['wiiu'],
  switch: ['nsw', 'nintendo switch 1'],
  'switch-2': ['ns2'],
  gb: ['gameboy'],
  gbc: ['gameboy color'],
  gba: ['gameboy advance'],
  nds: ['ds'],
  'xbox-360': ['x360', '360'],
  'xbox-one': ['xone', 'xb1'],
  'xbox-series': ['xsx', 'xss', 'series x', 'series s', 'xbox series x', 'xbox series s'],
  'mega-drive': ['megadrive', 'genesis', 'sega genesis', 'md'],
  'master-system': ['sms', 'mastersystem'],
  'game-gear': ['gamegear', 'gg'],
  'atari-2600': ['2600', 'vcs'],
  'neo-geo-aes': ['neo geo', 'neogeo', 'aes'],
  pc: ['windows', 'steam'],
};

/** Busca la plataforma del catálogo que corresponde a un texto libre («PS2», «Mega Drive»). */
export class PlatformMatcher {
  private readonly byText = new Map<string, string>();
  private readonly names = new Map<string, string>();

  constructor(platforms: readonly PlatformRef[]) {
    for (const platform of platforms) {
      this.names.set(platform.id, platform.name);
      const names = [
        platform.slug,
        platform.name,
        `${platform.manufacturer} ${platform.name}`,
        ...(ALIASES[platform.slug] ?? []),
      ];
      for (const name of names) {
        for (const variant of [normalizeText(name), compact(name)]) {
          if (variant && !this.byText.has(variant)) this.byText.set(variant, platform.id);
        }
      }
    }
  }

  find(text: string): string | null {
    return this.byText.get(normalizeText(text)) ?? this.byText.get(compact(text)) ?? null;
  }

  /** Nombre de una plataforma del catálogo (para exportar). */
  nameOf(id: string): string | null {
    return this.names.get(id) ?? null;
  }
}

const compact = (text: string): string => normalizeText(text).split(' ').join('');
