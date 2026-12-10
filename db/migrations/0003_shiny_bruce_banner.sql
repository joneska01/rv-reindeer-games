ALTER TABLE "years" DROP CONSTRAINT "years_year_unique";--> statement-breakpoint
ALTER TABLE "years" ADD COLUMN "name" text;--> statement-breakpoint
UPDATE "years" SET "name" = 'Reindeer Games ' || "year";--> statement-breakpoint
ALTER TABLE "years" ALTER COLUMN "name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "years" ADD COLUMN "theme" text DEFAULT 'christmas-after-hours' NOT NULL;