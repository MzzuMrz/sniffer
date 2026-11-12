CREATE TABLE "case_evidence" (
	"case_id" text NOT NULL,
	"alias" text NOT NULL,
	"key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "case_evidence_case_id_alias_pk" PRIMARY KEY("case_id","alias"),
	CONSTRAINT "case_evidence_key_unique" UNIQUE("case_id","key")
);
--> statement-breakpoint
CREATE TABLE "evidence_raw" (
	"case_id" text NOT NULL,
	"alias" text NOT NULL,
	"raw_id" uuid NOT NULL,
	CONSTRAINT "evidence_raw_case_id_alias_raw_id_pk" PRIMARY KEY("case_id","alias","raw_id")
);
--> statement-breakpoint
CREATE TABLE "provider_calls" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"provider" text NOT NULL,
	"endpoint" text NOT NULL,
	"case_id" text,
	"build_id" uuid,
	"module" text,
	"credits" integer NOT NULL,
	"ms" integer NOT NULL,
	"outcome" text NOT NULL,
	"cached" boolean NOT NULL,
	"attempts" integer NOT NULL,
	"raw_id" uuid
);
--> statement-breakpoint
CREATE TABLE "raw_responses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" text NOT NULL,
	"endpoint" text NOT NULL,
	"query" jsonb NOT NULL,
	"query_hash" text NOT NULL,
	"body" json NOT NULL,
	"body_hash" text NOT NULL,
	"bytes" integer NOT NULL,
	"first_fetched_at" timestamp with time zone NOT NULL,
	"last_fetched_at" timestamp with time zone NOT NULL,
	CONSTRAINT "raw_responses_query_body_unique" UNIQUE("query_hash","body_hash")
);
--> statement-breakpoint
ALTER TABLE "builds" ADD COLUMN "refresh" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "case_evidence" ADD CONSTRAINT "case_evidence_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_raw" ADD CONSTRAINT "evidence_raw_raw_id_raw_responses_id_fk" FOREIGN KEY ("raw_id") REFERENCES "public"."raw_responses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "provider_calls_build_idx" ON "provider_calls" USING btree ("build_id");--> statement-breakpoint
CREATE INDEX "provider_calls_case_idx" ON "provider_calls" USING btree ("case_id");--> statement-breakpoint
CREATE INDEX "raw_responses_query_idx" ON "raw_responses" USING btree ("query_hash","last_fetched_at");