CREATE TABLE "agreements" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"proposer_id" uuid NOT NULL,
	"counterparty_id" uuid NOT NULL,
	"proposer_items" jsonb NOT NULL,
	"counterparty_items" jsonb NOT NULL,
	"price_minor" bigint,
	"price_currency" text,
	"price_paid_by" text,
	"delivery" text NOT NULL,
	"shipping_cost_minor" bigint,
	"shipping_currency" text,
	"shipping_paid_by" text,
	"shipping_details" text,
	"terms" text,
	"status" text NOT NULL,
	"proposer_confirmed" boolean DEFAULT false NOT NULL,
	"counterparty_confirmed" boolean DEFAULT false NOT NULL,
	"version" integer NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"fulfilled_at" timestamp with time zone,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "agreements_kind_check" CHECK ("agreements"."kind" in ('sale', 'exchange')),
	CONSTRAINT "agreements_status_check" CHECK ("agreements"."status" in ('proposed', 'accepted', 'rejected', 'cancelled', 'fulfilled')),
	CONSTRAINT "agreements_delivery_check" CHECK ("agreements"."delivery" in ('in_person', 'shipping')),
	CONSTRAINT "agreements_distinct_people_check" CHECK ("agreements"."proposer_id" <> "agreements"."counterparty_id"),
	CONSTRAINT "agreements_price_check" CHECK (("agreements"."price_minor" is null) = ("agreements"."price_currency" is null) and ("agreements"."price_minor" is null) = ("agreements"."price_paid_by" is null) and ("agreements"."price_minor" is null or "agreements"."price_minor" > 0)),
	CONSTRAINT "agreements_shipping_cost_check" CHECK (("agreements"."shipping_cost_minor" is null) = ("agreements"."shipping_currency" is null) and ("agreements"."shipping_cost_minor" is null) = ("agreements"."shipping_paid_by" is null) and ("agreements"."shipping_cost_minor" is null or "agreements"."shipping_cost_minor" >= 0)),
	CONSTRAINT "agreements_paid_by_check" CHECK (coalesce("agreements"."price_paid_by", 'proposer') in ('proposer', 'counterparty') and coalesce("agreements"."shipping_paid_by", 'proposer') in ('proposer', 'counterparty'))
);
--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "locked_by" uuid;--> statement-breakpoint
CREATE INDEX "agreements_proposer_idx" ON "agreements" USING btree ("proposer_id","updated_at","id");--> statement-breakpoint
CREATE INDEX "agreements_counterparty_idx" ON "agreements" USING btree ("counterparty_id","updated_at","id");--> statement-breakpoint
CREATE INDEX "items_locked_by_idx" ON "items" USING btree ("locked_by") WHERE "items"."locked_by" is not null;--> statement-breakpoint
-- Claves foráneas entre módulos (agreements -> identity): se declaran solo aquí, el esquema no importa tablas ajenas.
ALTER TABLE "agreements" ADD CONSTRAINT "agreements_proposer_id_users_id_fk" FOREIGN KEY ("proposer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agreements" ADD CONSTRAINT "agreements_counterparty_id_users_id_fk" FOREIGN KEY ("counterparty_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
