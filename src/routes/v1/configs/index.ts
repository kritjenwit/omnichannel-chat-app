import { Hono } from "hono";
import { env } from "../../../configs";
import { date } from "../../../utils";

const config = new Hono();

config.get("/", (c) => {
  const configData = {
    wsUrl: env.wsUrl(),
    apiUrl: env.apiUrl()
  };
  return c.json({
    status: "success",
    timestamp: date.now(),
    message: "ok",
    data: configData,
  });
});


export {config}