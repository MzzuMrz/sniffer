CREATE TABLE "watch_state" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "webhook_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"signature" text NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"payload" jsonb NOT NULL,
	"processed_at" timestamp with time zone,
	CONSTRAINT "webhook_events_signature_unique" UNIQUE("signature")
);
--> statement-breakpoint
ALTER TABLE "alerts" ADD COLUMN "watch_public_id" text;--> statement-breakpoint
ALTER TABLE "alerts" ADD COLUMN "rule_id" text;--> statement-breakpoint
ALTER TABLE "alerts" ADD COLUMN "dedup_key" text;--> statement-breakpoint
ALTER TABLE "alerts" ADD COLUMN "event_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "alerts" ADD COLUMN "received_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "alerts" ADD COLUMN "evidence" jsonb;--> statement-breakpoint
ALTER TABLE "alerts" ADD COLUMN "gap" text;--> statement-breakpoint
ALTER TABLE "provider_calls" ADD COLUMN "cost_usd" double precision;--> statement-breakpoint
ALTER TABLE "watches" ADD COLUMN "target_ref" jsonb;--> statement-breakpoint
ALTER TABLE "watches" ADD COLUMN "rules" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_dedup_unique" UNIQUE("session_id","dedup_key");