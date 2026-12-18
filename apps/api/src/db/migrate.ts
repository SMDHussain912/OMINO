import { readFile } from "node:fs/promises";
import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to apply database migrations");
}

const client = postgres(databaseUrl, { max: 1 });
try {
  const migrationUrl = new URL("../../drizzle/0013_merchants_and_stockless_catalog.sql", import.meta.url);
  const migration = await readFile(migrationUrl, "utf8");
  await client.unsafe(migration);
  console.info("[db] Merchant migration applied");
} finally {
  await client.end();
}
