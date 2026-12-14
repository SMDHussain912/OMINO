import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL ?? "postgres://omino@127.0.0.1:54329/omino";

export const sql = postgres(url, { max: 10 });
export const db = drizzle(sql, { schema });
