-- Reversión: DROP TABLE "collections";
CREATE TABLE "collections" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"type_id" text NOT NULL,
	"type_version" integer NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"currency" text DEFAULT 'EUR' NOT NULL,
	"archived_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "collections_currency_check" CHECK ("collections"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "collections_name_length_check" CHECK (char_length("collections"."name") between 1 and 100)
);
--> statement-breakpoint
CREATE INDEX "collections_owner_archived_idx" ON "collections" USING btree ("owner_id","archived_at");--> statement-breakpoint
-- Clave foránea a users declarada a mano: el esquema Drizzle de collections no importa tablas de identity.
ALTER TABLE "collections" ADD CONSTRAINT "collections_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
