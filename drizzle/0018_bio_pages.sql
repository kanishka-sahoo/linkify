CREATE TABLE "bio_pages" (
	"user_id" text PRIMARY KEY NOT NULL,
	"handle" text NOT NULL,
	"draft" jsonb NOT NULL,
	"live" jsonb,
	CONSTRAINT "bio_pages_handle_unique" UNIQUE("handle")
);
--> statement-breakpoint
ALTER TABLE "bio_pages" ADD CONSTRAINT "bio_pages_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;