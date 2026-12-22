/** Cómo se cita a un proveedor de metadatos en la interfaz (ADR 028 y 084). */
export interface MetadataProviderInfo {
  readonly name: string;
  /** Página del proveedor, para atribuir los datos que no enlazan a una obra concreta. */
  readonly siteUrl: string;
  /** Clave de traducción del aviso que exigen sus condiciones, si lo exigen. */
  readonly noticeKey?: string;
}

/**
 * Proveedores de metadatos por id. Es el único sitio donde se declara su atribución: el
 * backend comprueba que cada proveedor registrado está aquí.
 */
export const METADATA_PROVIDERS: Readonly<Record<string, MetadataProviderInfo>> = {
  igdb: { name: 'IGDB', siteUrl: 'https://www.igdb.com' },
  rawg: { name: 'RAWG', siteUrl: 'https://rawg.io' },
  tmdb: {
    name: 'TMDB',
    siteUrl: 'https://www.themoviedb.org',
    noticeKey: 'metadataProviders.tmdb.notice',
  },
  tcgdex: {
    name: 'TCGdex',
    siteUrl: 'https://www.tcgdex.net',
    noticeKey: 'metadataProviders.tcgdex.notice',
  },
  scryfall: {
    name: 'Scryfall',
    siteUrl: 'https://scryfall.com',
    noticeKey: 'metadataProviders.scryfall.notice',
  },
  openlibrary: { name: 'Open Library', siteUrl: 'https://openlibrary.org' },
};
