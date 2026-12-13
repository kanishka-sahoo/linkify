ALTER TABLE "clicks" ADD COLUMN "via_backup" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "monitors" ADD COLUMN "backups" text[] DEFAULT '{}'::text[] NOT NULL;