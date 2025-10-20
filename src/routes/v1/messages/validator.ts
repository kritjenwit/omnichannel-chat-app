import * as z from "zod";

export const sendMessageEvent = z.object({
  message: z.object({
    type: z.string(),
    text: z.string(),
  }),
  source: z.object({
    userId: z.string(),
  }),
  target: z.object({
    conversationId: z.string(),
  }),
});

export type SendMessageEvent = z.infer<typeof sendMessageEvent>;
