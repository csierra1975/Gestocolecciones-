CREATE TABLE "market_price_snapshots" (
	"catalog_entry_id" uuid NOT NULL,
	"platform_id" uuid,
	"currency" text NOT NULL,
	"value_minor" integer NOT NULL,
	"sample_size" integer NOT NULL,
	"community_count" integer NOT NULL,
	"board_count" integer NOT NULL,
	"taken_at" timestamp with time zone NOT NULL,
	CONSTRAINT "market_price_snapshots_counts_check" CHECK ("market_price_snapshots"."value_minor" >= 0 and "market_price_snapshots"."sample_size" = "market_price_snapshots"."community_count" + "market_price_snapshots"."board_count")
);
--> statement-breakpoint
CREATE INDEX "market_price_snapshots_entry_idx" ON "market_price_snapshots" USING btree ("catalog_entry_id","currency","taken_at");--> statement-breakpoint
CREATE INDEX "market_price_snapshots_week_idx" ON "market_price_snapshots" USING btree ("taken_at");--> statement-breakpoint
-- Claves foráneas entre módulos (valuation -> catalog): se declaran solo aquí, el esquema no importa tablas ajenas.
ALTER TABLE "market_price_snapshots" ADD CONSTRAINT "market_price_snapshots_catalog_entry_id_catalog_entries_id_fk" FOREIGN KEY ("catalog_entry_id") REFERENCES "public"."catalog_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "market_price_snapshots" ADD CONSTRAINT "market_price_snapshots_platform_id_platforms_id_fk" FOREIGN KEY ("platform_id") REFERENCES "public"."platforms"("id") ON DELETE cascade ON UPDATE no action;
