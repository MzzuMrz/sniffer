CREATE TABLE "address_observations" (
	"address" text NOT NULL,
	"case_id" text NOT NULL,
	"role" text NOT NULL,
	"mint" text NOT NULL,
	"symbol" text NOT NULL,
	"signature" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"source" text NOT NULL,
	"read_at" timestamp with time zone NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "address_observations_address_case_id_role_pk" PRIMARY KEY("address","case_id","role"),
	CONSTRAINT "address_observations_role_check" CHECK (role in ('creator','creator_funder','group_member','group_funder'))
);
--> statement-breakpoint
CREATE INDEX "address_observations_address_idx" ON "address_observations" USING btree ("address");