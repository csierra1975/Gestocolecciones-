CREATE TABLE "wishes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"title" text NOT NULL,
	"catalog_entry_id" uuid,
	"note" text,
	"max_price_minor" integer,
	"max_price_currency" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "wishes_max_price_check" CHECK (("wishes"."max_price_minor" is null) = ("wishes"."max_price_currency" is null) and ("wishes"."max_price_minor" is null or "wishes"."max_price_minor" >= 0))
);
--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT "notifications_type_check";--> statement-breakpoint
CREATE INDEX "wishes_owner_idx" ON "wishes" USING btree ("owner_id","created_at","id");--> statement-breakpoint
CREATE INDEX "wishes_catalog_entry_idx" ON "wishes" USING btree ("catalog_entry_id");--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_type_check" CHECK ("notifications"."type" in ('new_follower', 'new_comment', 'wishlist_match'));--> statement-breakpoint
-- Claves foráneas entre módulos (wishlist -> identity y catalog): se declaran solo aquí, el esquema no importa tablas ajenas.
ALTER TABLE "wishes" ADD CONSTRAINT "wishes_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wishes" ADD CONSTRAINT "wishes_catalog_entry_id_catalog_entries_id_fk" FOREIGN KEY ("catalog_entry_id") REFERENCES "public"."catalog_entries"("id") ON DELETE cascade ON UPDATE no action;
