import { readFile } from "node:fs/promises";
import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to apply product merchant migration");
}

const client = postgres(databaseUrl, { max: 1 });
try {
  const filename = "0020_product_merchant_id.sql";
  const migrationUrl = new URL(`../../drizzle/${filename}`, import.meta.url);
  const migration = await readFile(migrationUrl, "utf8");
  await client.unsafe(migration);
  console.info(`[db] ${filename} applied`);
} finally {
  await client.end();
}
