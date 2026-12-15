CREATE TABLE "ratings" (
	"user_id" uuid NOT NULL,
	"target_kind" text NOT NULL,
	"target_id" uuid NOT NULL,
	"dimension" text NOT NULL,
	"value" smallint NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "ratings_user_id_target_kind_target_id_dimension_pk" PRIMARY KEY("user_id","target_kind","target_id","dimension"),
	CONSTRAINT "ratings_target_kind_check" CHECK ("ratings"."target_kind" in ('collections', 'items')),
	CONSTRAINT "ratings_value_check" CHECK ("ratings"."value" between 1 and 5)
);
--> statement-breakpoint
CREATE INDEX "ratings_target_idx" ON "ratings" USING btree ("target_kind","target_id","dimension");--> statement-breakpoint
-- Clave foránea entre módulos (social -> identity): se declara solo aquí, el esquema no importa tablas ajenas.
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
