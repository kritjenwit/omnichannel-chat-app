import { pgTable, serial, varchar, integer, index, pgEnum, boolean, jsonb, text, timestamp } from "drizzle-orm/pg-core";
import { timestamps } from "./column.helper";

export const platformEnum = pgEnum("platform_enum", ["line", "facebook", "instagram", "whatsapp"]);
export const messageDirectionEnum = pgEnum("message_direction_enum", ["incoming", "outgoing"]);
export const messageStatusEnum = pgEnum("message_status_enum", ["pending", "sent", "delivered", "read", "failed"]);
export const attachmentTypeEnum = pgEnum("attachment_type_enum", ["image", "audio", "video", "file", "sticker"]);

export const channels = pgTable("channels", {
  id: serial("id").primaryKey(),
  uuid: varchar("uuid", { length: 36 }).notNull().unique(),
  plaform: platformEnum(),
  platform_channel_id: varchar("platform_channel_id", { length: 255 }).unique(),
  name: varchar("name", { length: 255 }).unique(),
  config: jsonb("config"),
  is_active: boolean("is_active"),
});

export const contacts = pgTable("contacts", {
  id: serial("id").primaryKey(),
  uuid: varchar("uuid", { length: 36 }).notNull().unique(),
  channel_id: integer("channel_id")
    .notNull()
    .references(() => channels.id),
  platform_contact_id: varchar("platform_contact_id", { length: 255 }),
  display_name: varchar("display_name", { length: 255 }),
  profile_picture_url: text("profile_picture_url"),
  platform_specific_data: jsonb("platform_specific_data"),
  ...timestamps,
});

export const conversations = pgTable("conversations", {
  id: serial("id").primaryKey(),
  uuid: varchar("uuid", { length: 36 }).notNull().unique(),
  channel_id: integer("channel_id")
    .notNull()
    .references(() => channels.id),
  contact_id: integer("contact_id")
    .notNull()
    .references(() => contacts.id),
  last_message_at: timestamp("last_message_at"),
  ...timestamps,
});

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  uuid: varchar("uuid", { length: 36 }).notNull().unique(),
  conversation_id: integer("conversation_id")
    .notNull()
    .references(() => conversations.id),
  platform_message_id: varchar("platform_message_id", { length: 255 }),
  direction: messageDirectionEnum(),
  content_type: attachmentTypeEnum().default("file"),
  content: text("content"),
  status: messageStatusEnum().default("pending"),
  sent_at: timestamp("sent_at").defaultNow(),
  ...timestamps,
});
