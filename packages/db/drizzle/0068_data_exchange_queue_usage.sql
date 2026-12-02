CREATE TABLE "data_exchange_queue_usage" (
	"day" date PRIMARY KEY NOT NULL,
	"messages" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_data_exchange_queue_usage_messages" CHECK ("data_exchange_queue_usage"."messages" >= 0)
);
