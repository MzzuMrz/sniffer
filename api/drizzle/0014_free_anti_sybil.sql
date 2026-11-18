CREATE TABLE "server_keys" (
	"name" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "analysis_queue" ADD COLUMN "ip_key" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "first_tx_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "analysis_queue_free_ip_idx" ON "analysis_queue" USING btree ("ip_key") WHERE "analysis_queue"."free" and "analysis_queue"."ip_key" is not null;