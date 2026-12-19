import { readFile } from "node:fs/promises";
import postgres from "postgres";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to apply product image column migration");
}

const client = postgres(databaseUrl, { max: 1 });
try {
  const filename = "0019_product_image_columns.sql";
  const migrationUrl = new URL(`../../drizzle/${filename}`, import.meta.url);
  const migration = await readFile(migrationUrl, "utf8");
  await client.unsafe(migration);
  console.info(`[db] ${filename} applied`);
} finally {
  await client.end();
}
