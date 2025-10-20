import { Hono } from "hono";
import { validator } from "hono/validator";
import { lineWebhookSchemas } from "./validator";
import { date } from "../../../utils";
import { db } from "../../../db";
import {
  channels,
  contacts,
  conversations,
  messages,
} from "../../../db/schema/chats";
import { and, eq } from "drizzle-orm";
import axios from "axios";
import { env } from "../../../configs";
import { getChatHistory } from "../messages";
import { bus } from "../../../websocket";

const webhook = new Hono();

webhook.post(
  "/line",
  validator("json", (value, c) => {
    const parsed = lineWebhookSchemas.safeParse(value);
    if (!parsed.success) {
      return c.json(
        {
          status: "error",
          timestamp: date.now(),
          message: "Validation failed",
        },
        400,
      );
    }

    return parsed.data;
  }),
  async (c) => {
    const { destination, events } = c.req.valid("json");
    let responseData: any;
    if (!events || events?.length === 0) {
      return c.json(
        {
          status: "success",
          timestamp: date.now(),
          message: "ok",
        },
        400,
      );
    }

    if (events[0]?.type === "message") {
      // Handle Message Event
      const existingChannels = await db
        .select({ id: channels.id })
        .from(channels)
        .where(eq(channels.id, 1));
      if (existingChannels.length <= 0) {
        return c.json(
          {
            status: "error",
            timestamp: date.now(),
            message: "Channel not found",
          },
          404,
        );
      }

      const existingContacts = await db
        .select({ id: contacts.id })
        .from(contacts)
        .where(eq(contacts.platform_contact_id, events[0].source.userId));
      let contactId: number;
      if (existingContacts.length <= 0) {
        // Fetch Line Profile
        const lineGetProfileResponse = await axios.get(
          `${env.lineAPIUrl}/v2/bot/profile/${events[0].source.userId}`,
          {
            headers: {
              Authorization: "Bearer " + env.lineAccessToken,
            },
            method: "fetch",
          },
        );

        console.log();

        // // Create new User
        const insertedContact = await db
          .insert(contacts)
          .values({
            uuid: Bun.randomUUIDv7(),
            channel_id: 1,
            platform_contact_id: events[0].source.userId,
            display_name: lineGetProfileResponse.data.displayName,
            profile_picture_url: lineGetProfileResponse.data.pictureUrl,
            platform_specific_data: lineGetProfileResponse.data,
          })
          .returning({ insertedId: contacts.id });
        contactId = insertedContact[0]?.insertedId!;
      } else {
        contactId = existingContacts[0]!.id;
      }

      const existingConversation = await db
        .select({ id: conversations.id })
        .from(conversations)
        .where(
          and(
            eq(conversations.channel_id, 1),
            eq(conversations.contact_id, contactId),
          ),
        );
      let conversationId: number;
      if (existingConversation.length <= 0) {
        // Insert new Conversation
        const insertedConversation = await db
          .insert(conversations)
          .values({
            uuid: Bun.randomUUIDv7(),
            channel_id: 1,
            contact_id: contactId,
          })
          .returning({ conversationId: conversations.id });
        conversationId = insertedConversation[0]?.conversationId!;
      } else {
        conversationId = existingConversation[0]!.id;
      }

      const insertedMessageId = await db
        .insert(messages)
        .values({
          uuid: Bun.randomUUIDv7(),
          conversation_id: conversationId,
          platform_message_id: events[0].message.id,
          direction: "incoming",
          content: events[0].message.text,
          sent_at: new Date(),
        })
        .returning({ messageId: messages.id });

      responseData = await getChatHistory(insertedMessageId[0]?.messageId);

      // Send Websocket Event
      bus.broadcast(
        bus.all,
        "sv.message.send",
        { data: responseData },
        {
          excludeSelf: false,
        },
      );
      return c.json({
        msg: "Success",
      });
    }

    return c.json({
      status: "success",
      timestamp: date.now(),
      message: "ok",
      data: responseData,
    });
  },
);

export { webhook };
