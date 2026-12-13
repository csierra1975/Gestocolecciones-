-- Extensiones previstas en el diseño: emails insensibles a mayúsculas,
-- búsqueda por trigramas y búsqueda insensible a acentos.
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;
