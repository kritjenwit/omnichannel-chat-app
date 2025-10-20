import { Hono } from "hono";
import { db } from "../../../db";
import { eq, sql, SQL } from "drizzle-orm";
import { messages as messagesSchemas, conversations, contacts } from "../../../db/schema/chats";
import { validator } from "hono/validator";
import { sendMessageEvent } from "./validator";
import type { SendMessageEvent } from "./validator";
import { date } from "../../../utils";
import axios from "axios";
import { env } from "../../../configs";

const messages = new Hono();

export type ChatItem = {
  id: string;
  direction: string | null;
  content: string | null;
  timestamp: string;
  status: string | null;
  attachment: null | unknown;
};

export type ChatHistory = Record<string, ChatItem[]>;

export const getChatHistory = async (chatId?: number): Promise<ChatHistory> => {
  const sqlChunks: SQL[] = [];
  sqlChunks.push(sql`select
    t1.uuid msg_uuid,
    t2.uuid conv_uuid,
    t1.direction,
    t1.content,
    t1.sent_at,
    t1.status
  from messages t1
  inner join conversations t2 on t1.conversation_id = t2.id `);

  if (chatId) {
    // When a conversation id is provided, limit results to that conversation
    sqlChunks.push(sql`where t1.id = ${chatId}`);
  }
  sqlChunks.push(sql`order by t1.id asc`);

  const finalSql: SQL = sql.join(sqlChunks, sql.raw(" "));
  const results: Array<Record<string, unknown>> = await db.execute(finalSql);

  if (results.length === 0) {
    return {};
  }

  // Convert array to grouped object
  const funcResult = results.reduce<ChatHistory>((acc, item) => {
    const key = String(item.conv_uuid ?? ""); // use conv_uuid as key

    // If key doesn't exist yet, create an empty array
    if (!acc[key]) {
      acc[key] = [];
    }

    const sentAtRaw = item.sent_at ? String(item.sent_at) : undefined;
    const data: ChatItem = {
      id: String(item.msg_uuid ?? ""),
      direction: item.direction as string | null,
      content: item.content as string | null,
      // keep a human friendly time but also ensure timestamp is stable ISO elsewhere
      timestamp: sentAtRaw
        ? new Date(sentAtRaw).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
        : "",
      status: item.status as string | null,
      attachment: null,
    };

    // Push the item into the respective array
    acc[key].push(data);

    return acc;
  }, {});

  return funcResult;
};

messages.get("/conversations/history", async (c) => {
  const results: Array<Record<string, unknown>> = await db.execute(sql`select
    t1.uuid,
    t3.display_name,
    t2.plaform platform_key,
    'Line' platform,
    t3.profile_picture_url,
    '' avatar_color,
    t4.sent_at last_message_at,
    t4.content last_message,
    0 unread_count
  from conversations t1
  inner join channels t2 on t1.channel_id = t2.id
  inner join contacts t3 on t1.contact_id = t3.id
  left join (
    select t1.id, t1.conversation_id, t1.sent_at, t1.content
    from messages t1
    where id in (
      select max(t1.id) max_id
      from messages t1
      group by t1.conversation_id
    )
  ) t4 on t1.id = t4.conversation_id`);

  if (results.length === 0) {
    return c.json([]);
  }

  const responses: Array<Record<string, unknown>> = [];
  for (const item of results) {
    const response = {
      id: String(item.uuid ?? ""),
      name: String(item.display_name ?? ""),
      platform: String(item.platform ?? ""),
      platformKey: String(item.platform_key ?? ""),
      avatar: String(item.profile_picture_url ?? ""),
      avatarColor: "bg-green-500",
      lastMessage: String(item.last_message ?? ""),
      timestamp: new Date(String(item.last_message_at ?? "")).toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      }),
      unreadCount: 0,
    };
    responses.push(response);
  }
  return c.json(responses);
});

messages.get("/chats/history", async (c) => {
  const chatsHistory = await getChatHistory();
  return c.json(chatsHistory);
});

messages.post(
  "/chats/send",
  validator("json", (value, c) => {
    const parsed = sendMessageEvent.safeParse(value);
    if (!parsed.success) {
      return c.json(
        {
          status: "error",
          timestamp: date.now(),
          message: "Validation failed",
        },
        400
      );
    }

    return parsed.data;
  }),
  async (c) => {
    const { message, source, target } = c.req.valid("json") as SendMessageEvent;

    const existingConversation = await db.select({ id: conversations.id, contactId: conversations.contact_id }).from(conversations).where(eq(conversations.uuid, target.conversationId));
    if (!existingConversation || existingConversation.length <= 0 || !existingConversation[0] || !existingConversation[0].id) {
      return c.json(
        {
          status: "error",
          timestamp: date.now(),
          message: "Conversation not found",
        },
        404
      );
    }

    const insertedResult = await db
      .insert(messagesSchemas)
      .values({
        uuid: Bun.randomUUIDv7(),
        conversation_id: existingConversation[0].id,
        platform_message_id: Bun.randomUUIDv7(),
        direction: "outgoing",
        content: message.text,
      })
      .returning({ insertedId: messagesSchemas.id });

    if (!insertedResult || insertedResult.length <= 0 || !insertedResult[0] || !insertedResult[0].insertedId) {
      return c.json(
        {
          status: "error",
          timestamp: date.now(),
          message: "Message not found",
        },
        404
      );
    }

    // Return the full conversation history for the conversation we just wrote to
    const results = await getChatHistory(insertedResult[0].insertedId as number);

    // Get Contact ID
    const existingContacts = await db.select({ platform_contact_id: contacts.platform_contact_id }).from(contacts).where(eq(contacts.id, existingConversation[0].contactId));
    const lineUrl = env.lineAPIUrl + "/v2/bot/message/push";
    try {
      if (!existingContacts || existingContacts.length === 0 || !existingContacts[0]?.platform_contact_id) {
        throw new Error("Contact platform id not found");
      }

      await axios.post(
        lineUrl,
        {
          to: existingContacts[0].platform_contact_id,
          messages: [
            {
              type: "text",
              text: message.text,
            },
          ],
        },
        {
          headers: {
            Authorization: `Bearer ${env.lineAccessToken}`,
            "Content-Type": "application/json",
          },
          timeout: 5000,
        }
      );
    } catch (err) {
      // Log the error server-side and return a 502 to indicate external service failure
      // Avoid leaking tokens/details to the client
      console.error("LINE API send error:", String(err));
      return c.json(
        {
          status: "error",
          timestamp: date.now(),
          message: "Failed to deliver message to external provider",
        },
        502
      );
    }

    return c.json({
      status: "success",
      timestamp: date.now(),
      message: "ok",
      data: results,
    });
  }
);

export { messages };
