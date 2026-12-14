-- Reversión: DROP TABLE "platform_external_refs"; DROP TABLE "platforms";
CREATE TABLE "platform_external_refs" (
	"platform_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"external_id" text NOT NULL,
	CONSTRAINT "platform_external_refs_pk" PRIMARY KEY("platform_id","provider"),
	CONSTRAINT "platform_external_refs_provider_external_unique" UNIQUE("provider","external_id")
);
--> statement-breakpoint
CREATE TABLE "platforms" (
	"id" uuid PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"manufacturer" text NOT NULL,
	"generation" integer,
	"platform_type" text NOT NULL,
	CONSTRAINT "platforms_slug_unique" UNIQUE("slug"),
	CONSTRAINT "platforms_type_check" CHECK ("platforms"."platform_type" in ('console', 'handheld', 'hybrid', 'pc', 'other'))
);
--> statement-breakpoint
ALTER TABLE "platform_external_refs" ADD CONSTRAINT "platform_external_refs_platform_id_platforms_id_fk" FOREIGN KEY ("platform_id") REFERENCES "public"."platforms"("id") ON DELETE cascade ON UPDATE no action;