CREATE TABLE "collection_sets" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"collection_id" uuid NOT NULL,
	"name" text NOT NULL,
	"entries" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "collection_sets_owner_idx" ON "collection_sets" USING btree ("owner_id","created_at","id");--> statement-breakpoint
-- Claves foráneas entre módulos (sets -> identity y collections): se declaran solo aquí, el esquema no importa tablas ajenas.
ALTER TABLE "collection_sets" ADD CONSTRAINT "collection_sets_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_sets" ADD CONSTRAINT "collection_sets_collection_id_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;
