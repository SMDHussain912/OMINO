import { randomBytes, createCipheriv } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createReadStream, createWriteStream } from "node:fs";
import { appendFile, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const run = promisify(execFile);
const required = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

function encryptionKey() {
  const encoded = required("OMINO_BACKUP_ENCRYPTION_KEY");
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32 || key.toString("base64").replace(/=+$/, "") !== encoded.replace(/=+$/, "")) {
    throw new Error("OMINO_BACKUP_ENCRYPTION_KEY must be a base64-encoded 32-byte key");
  }
  return key;
}

async function getDriveToken() {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: required("GOOGLE_DRIVE_CLIENT_ID"),
      client_secret: required("GOOGLE_DRIVE_CLIENT_SECRET"),
      refresh_token: required("GOOGLE_DRIVE_REFRESH_TOKEN"),
      grant_type: "refresh_token",
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description ?? "Google Drive token refresh failed");
  }
  return payload.access_token;
}

async function main() {
  const databaseUrl = required("OMINO_DATABASE_URL");
  const folderId = required("GOOGLE_DRIVE_BACKUP_FOLDER_ID");
  const key = encryptionKey();
  const tempDir = await mkdtemp(join(tmpdir(), "omino-backup-"));
  const dumpPath = join(tempDir, "database.dump");
  const encryptedPath = join(tempDir, "database.dump.omino.enc");

  try {
    console.log("Creating PostgreSQL custom-format dump...");
    await run("pg_dump", ["--dbname", databaseUrl, "--format=custom", "--no-owner", "--no-privileges", "--file", dumpPath], {
      maxBuffer: 10 * 1024 * 1024,
    });

    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, nonce);
    await writeFile(encryptedPath, Buffer.concat([Buffer.from("OMINO-DB-BACKUP-V1\\n"), nonce]));
    await pipeline(createReadStream(dumpPath), cipher, createWriteStream(encryptedPath, { flags: "a" }));
    await appendFile(encryptedPath, cipher.getAuthTag());

    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const fileName = `omino-db-${timestamp}.dump.omino.enc`;
    const metadata = Buffer.from(JSON.stringify({
      name: fileName,
      mimeType: "application/octet-stream",
      parents: [folderId],
      description: "AES-256-GCM encrypted OMINO PostgreSQL backup",
    }));
    const boundary = `omino_backup_${randomBytes(18).toString("hex")}`;
    const prefix = Buffer.concat([
      Buffer.from(`--${boundary}\\r\\nContent-Type: application/json; charset=UTF-8\\r\\n\\r\\n`),
      metadata,
      Buffer.from(`\\r\\n--${boundary}\\r\\nContent-Type: application/octet-stream\\r\\n\\r\\n`),
    ]);
    const suffix = Buffer.from(`\\r\\n--${boundary}--`);
    const fileSize = (await stat(encryptedPath)).size;
    const body = Readable.from([prefix, createReadStream(encryptedPath), suffix]);
    const token = await getDriveToken();
    const response = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,size",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": `multipart/related; boundary=${boundary}`,
          "Content-Length": String(prefix.length + fileSize + suffix.length),
        },
        // Node's fetch requires duplex for a streamed request body.
        body,
        duplex: "half",
      },
    );
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.id) {
      throw new Error(result.error?.message ?? "Google Drive backup upload failed");
    }
    console.log(`Encrypted backup uploaded: ${result.name} (${result.size} bytes, Drive ID ${result.id})`);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error("OMINO backup failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
