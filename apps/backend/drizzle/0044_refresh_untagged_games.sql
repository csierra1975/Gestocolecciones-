-- Las fichas de juegos guardadas antes de las etiquetas (ADR 073) solo tienen géneros. Se marcan
-- como nunca consultadas para que el refresco periódico las pida primero y las complete (ADR 080).
-- Reversión: no hace falta; "fetched_at" se vuelve a rellenar al refrescar cada ficha.
UPDATE "catalog_entries" SET "fetched_at" = NULL
WHERE "type_id" = 'videogames'
	AND NOT ("data" ? 'tags')
	AND EXISTS (
		SELECT 1 FROM "external_references"
		WHERE "external_references"."catalog_entry_id" = "catalog_entries"."id"
	);
