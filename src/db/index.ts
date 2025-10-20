import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "../configs";
import * as chatsSchemas from "./schema/chats";

export const client = postgres(env.dbUrl, { prepare: false });
export const db = drizzle({ client, schema: { ...chatsSchemas } });
