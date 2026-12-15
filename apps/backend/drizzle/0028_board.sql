CREATE TABLE "ads" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"type" text NOT NULL,
	"status" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"catalog_entry_id" uuid,
	"price_minor" integer,
	"currency" text,
	"version" integer NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "ads_type_check" CHECK ("ads"."type" in ('sell', 'buy', 'swap')),
	CONSTRAINT "ads_status_check" CHECK ("ads"."status" in ('open', 'closed')),
	CONSTRAINT "ads_price_check" CHECK (("ads"."price_minor" is null) = ("ads"."currency" is null) and ("ads"."price_minor" is null or "ads"."price_minor" >= 0) and ("ads"."type" <> 'swap' or "ads"."price_minor" is null))
);
--> statement-breakpoint
CREATE INDEX "ads_open_idx" ON "ads" USING btree ("status","created_at","id");--> statement-breakpoint
CREATE INDEX "ads_owner_idx" ON "ads" USING btree ("owner_id","created_at","id");--> statement-breakpoint
CREATE INDEX "ads_catalog_entry_idx" ON "ads" USING btree ("catalog_entry_id");
--> statement-breakpoint
-- Claves foráneas entre módulos (board -> identity y catalog): se declaran solo aquí, el esquema no importa tablas ajenas.
ALTER TABLE "ads" ADD CONSTRAINT "ads_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ads" ADD CONSTRAINT "ads_catalog_entry_id_catalog_entries_id_fk" FOREIGN KEY ("catalog_entry_id") REFERENCES "public"."catalog_entries"("id") ON DELETE set null ON UPDATE no action;
