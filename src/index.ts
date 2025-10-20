import { Hono, type Context } from "hono";
import { env } from "./configs";
import { cors } from "hono/cors";
import { date } from "./utils";
import { serveStatic, upgradeWebSocket, websocket } from "hono/bun";
import { wsRoute } from "./websocket";
import path from "path";
import { webhook } from "./routes/v1/webhook";
import { messages } from "./routes/v1/messages";
import { config } from "./routes/v1/configs";
import { fileURLToPath } from "url";
import { readFile } from "fs/promises";

import htmlContent from "../public/index.html" with { type: "text" };

const app = new Hono();

// // load the static index file once (fast for simple templates)
// const indexHtmlPath = path.join(__dirname, "../public/index.html");
// let indexHtml = await readFile(indexHtmlPath, "utf-8");

// /**
//  * Simple server-side render helper — interpolate a title
//  * (very small, safe templating for illustration)
//  */
// function renderTemplate(html: string, replacements = {}) {
//   return html.replace(/\{\{(\w+)\}\}/g, (_, key) => {
//     return String(replacements[key] ?? "");
//   });
// }


app.use("*", cors());

app.use(
  "/public/*",
  serveStatic({
    root: path.join(import.meta.dir, "../"),
    onNotFound: (path: string, c: Context) => {
      console.log(`${path} is not found, you access ${c.req.path}`);
    },
    onFound: (path: string, c: Context) => {
      console.log(`Serving static file: ${path}, you access ${c.req.path}`);
      c.header("Cache-Control", `public, immutable, max-age=31536000`);
    },
  })
);

/**
 * Simple server-side render helper — interpolate a title
 * (very small, safe templating for illustration)
 */
function renderTemplate(html: string, replacements = {} as {[key: string]: string}) {
  return html.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    return String(replacements[key] ?? "");
  });
}


app.get('/', (c) => {
  const content = htmlContent as never as string;
  const body = renderTemplate(content, {
    apiUrl: env.apiUrl(),
    wsUrl: env.wsUrl()
  });
  return c.html(body);
});

app.get("/ws", upgradeWebSocket(wsRoute));
app.route("/webhook", webhook);
app.route("/messages", messages);
app.route("/configs", config);

app.notFound((c) => {
  return c.json({
    status: "error",
    timestamp: date.now(),
    code: "NF001",
    message: "Page not Found",
  });
});

export default {
  fetch: app.fetch,
  port: env.port,
  websocket,
};
