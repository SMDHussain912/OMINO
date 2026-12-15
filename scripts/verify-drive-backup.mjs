import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { spawnSync } from "node:child_process";

const BACKUP_PREFIX = "omino-db-";
const BACKUP_SUFFIX = ".dump.omino.enc";
const DEFAULT_MAX_AGE_HOURS = 36;

export function isEncryptedBackup(file, folderId) {
  return typeof file?.id === "string" &&
    typeof file?.name === "string" &&
    file.name.startsWith(BACKUP_PREFIX) &&
    file.name.endsWith(BACKUP_SUFFIX) &&
    file.trashed === false &&
    Array.isArray(file.parents) &&
    file.parents.includes(folderId) &&
    Number(file.size) > 0 &&
    typeof file.md5Checksum === "string" &&
    !Number.isNaN(Date.parse(file.createdTime));
}

export function selectLatestBackup(files, folderId) {
  return files
    .filter((file) => isEncryptedBackup(file, folderId))
    .sort((a, b) => Date.parse(b.createdTime) - Date.parse(a.createdTime))[0] ?? null;
}

export function assertBackupFresh(file, {
  now = new Date(),
  maxAgeHours = DEFAULT_MAX_AGE_HOURS,
} = {}) {
  if (!Number.isFinite(maxAgeHours) || maxAgeHours <= 0) {
    throw new Error("maxAgeHours must be a positive number");
  }
  if (!file) throw new Error("No valid encrypted OMINO backup exists in the configured Drive folder");
  const ageMs = now.getTime() - Date.parse(file.createdTime);
  if (ageMs < 0) throw new Error("Latest backup has a future creation timestamp");
  if (ageMs > maxAgeHours * 60 * 60 * 1000) {
    throw new Error(`Latest OMINO backup is stale: ${(ageMs / 3600000).toFixed(1)} hours old (limit ${maxAgeHours})`);
  }
  return ageMs;
}

async function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

async function getDriveToken() {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: await required("GOOGLE_DRIVE_CLIENT_ID"),
      client_secret: await required("GOOGLE_DRIVE_CLIENT_SECRET"),
      refresh_token: await required("GOOGLE_DRIVE_REFRESH_TOKEN"),
      grant_type: "refresh_token",
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description ?? "Google Drive token refresh failed");
  }
  return payload.access_token;
}

async function listBackups(folderId, token) {
  const files = [];
  let pageToken;
  do {
    const url = new URL("https://www.googleapis.com/drive/v3/files");
    url.searchParams.set("q", `'${folderId.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}' in parents and trashed = false`);
    url.searchParams.set("pageSize", "1000");
    url.searchParams.set("orderBy", "createdTime desc");
    url.searchParams.set("fields", "nextPageToken,files(id,name,size,md5Checksum,createdTime,parents,trashed)");
    url.searchParams.set("supportsAllDrives", "true");
    url.searchParams.set("includeItemsFromAllDrives", "true");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error?.message ?? "Google Drive backup listing failed");
    files.push(...(payload.files ?? []));
    pageToken = payload.nextPageToken;
  } while (pageToken);
  return files;
}

async function downloadBackup(file, token, destination) {
  const url = new URL(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}`);
  url.searchParams.set("alt", "media");
  url.searchParams.set("supportsAllDrives", "true");
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok || !response.body) {
    const detail = await response.text().catch(() => "");
    throw new Error(detail || `Google Drive download failed with HTTP ${response.status}`);
  }
  const hash = createHash("md5");
  let bytes = 0;
  const meter = new Readable({
    read() {},
  });
  const hashing = async function* () {
    for await (const chunk of Readable.fromWeb(response.body)) {
      bytes += chunk.length;
      hash.update(chunk);
      yield chunk;
    }
  };
  await pipeline(Readable.from(hashing()), createWriteStream(destination, { mode: 0o600, flags: "wx" }));
  const actualMd5 = hash.digest("hex");
  if (bytes !== Number(file.size)) throw new Error("Downloaded backup size does not match Google Drive metadata");
  if (actualMd5.toLowerCase() !== file.md5Checksum.toLowerCase()) {
    throw new Error("Downloaded backup MD5 does not match Google Drive metadata");
  }
  return bytes;
}

async function main() {
  const folderId = await required("GOOGLE_DRIVE_BACKUP_FOLDER_ID");
  const maxAgeHours = Number(process.env.OMINO_BACKUP_MAX_AGE_HOURS ?? DEFAULT_MAX_AGE_HOURS);
  const token = await getDriveToken();
  const files = await listBackups(folderId, token);
  const latest = selectLatestBackup(files, folderId);
  const ageMs = assertBackupFresh(latest, { maxAgeHours });
  const directory = await mkdtemp(join(tmpdir(), "omino-backup-verify-"));
  const encryptedPath = join(directory, "latest.dump.omino.enc");
  const dumpPath = join(directory, "latest.dump");
  try {
    console.log(`Latest backup: ${latest.name} | ${(ageMs / 3600000).toFixed(1)} hours old | ${latest.size} bytes`);
    const bytes = await downloadBackup(latest, token, encryptedPath);
    const decrypt = spawnSync(process.execPath, [
      "scripts/decrypt-db-backup.mjs",
      encryptedPath,
      dumpPath,
    ], {
      encoding: "utf8",
      env: { ...process.env, OMINO_BACKUP_ENCRYPTION_KEY: await required("OMINO_BACKUP_ENCRYPTION_KEY") },
    });
    if (decrypt.status !== 0) {
      throw new Error(`Backup authentication/decryption failed: ${decrypt.stderr || decrypt.stdout}`);
    }
    const restoreList = spawnSync(process.env.PG_RESTORE_BIN ?? "pg_restore", ["--list", dumpPath], {
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
    });
    if (restoreList.status !== 0 || !restoreList.stdout.includes("TABLE DATA")) {
      throw new Error(`Decrypted file is not a readable PostgreSQL custom dump: ${restoreList.stderr || restoreList.stdout}`);
    }
    console.log(`BACKUP HEALTH CHECK PASSED: Drive download integrity, AES-256-GCM authentication, and PostgreSQL archive listing verified (${bytes} encrypted bytes). No database was modified.`);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    console.error("OMINO Drive backup verification failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
