import { readFile } from "node:fs/promises";
import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to apply Web Push migrations");
}

const client = postgres(databaseUrl, { max: 1 });
try {
  const filename = "0017_web_push_subscriptions.sql";
  const migrationUrl = new URL(`../../drizzle/${filename}`, import.meta.url);
  const contents = await readFile(migrationUrl, "utf8");
  await client.unsafe(contents);
  console.info(`[db] ${filename} applied`);
} finally {
  await client.end();
}
