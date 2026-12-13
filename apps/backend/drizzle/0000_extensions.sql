-- Extensiones de PostgreSQL que usa el esquema (también en infra/postgres/init para desarrollo).
-- Reversión: DROP EXTENSION IF EXISTS unaccent; DROP EXTENSION IF EXISTS pg_trgm; DROP EXTENSION IF EXISTS citext;
CREATE EXTENSION IF NOT EXISTS citext;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent;
