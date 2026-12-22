CREATE TABLE "catalog_identifiers" (
	"catalog_entry_id" uuid NOT NULL,
	"scheme" text NOT NULL,
	"value" text NOT NULL,
	CONSTRAINT "catalog_identifiers_pk" PRIMARY KEY("catalog_entry_id","scheme")
);
--> statement-breakpoint
ALTER TABLE "catalog_identifiers" ADD CONSTRAINT "catalog_identifiers_catalog_entry_id_catalog_entries_id_fk" FOREIGN KEY ("catalog_entry_id") REFERENCES "public"."catalog_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "catalog_identifiers_scheme_value_idx" ON "catalog_identifiers" USING btree ("scheme","value");