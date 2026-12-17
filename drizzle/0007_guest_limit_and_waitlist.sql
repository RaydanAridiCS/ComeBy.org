ALTER TYPE "public"."activity_type" ADD VALUE 'rsvp_promoted';--> statement-breakpoint
ALTER TYPE "public"."rsvp_status" ADD VALUE 'waitlisted';--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "capacity" integer;--> statement-breakpoint
ALTER TABLE "rsvps" ADD COLUMN "waitlisted_at" timestamp with time zone;