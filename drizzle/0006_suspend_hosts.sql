ALTER TYPE "public"."admin_action" ADD VALUE 'suspend_host';--> statement-breakpoint
ALTER TYPE "public"."admin_action" ADD VALUE 'lift_suspension';--> statement-breakpoint
ALTER TABLE "admin_audit_log" ALTER COLUMN "event_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "admin_audit_log" ALTER COLUMN "event_title" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "admin_audit_log" ALTER COLUMN "event_slug" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "admin_audit_log" ADD COLUMN "host_email" text;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "suspended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "suspended_at" timestamp with time zone;