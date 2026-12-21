/** Identificador de un proveedor de metadatos (`igdb`, `rawg`...). */
export type MetadataProviderId = string;

/**
 * Candidato de una búsqueda: lo justo para que la persona elija el juego correcto.
 * `sourceUrl` es la página de la obra en el proveedor, para la atribución (ADR 028).
 * `coverUrl` apunta a la CDN del proveedor: las imágenes no se rehospedan.
 */
export interface GameCandidate {
  readonly provider: MetadataProviderId;
  readonly externalId: string;
  readonly title: string;
  readonly releaseYear: number | null;
  /** Plataformas del catálogo (ids internos) en las que salió; vacío si no se conocen. */
  readonly platformIds: readonly string[];
  readonly coverUrl: string | null;
  readonly sourceUrl: string;
  /**
   * Etiquetas descriptivas para distinguir juegos con el mismo nombre: géneros, temas, modos
   * de juego, perspectivas y palabras clave (IGDB), o géneros y etiquetas (RAWG). En el idioma
   * del proveedor; vacío si no se conocen.
   */
  readonly tags: readonly string[];
}

/** Ficha completa de un juego en un proveedor: base para la `CatalogEntry` (ADR 005). */
export interface GameDetails extends GameCandidate {
  readonly summary: string | null;
  /** Fecha de primer lanzamiento en formato ISO (`AAAA-MM-DD`), si se conoce. */
  readonly releaseDate: string | null;
  readonly genres: readonly string[];
  readonly developers: readonly string[];
  readonly publishers: readonly string[];
}

/**
 * Datos de la ficha compartida del catálogo a partir de la ficha del proveedor. El título y la
 * página de la obra van aparte (título de la ficha y referencia externa).
 */
export function catalogDataOf(game: GameDetails): Record<string, unknown> {
  const { summary, releaseDate, genres, developers, publishers, coverUrl, platformIds, tags } =
    game;
  return { summary, releaseDate, genres, developers, publishers, coverUrl, platformIds, tags };
}
