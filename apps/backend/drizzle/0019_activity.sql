CREATE TABLE "activity_entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"actor_id" uuid NOT NULL,
	"collection_id" uuid NOT NULL,
	"item_ids" uuid[] NOT NULL,
	"item_count" integer NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	CONSTRAINT "activity_entries_type_check" CHECK ("activity_entries"."type" in ('item_added', 'collection_published'))
);
--> statement-breakpoint
CREATE INDEX "activity_entries_recent_idx" ON "activity_entries" USING btree ("occurred_at","id");--> statement-breakpoint
CREATE INDEX "activity_entries_actor_idx" ON "activity_entries" USING btree ("actor_id","occurred_at");--> statement-breakpoint
-- Clave foránea entre módulos (activity → identity): solo en la migración.
ALTER TABLE "activity_entries" ADD CONSTRAINT "activity_entries_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Clave foránea entre módulos (activity → collections): solo en la migración.
ALTER TABLE "activity_entries" ADD CONSTRAINT "activity_entries_collection_id_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;
