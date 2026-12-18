import { readFile } from "node:fs/promises";
import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to apply database migrations");
}

const client = postgres(databaseUrl, { max: 1 });
try {
  const filename = "0013_merchants_and_stockless_catalog.sql";
  const migrationUrl = new URL(`../../drizzle/${filename}`, import.meta.url);
  const migration = await readFile(migrationUrl, "utf8");
  await client.unsafe(migration);
  console.info(`[db] ${filename} applied`);
  for (const nextFilename of ["0014_custom_request_chat_media.sql", "0015_rider_availability.sql"]) {
    const nextUrl = new URL(`../../drizzle/${nextFilename}`, import.meta.url);
    const nextMigration = await readFile(nextUrl, "utf8");
    await client.unsafe(nextMigration);
    console.info(`[db] ${nextFilename} applied`);
  }
} finally {
  await client.end();
}
