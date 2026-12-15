CREATE TABLE "whitelist" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"wallet" text NOT NULL,
	"email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "whitelist_wallet_unique" UNIQUE("wallet"),
	CONSTRAINT "whitelist_email_check" CHECK (char_length(email) between 3 and 254 and email = lower(email)),
	CONSTRAINT "whitelist_wallet_check" CHECK (wallet ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$')
);
