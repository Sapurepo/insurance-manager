CREATE TABLE "uw_packs" (
	"id" serial PRIMARY KEY NOT NULL,
	"month" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"product_count" integer NOT NULL,
	"body" jsonb NOT NULL,
	"uploaded_by" text NOT NULL,
	"uploaded_at" timestamp with time zone NOT NULL
);
