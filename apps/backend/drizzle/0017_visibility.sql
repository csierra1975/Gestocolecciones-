ALTER TABLE "collections" ADD COLUMN "visibility" text DEFAULT 'private' NOT NULL;--> statement-breakpoint
ALTER TABLE "collections" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "hidden" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "collections_public_idx" ON "collections" USING btree ("owner_id","published_at") WHERE "collections"."visibility" = 'public';--> statement-breakpoint
ALTER TABLE "collections" ADD CONSTRAINT "collections_visibility_check" CHECK ("collections"."visibility" in ('private', 'unlisted', 'public'));