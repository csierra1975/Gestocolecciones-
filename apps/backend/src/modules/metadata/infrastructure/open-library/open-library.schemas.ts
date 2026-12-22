import * as z from 'zod';

/**
 * Respuestas de Open Library (openlibrary.org/developers/api). Solo los campos que se usan. Sus
 * datos los edita cualquiera: un campo con otra forma se da por desconocido sin perder el resto.
 */
const texts = z.array(z.string()).nullish().catch(null);
const text = z.string().nullish().catch(null);

/** Edición de un resultado de `search.json`. */
export const searchEditionSchema = z.object({
  key: z.string(),
  title: z.string().min(1),
  subtitle: text,
  isbn: texts,
  publisher: texts,
  publish_year: z.array(z.number().int()).nullish().catch(null),
  language: texts,
  cover_i: z.number().int().nullish().catch(null),
});
export type SearchEdition = z.infer<typeof searchEditionSchema>;

/** Obra con la edición que mejor encaja con lo buscado. */
export const searchDocSchema = z.object({
  author_name: texts,
  editions: z.object({ docs: z.array(searchEditionSchema.nullable().catch(null)) }),
});

/** Un resultado con una forma inesperada se descarta sin perder los demás. */
export const searchResponseSchema = z.object({
  docs: z.array(searchDocSchema.nullable().catch(null)),
});

const named = z
  .array(z.object({ name: z.string() }))
  .nullish()
  .catch(null);
const keyed = z
  .array(z.object({ key: z.string() }))
  .nullish()
  .catch(null);

/** Edición completa de `api/books?jscmd=details`. */
export const bookDetailsSchema = z.object({
  key: z.string(),
  title: z.string().min(1),
  subtitle: text,
  authors: named,
  publishers: texts,
  publish_date: text,
  isbn_13: texts,
  isbn_10: texts,
  number_of_pages: z.number().int().positive().nullish().catch(null),
  languages: keyed,
  series: texts,
  covers: z.array(z.number().int().nullable()).nullish().catch(null),
  description: z
    .union([z.string(), z.object({ value: z.string() }).transform(({ value }) => value)])
    .nullish()
    .catch(null),
});
export type BookDetails = z.infer<typeof bookDetailsSchema>;

/** Por clave de búsqueda (`OLID:OL1M`); vacío si no existe ninguna. */
export const booksResponseSchema = z.record(z.string(), z.object({ details: bookDetailsSchema }));
