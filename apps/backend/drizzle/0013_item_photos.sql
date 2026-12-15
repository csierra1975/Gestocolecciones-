CREATE TABLE "item_photos" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"collection_id" uuid NOT NULL,
	"item_id" uuid,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"size_bytes" integer NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "item_photos_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "item_photos_size_check" CHECK ("item_photos"."size_bytes" > 0)
);
--> statement-breakpoint
CREATE INDEX "item_photos_item_idx" ON "item_photos" USING btree ("item_id","created_at");--> statement-breakpoint
CREATE INDEX "item_photos_orphans_idx" ON "item_photos" USING btree ("created_at") WHERE "item_photos"."item_id" is null;--> statement-breakpoint
-- Claves foráneas entre módulos: se declaran aquí porque el esquema de un módulo no importa
-- tablas de otro. Al borrar un ítem (o su colección), la foto queda huérfana (item_id null)
-- y la purga en segundo plano borra el fichero y la fila.
ALTER TABLE "item_photos" ADD CONSTRAINT "item_photos_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE set null ON UPDATE no action;
