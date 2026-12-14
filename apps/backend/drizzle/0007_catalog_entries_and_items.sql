-- Reversión: DROP TABLE "items"; DROP TABLE "external_references"; DROP TABLE "catalog_entries";
CREATE TABLE "items" (
	"id" uuid PRIMARY KEY NOT NULL,
	"collection_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"status" text DEFAULT 'owned' NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"condition" text,
	"condition_details" jsonb,
	"acquired_at" date,
	"tags" text[] DEFAULT '{}' NOT NULL,
	"catalog_entry_id" uuid,
	"platform_id" uuid,
	"source" text DEFAULT 'manual' NOT NULL,
	"attributes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"custom_values" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"overrides" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"purchase_price_minor" bigint,
	"purchase_currency" text,
	"purchase_place" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "items_quantity_check" CHECK ("items"."quantity" >= 1),
	CONSTRAINT "items_status_check" CHECK ("items"."status" in ('owned', 'wishlist', 'sold', 'lent', 'ordered')),
	CONSTRAINT "items_purchase_price_check" CHECK (("items"."purchase_price_minor" is null) = ("items"."purchase_currency" is null) and ("items"."purchase_price_minor" is null or "items"."purchase_price_minor" >= 0))
);
--> statement-breakpoint
CREATE TABLE "catalog_entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"type_id" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"normalized_title" text NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"fetched_at" timestamp with time zone,
	"provider_primary" text
);
--> statement-breakpoint
CREATE TABLE "external_references" (
	"catalog_entry_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"external_id" text NOT NULL,
	"url" text,
	CONSTRAINT "external_references_pk" PRIMARY KEY("catalog_entry_id","provider"),
	CONSTRAINT "external_references_provider_external_unique" UNIQUE("provider","external_id")
);
--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_collection_id_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "external_references" ADD CONSTRAINT "external_references_catalog_entry_id_catalog_entries_id_fk" FOREIGN KEY ("catalog_entry_id") REFERENCES "public"."catalog_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "items_collection_kind_idx" ON "items" USING btree ("collection_id","kind");--> statement-breakpoint
CREATE INDEX "items_owner_idx" ON "items" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "catalog_entries_normalized_title_trgm_idx" ON "catalog_entries" USING gin ("normalized_title" gin_trgm_ops);--> statement-breakpoint
-- Claves foráneas a tablas de otros módulos, declaradas a mano (el esquema Drizzle no las importa).
ALTER TABLE "items" ADD CONSTRAINT "items_platform_id_platforms_id_fk" FOREIGN KEY ("platform_id") REFERENCES "public"."platforms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_catalog_entry_id_catalog_entries_id_fk" FOREIGN KEY ("catalog_entry_id") REFERENCES "public"."catalog_entries"("id") ON DELETE set null ON UPDATE no action;
