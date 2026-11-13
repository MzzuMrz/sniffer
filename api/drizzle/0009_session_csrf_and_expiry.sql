ALTER TABLE "sessions" ADD COLUMN "csrf_token" text DEFAULT replace(gen_random_uuid()::text, '-', '') NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "expires_at" timestamp with time zone DEFAULT now() + interval '30 days';--> statement-breakpoint
-- A user's data session is named by no cookie: it never expires.
UPDATE "sessions" SET "expires_at" = NULL WHERE "id" IN (SELECT "data_session_id" FROM "users");
