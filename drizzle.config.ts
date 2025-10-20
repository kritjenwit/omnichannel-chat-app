import { defineConfig } from "drizzle-kit";
import { env } from "./src/configs";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema",
  out: "./drizzle",
  dbCredentials: {
    url: env.dbUrl,
  },
  migrations: {
    schema: "public",
  }
});
