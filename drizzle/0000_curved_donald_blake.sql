CREATE TYPE "public"."attachment_type_enum" AS ENUM('image', 'audio', 'video', 'file', 'sticker');--> statement-breakpoint
CREATE TYPE "public"."message_direction_enum" AS ENUM('incoming', 'outgoing');--> statement-breakpoint
CREATE TYPE "public"."message_status_enum" AS ENUM('pending', 'sent', 'delivered', 'read', 'failed');--> statement-breakpoint
CREATE TYPE "public"."platform_enum" AS ENUM('line', 'facebook', 'instagram', 'whatsapp');--> statement-breakpoint
CREATE TABLE "channels" (
	"id" serial PRIMARY KEY NOT NULL,
	"uuid" varchar(36) NOT NULL,
	"plaform" "platform_enum",
	"platform_channel_id" varchar(255),
	"name" varchar(255),
	"config" jsonb,
	"is_active" boolean,
	CONSTRAINT "channels_uuid_unique" UNIQUE("uuid"),
	CONSTRAINT "channels_platform_channel_id_unique" UNIQUE("platform_channel_id"),
	CONSTRAINT "channels_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "contacts" (
	"id" serial PRIMARY KEY NOT NULL,
	"uuid" varchar(36) NOT NULL,
	"channel_id" integer NOT NULL,
	"platform_contact_id" varchar(255),
	"display_name" varchar(255),
	"profile_picture_url" text,
	"platform_specific_data" jsonb,
	"updated_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	CONSTRAINT "contacts_uuid_unique" UNIQUE("uuid")
);
--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" serial PRIMARY KEY NOT NULL,
	"uuid" varchar(36) NOT NULL,
	"channel_id" integer NOT NULL,
	"contact_id" integer NOT NULL,
	"last_message_at" timestamp,
	"updated_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	CONSTRAINT "conversations_uuid_unique" UNIQUE("uuid")
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"uuid" varchar(36) NOT NULL,
	"conversation_id" integer NOT NULL,
	"platform_message_id" varchar(255),
	"direction" "message_direction_enum",
	"content_type" "attachment_type_enum" DEFAULT 'file',
	"content" text,
	"status" "message_status_enum" DEFAULT 'pending',
	"sent_at" timestamp DEFAULT now(),
	"updated_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	CONSTRAINT "messages_uuid_unique" UNIQUE("uuid")
);
--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_channel_id_channels_id_fk" FOREIGN KEY ("channel_id") REFERENCES "public"."channels"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_channel_id_channels_id_fk" FOREIGN KEY ("channel_id") REFERENCES "public"."channels"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE no action ON UPDATE no action;