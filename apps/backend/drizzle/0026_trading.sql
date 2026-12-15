CREATE TABLE "trades" (
	"id" uuid PRIMARY KEY NOT NULL,
	"proposer_id" uuid NOT NULL,
	"receiver_id" uuid NOT NULL,
	"offered_item_id" uuid NOT NULL,
	"requested_item_id" uuid NOT NULL,
	"offered_title" text NOT NULL,
	"requested_title" text NOT NULL,
	"proposer_collection_id" uuid NOT NULL,
	"receiver_collection_id" uuid,
	"message" text,
	"status" text NOT NULL,
	"proposer_confirmed" boolean DEFAULT false NOT NULL,
	"receiver_confirmed" boolean DEFAULT false NOT NULL,
	"version" integer NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "trades_status_check" CHECK ("trades"."status" in ('proposed', 'accepted', 'rejected', 'cancelled', 'completed')),
	CONSTRAINT "trades_distinct_people_check" CHECK ("trades"."proposer_id" <> "trades"."receiver_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "trades_open_pair_unique" ON "trades" USING btree ("offered_item_id","requested_item_id") WHERE "trades"."status" in ('proposed', 'accepted');--> statement-breakpoint
CREATE INDEX "trades_proposer_idx" ON "trades" USING btree ("proposer_id","updated_at","id");--> statement-breakpoint
CREATE INDEX "trades_receiver_idx" ON "trades" USING btree ("receiver_id","updated_at","id");--> statement-breakpoint
-- Claves foráneas entre módulos (trading -> identity): se declaran solo aquí, el esquema no importa tablas ajenas.
ALTER TABLE "trades" ADD CONSTRAINT "trades_proposer_id_users_id_fk" FOREIGN KEY ("proposer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trades" ADD CONSTRAINT "trades_receiver_id_users_id_fk" FOREIGN KEY ("receiver_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
