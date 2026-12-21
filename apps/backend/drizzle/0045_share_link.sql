ALTER TABLE "collections" ADD COLUMN "share_id" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
-- Los enlaces ya compartidos llevan el id de la colección: siguen funcionando (ADR 081).
UPDATE "collections" SET "share_id" = "id";--> statement-breakpoint
CREATE UNIQUE INDEX "collections_share_id_idx" ON "collections" USING btree ("share_id");