import { createCipheriv, randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const run = promisify(execFile);
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required for the restore drill");

const suffix = `${process.pid}_${randomBytes(4).toString("hex")}`;
const sourceName = `omino_backup_src_${suffix}`;
const targetName = `omino_backup_dst_${suffix}`;

function databaseUrlFor(name) {
  const url = new URL(databaseUrl);
  url.pathname = `/${name}`;
  return url.toString();
}

async function createDatabase(name) {
  await run("psql", ["--set", "ON_ERROR_STOP=1", "--command", `CREATE DATABASE "${name}"`, databaseUrl]);
}

async function dropDatabase(name) {
  await run("psql", ["--set", "ON_ERROR_STOP=1", "--command", `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`, databaseUrl]);
}

async function main() {
  const directory = await mkdtemp(join(tmpdir(), "omino-restore-drill-"));
  const sourceUrl = databaseUrlFor(sourceName);
  const targetUrl = databaseUrlFor(targetName);
  const key = randomBytes(32);
  const encodedKey = key.toString("base64");
  const dumpPath = join(directory, "source.dump");
  const encryptedPath = join(directory, "source.dump.omino.enc");
  const restoredPath = join(directory, "restored.dump");

  try {
    await createDatabase(sourceName);
    await createDatabase(targetName);

    await run("psql", [
      "--dbname", sourceUrl,
      "--set", "ON_ERROR_STOP=1",
      "--command",
      "CREATE TABLE backup_drill_records (id integer PRIMARY KEY, label text NOT NULL); INSERT INTO backup_drill_records VALUES (1, 'OMINO restore drill'), (2, 'authenticated backup ✓');",
    ]);

    await run("pg_dump", [
      "--dbname", sourceUrl,
      "--format=custom",
      "--no-owner",
      "--no-privileges",
      "--file", dumpPath,
    ]);

    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, nonce);
    const plaintext = await readFile(dumpPath);
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    await writeFile(encryptedPath, Buffer.concat([
      Buffer.from("OMINO-DB-BACKUP-V1\n"),
      nonce,
      ciphertext,
      cipher.getAuthTag(),
    ]));

    const decryptResult = spawnSync(process.execPath, [
      "scripts/decrypt-db-backup.mjs",
      encryptedPath,
      restoredPath,
    ], {
      encoding: "utf8",
      env: { ...process.env, OMINO_BACKUP_ENCRYPTION_KEY: encodedKey },
    });
    if (decryptResult.status !== 0) {
      throw new Error(`Backup decryption failed: ${decryptResult.stderr || decryptResult.stdout}`);
    }

    await run("pg_restore", [
      "--dbname", targetUrl,
      "--no-owner",
      "--no-privileges",
      restoredPath,
    ]);

    const { stdout } = await run("psql", [
      "--dbname", targetUrl,
      "--tuples-only",
      "--no-align",
      "--set", "ON_ERROR_STOP=1",
      "--command", "SELECT id || ':' || label FROM backup_drill_records ORDER BY id",
    ]);
    const actual = stdout.trim().split("\n");
    const expected = ["1:OMINO restore drill", "2:authenticated backup ✓"];
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error(`Restored data did not match. Expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
    }

    console.log("PostgreSQL restore drill passed: encrypted dump decrypted, restored into a separate database, and sample rows verified.");
  } finally {
    await Promise.allSettled([dropDatabase(targetName), dropDatabase(sourceName)]);
    await rm(directory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error("OMINO restore drill failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
