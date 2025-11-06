-- Current sql file was generated after introspecting the database
-- If you want to run this migration please uncomment this code before executing migrations
/*
CREATE TABLE "api_keys" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"api_key" text NOT NULL,
	"key_type" text NOT NULL,
	"account_id" uuid NOT NULL,
	"allowed_origins" jsonb DEFAULT '[]'::jsonb,
	"revoked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_keys_api_key_key" UNIQUE("api_key"),
	CONSTRAINT "api_keys_key_type_check" CHECK (key_type = ANY (ARRAY['public'::text, 'secret'::text]))
);
--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"plan" text DEFAULT 'hobby' NOT NULL,
	"monthly_segment_limit" integer DEFAULT 1500 NOT NULL,
	"current_period_start" timestamp with time zone DEFAULT date_trunc('month'::text, now()) NOT NULL,
	"current_period_end" timestamp with time zone DEFAULT (date_trunc('month'::text, now()) + '1 mon'::interval) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "accounts_email_key" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_api_keys_account_id" ON "api_keys" USING btree ("account_id" uuid_ops);--> statement-breakpoint
CREATE INDEX "idx_api_keys_api_key" ON "api_keys" USING btree ("api_key" text_ops);--> statement-breakpoint
CREATE INDEX "idx_accounts_period_end" ON "accounts" USING btree ("current_period_end" timestamptz_ops);--> statement-breakpoint
CREATE INDEX "idx_accounts_period_start" ON "accounts" USING btree ("current_period_start" timestamptz_ops);--> statement-breakpoint
CREATE INDEX "idx_accounts_plan" ON "accounts" USING btree ("plan" text_ops);
*/