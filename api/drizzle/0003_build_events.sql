CREATE TABLE "build_events" (
	"build_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"modules" json NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "build_events_build_id_seq_pk" PRIMARY KEY("build_id","seq")
);
--> statement-breakpoint
ALTER TABLE "build_events" ADD CONSTRAINT "build_events_build_id_builds_id_fk" FOREIGN KEY ("build_id") REFERENCES "public"."builds"("id") ON DELETE cascade ON UPDATE no action;