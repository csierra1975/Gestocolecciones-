CREATE TABLE "challenge_entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"challenge_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"target_id" uuid NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"winner" boolean DEFAULT false NOT NULL,
	CONSTRAINT "challenge_entries_kind_check" CHECK ("challenge_entries"."kind" in ('collection', 'item'))
);
--> statement-breakpoint
CREATE TABLE "challenge_votes" (
	"challenge_id" uuid NOT NULL,
	"voter_id" uuid NOT NULL,
	"entry_id" uuid NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "challenge_votes_challenge_id_voter_id_pk" PRIMARY KEY("challenge_id","voter_id")
);
--> statement-breakpoint
CREATE TABLE "challenges" (
	"id" uuid PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"theme" text NOT NULL,
	"entry_kind" text NOT NULL,
	"entries_open_at" timestamp with time zone NOT NULL,
	"voting_opens_at" timestamp with time zone NOT NULL,
	"voting_closes_at" timestamp with time zone NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"finalized_at" timestamp with time zone,
	CONSTRAINT "challenges_entry_kind_check" CHECK ("challenges"."entry_kind" in ('collection', 'item')),
	CONSTRAINT "challenges_dates_check" CHECK ("challenges"."entries_open_at" < "challenges"."voting_opens_at" and "challenges"."voting_opens_at" < "challenges"."voting_closes_at")
);
--> statement-breakpoint
ALTER TABLE "challenge_entries" ADD CONSTRAINT "challenge_entries_challenge_id_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_votes" ADD CONSTRAINT "challenge_votes_challenge_id_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_votes" ADD CONSTRAINT "challenge_votes_entry_id_challenge_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."challenge_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "challenge_entries_user_unique" ON "challenge_entries" USING btree ("challenge_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "challenge_entries_target_unique" ON "challenge_entries" USING btree ("challenge_id","kind","target_id");--> statement-breakpoint
CREATE INDEX "challenge_entries_winner_idx" ON "challenge_entries" USING btree ("user_id") WHERE "challenge_entries"."winner";--> statement-breakpoint
CREATE INDEX "challenge_votes_entry_idx" ON "challenge_votes" USING btree ("entry_id");--> statement-breakpoint
CREATE INDEX "challenges_open_idx" ON "challenges" USING btree ("entries_open_at","id");--> statement-breakpoint
CREATE INDEX "challenges_pending_idx" ON "challenges" USING btree ("voting_closes_at") WHERE "challenges"."finalized_at" is null;--> statement-breakpoint
-- Claves foráneas entre módulos (challenges -> identity): se declaran solo aquí, el esquema no importa tablas ajenas.
ALTER TABLE "challenge_entries" ADD CONSTRAINT "challenge_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_votes" ADD CONSTRAINT "challenge_votes_voter_id_users_id_fk" FOREIGN KEY ("voter_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
