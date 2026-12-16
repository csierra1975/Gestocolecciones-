CREATE TABLE "loans" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"item_title" text NOT NULL,
	"borrower" text NOT NULL,
	"note" text,
	"lent_at" timestamp with time zone NOT NULL,
	"due_date" date,
	"returned_at" timestamp with time zone,
	"reminded_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT "notifications_type_check";--> statement-breakpoint
CREATE UNIQUE INDEX "loans_one_active_per_item_idx" ON "loans" USING btree ("item_id") WHERE "loans"."returned_at" is null;--> statement-breakpoint
CREATE INDEX "loans_owner_idx" ON "loans" USING btree ("owner_id","lent_at","id");--> statement-breakpoint
CREATE INDEX "loans_due_idx" ON "loans" USING btree ("due_date") WHERE "loans"."returned_at" is null and "loans"."reminded_at" is null;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_type_check" CHECK ("notifications"."type" in ('new_follower', 'new_comment', 'wishlist_match', 'loan_overdue'));--> statement-breakpoint
-- Claves foráneas entre módulos (loans -> identity y collections): se declaran solo aquí, el esquema no importa tablas ajenas.
ALTER TABLE "loans" ADD CONSTRAINT "loans_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "loans" ADD CONSTRAINT "loans_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;
