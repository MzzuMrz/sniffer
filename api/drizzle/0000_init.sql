CREATE TABLE "alerts" (
	"seq" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"public_id" text NOT NULL,
	"fired_at" timestamp with time zone NOT NULL,
	"text" text NOT NULL,
	"ev" jsonb,
	"seen" boolean DEFAULT false NOT NULL,
	CONSTRAINT "alerts_public_id_unique" UNIQUE("session_id","public_id")
);
--> statement-breakpoint
CREATE TABLE "builds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" text NOT NULL,
	"session_id" uuid,
	"input" text NOT NULL,
	"read_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"faults" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"seq" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cases" (
	"id" text PRIMARY KEY NOT NULL,
	"mint" text NOT NULL,
	"opened_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evidence" (
	"case_id" text NOT NULL,
	"alias" text NOT NULL,
	"kind" text NOT NULL,
	"at" text NOT NULL,
	"text" text NOT NULL,
	"ref" text NOT NULL,
	CONSTRAINT "evidence_case_id_alias_pk" PRIMARY KEY("case_id","alias"),
	CONSTRAINT "evidence_kind_check" CHECK (kind in ('tx','social'))
);
--> statement-breakpoint
CREATE TABLE "evidence_citations" (
	"build_id" uuid NOT NULL,
	"module" text NOT NULL,
	"alias" text NOT NULL,
	CONSTRAINT "evidence_citations_build_id_module_alias_pk" PRIMARY KEY("build_id","module","alias")
);
--> statement-breakpoint
CREATE TABLE "module_gaps" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"build_id" uuid NOT NULL,
	"module" text NOT NULL,
	"tag" text NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "module_gaps_text_check" CHECK (length(text) > 0)
);
--> statement-breakpoint
CREATE TABLE "module_results" (
	"build_id" uuid NOT NULL,
	"module" text NOT NULL,
	"payload" jsonb NOT NULL,
	"sources" jsonb NOT NULL,
	"read_at" timestamp with time zone NOT NULL,
	CONSTRAINT "module_results_build_id_module_pk" PRIMARY KEY("build_id","module")
);
--> statement-breakpoint
CREATE TABLE "module_runs" (
	"build_id" uuid NOT NULL,
	"module" text NOT NULL,
	"status" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "module_runs_build_id_module_pk" PRIMARY KEY("build_id","module"),
	CONSTRAINT "module_runs_module_check" CHECK (module in ('overview','holders','security','deployer','funding','social','summary','watchlists','cases')),
	CONSTRAINT "module_runs_status_check" CHECK (status in ('queued','building','ready','partial','failed'))
);
--> statement-breakpoint
CREATE TABLE "notes" (
	"seq" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"case_id" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"text" text NOT NULL,
	"ev" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "notes_text_check" CHECK (length(text) between 1 and 1000)
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "snapshots" (
	"seq" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"case_id" text NOT NULL,
	"public_id" text NOT NULL,
	"taken_at" timestamp with time zone NOT NULL,
	"by" text NOT NULL,
	"values" jsonb NOT NULL,
	CONSTRAINT "snapshots_public_id_unique" UNIQUE("session_id","case_id","public_id")
);
--> statement-breakpoint
CREATE TABLE "watches" (
	"seq" bigserial PRIMARY KEY NOT NULL,
	"session_id" uuid NOT NULL,
	"public_id" text NOT NULL,
	"kind" text NOT NULL,
	"target" text NOT NULL,
	"rule" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "watches_public_id_unique" UNIQUE("session_id","public_id"),
	CONSTRAINT "watches_kind_check" CHECK (kind in ('token','wallet','account'))
);
--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "builds" ADD CONSTRAINT "builds_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "builds" ADD CONSTRAINT "builds_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence" ADD CONSTRAINT "evidence_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_citations" ADD CONSTRAINT "evidence_citations_build_id_module_module_runs_build_id_module_fk" FOREIGN KEY ("build_id","module") REFERENCES "public"."module_runs"("build_id","module") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_gaps" ADD CONSTRAINT "module_gaps_build_id_module_module_runs_build_id_module_fk" FOREIGN KEY ("build_id","module") REFERENCES "public"."module_runs"("build_id","module") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_results" ADD CONSTRAINT "module_results_build_id_module_module_runs_build_id_module_fk" FOREIGN KEY ("build_id","module") REFERENCES "public"."module_runs"("build_id","module") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_runs" ADD CONSTRAINT "module_runs_build_id_builds_id_fk" FOREIGN KEY ("build_id") REFERENCES "public"."builds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshots" ADD CONSTRAINT "snapshots_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watches" ADD CONSTRAINT "watches_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "builds_case_session_idx" ON "builds" USING btree ("case_id","session_id","created_at");--> statement-breakpoint
CREATE INDEX "notes_session_case_idx" ON "notes" USING btree ("session_id","case_id","seq");