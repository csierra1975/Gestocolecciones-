CREATE TABLE "user_oauth_identities" (
	"provider" text NOT NULL,
	"subject" text NOT NULL,
	"user_id" uuid NOT NULL,
	"email" text,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "user_oauth_identities_provider_subject_pk" PRIMARY KEY("provider","subject"),
	CONSTRAINT "user_oauth_identities_user_provider_unique" UNIQUE("user_id","provider"),
	CONSTRAINT "user_oauth_identities_provider_check" CHECK ("user_oauth_identities"."provider" in ('google'))
);
--> statement-breakpoint
ALTER TABLE "account_tokens" DROP CONSTRAINT "account_tokens_purpose_check";--> statement-breakpoint
ALTER TABLE "user_oauth_identities" ADD CONSTRAINT "user_oauth_identities_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_tokens" ADD CONSTRAINT "account_tokens_purpose_check" CHECK ("account_tokens"."purpose" in ('email_verification', 'password_reset', 'mfa_challenge', 'oauth_login'));