CREATE TABLE "study_hours" (
	"launchpad" text NOT NULL,
	"hour" timestamp with time zone NOT NULL,
	"launched" integer NOT NULL,
	"source" text NOT NULL,
	"read_at" timestamp with time zone NOT NULL,
	CONSTRAINT "study_hours_launchpad_hour_pk" PRIMARY KEY("launchpad","hour")
);
--> statement-breakpoint
CREATE TABLE "study_launches" (
	"mint" text PRIMARY KEY NOT NULL,
	"launchpad" text NOT NULL,
	"cohort" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"creator" text,
	"signature" text,
	"pools" jsonb NOT NULL,
	"name" text,
	"symbol" text,
	"sampled" boolean NOT NULL,
	"source" text NOT NULL,
	"discovered_at" timestamp with time zone NOT NULL,
	CONSTRAINT "study_launches_cohort_check" CHECK ("study_launches"."cohort" in ('chain','listed'))
);
--> statement-breakpoint
CREATE TABLE "study_outcomes" (
	"mint" text PRIMARY KEY NOT NULL,
	"state" text NOT NULL,
	"read_at" timestamp with time zone NOT NULL,
	"age_days" double precision NOT NULL,
	"peak_usd" text,
	"peak_at" timestamp with time zone,
	"now_usd" text,
	"last_active_at" timestamp with time zone,
	"active_days" integer,
	"trading_d1" boolean,
	"trading_d7" boolean,
	"trading_d30" boolean,
	"graduated" boolean,
	"path" jsonb,
	"pool" text,
	"source" text NOT NULL,
	"reads" integer DEFAULT 1 NOT NULL,
	"next_read_at" timestamp with time zone,
	CONSTRAINT "study_outcomes_state_check" CHECK ("study_outcomes"."state" in ('history','unlisted','failed'))
);
--> statement-breakpoint
CREATE TABLE "study_snapshots" (
	"seq" bigserial PRIMARY KEY NOT NULL,
	"taken_at" timestamp with time zone NOT NULL,
	"day" text NOT NULL,
	"method_version" text NOT NULL,
	"payload" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "provider_calls" ADD COLUMN "job" text;--> statement-breakpoint
ALTER TABLE "study_outcomes" ADD CONSTRAINT "study_outcomes_mint_study_launches_mint_fk" FOREIGN KEY ("mint") REFERENCES "public"."study_launches"("mint") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "study_launches_pad_created_idx" ON "study_launches" USING btree ("launchpad","created_at");--> statement-breakpoint
CREATE INDEX "study_launches_creator_idx" ON "study_launches" USING btree ("creator","created_at");--> statement-breakpoint
CREATE INDEX "study_outcomes_next_idx" ON "study_outcomes" USING btree ("next_read_at");--> statement-breakpoint
CREATE INDEX "study_snapshots_day_idx" ON "study_snapshots" USING btree ("day","taken_at");--> statement-breakpoint
CREATE INDEX "provider_calls_job_idx" ON "provider_calls" USING btree ("job","at");--> statement-breakpoint
-- Rule 5 (ADR 0038): a picture of the survival study is never overwritten. Inserts are allowed; an
-- UPDATE fails whoever issues it.
CREATE FUNCTION study_snapshots_forbid_update() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'study snapshots are immutable (rule 5): % cannot be updated', OLD.seq;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER study_snapshots_no_update BEFORE UPDATE ON study_snapshots
  FOR EACH ROW EXECUTE FUNCTION study_snapshots_forbid_update();
