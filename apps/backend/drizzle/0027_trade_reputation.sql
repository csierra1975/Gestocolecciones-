CREATE TABLE "trade_reviews" (
	"trade_id" uuid NOT NULL,
	"reviewer_id" uuid NOT NULL,
	"reviewee_id" uuid NOT NULL,
	"rating" integer NOT NULL,
	"comment" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "trade_reviews_trade_id_reviewer_id_pk" PRIMARY KEY("trade_id","reviewer_id"),
	CONSTRAINT "trade_reviews_rating_check" CHECK ("trade_reviews"."rating" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "trade_reviews" ADD CONSTRAINT "trade_reviews_trade_id_trades_id_fk" FOREIGN KEY ("trade_id") REFERENCES "public"."trades"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "trade_reviews_reviewee_idx" ON "trade_reviews" USING btree ("reviewee_id");
--> statement-breakpoint
-- Claves foráneas entre módulos (trading -> identity): se declaran solo aquí, el esquema no importa tablas ajenas.
ALTER TABLE "trade_reviews" ADD CONSTRAINT "trade_reviews_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trade_reviews" ADD CONSTRAINT "trade_reviews_reviewee_id_users_id_fk" FOREIGN KEY ("reviewee_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
