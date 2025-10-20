import * as z from "zod";

const messageEvent = z.object({
  type: z.string(),
  message: z.object({
    type: z.string(),
    id: z.string(),
    text: z.string(),
  }),
  source: z.object({
    type: z.string(),
    userId: z.string(),
  })
});

export const lineWebhookSchemas = z.object({
  destination: z.string(),
  events: z.array(messageEvent).optional(),
});
