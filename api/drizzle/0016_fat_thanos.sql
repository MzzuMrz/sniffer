CREATE TABLE "build_evidence" (
	"build_id" uuid NOT NULL,
	"case_id" text NOT NULL,
	"alias" text NOT NULL,
	"kind" text NOT NULL,
	"at" text NOT NULL,
	"text" text NOT NULL,
	"ref" text NOT NULL,
	"signatures" jsonb NOT NULL,
	"movements" jsonb NOT NULL,
	CONSTRAINT "build_evidence_build_id_alias_pk" PRIMARY KEY("build_id","alias")
);
--> statement-breakpoint
ALTER TABLE "build_evidence" ADD CONSTRAINT "build_evidence_build_id_builds_id_fk" FOREIGN KEY ("build_id") REFERENCES "public"."builds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "build_evidence" ADD CONSTRAINT "build_evidence_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE cascade ON UPDATE no action;