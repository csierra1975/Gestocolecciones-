ALTER TABLE "item_photos" ADD COLUMN "component" text;--> statement-breakpoint
ALTER TABLE "item_photos" ADD COLUMN "defects" text[] DEFAULT '{}' NOT NULL;