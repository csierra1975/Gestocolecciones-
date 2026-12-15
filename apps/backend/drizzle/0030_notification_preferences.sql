CREATE TABLE "notification_preferences" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"email_new_follower" boolean NOT NULL,
	"email_new_comment" boolean NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);

--> statement-breakpoint
-- Claves foráneas entre módulos (notifications -> identity): se declaran solo aquí, el esquema no importa tablas ajenas.
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
