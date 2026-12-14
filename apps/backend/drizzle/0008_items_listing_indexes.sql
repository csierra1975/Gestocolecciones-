-- Índices del listado de ítems: contención JSONB en atributos y valores personalizados, y
-- búsqueda por título sin acentos con trigramas. unaccent no es IMMUTABLE y no admite índices:
-- f_unaccent lo envuelve fijando el diccionario (patrón habitual en PostgreSQL).
-- Reversión: DROP INDEX "items_attributes_gin_idx"; DROP INDEX "items_custom_values_gin_idx"; DROP INDEX "items_title_trgm_idx"; DROP FUNCTION f_unaccent(text);
CREATE OR REPLACE FUNCTION f_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;--> statement-breakpoint
CREATE INDEX "items_attributes_gin_idx" ON "items" USING gin ("attributes" jsonb_path_ops);--> statement-breakpoint
CREATE INDEX "items_custom_values_gin_idx" ON "items" USING gin ("custom_values" jsonb_path_ops);--> statement-breakpoint
CREATE INDEX "items_title_trgm_idx" ON "items" USING gin (f_unaccent(lower("title")) gin_trgm_ops);