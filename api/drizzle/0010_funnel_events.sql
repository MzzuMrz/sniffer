CREATE TABLE "events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"visit" text NOT NULL,
	"mode" text NOT NULL,
	"props" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "events_name_check" CHECK (name in ('gate_viewed','example_opened','contract_submitted','case_requested','case_opened','case_built','wallet_prompted','wallet_signed','wallet_failed','module_opened','signal_opened','share_opened','link_copied','pdf_exported','watch_added','rebuild_requested','recent_case_opened','error_shown')),
	CONSTRAINT "events_mode_check" CHECK (mode in ('demo','live'))
);
--> statement-breakpoint
CREATE INDEX "events_at_idx" ON "events" USING btree ("at");