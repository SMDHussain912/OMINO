import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const DAY_MS = 24 * 60 * 60 * 1000;
const BACKUP_PREFIX = "omino-db-";
const BACKUP_SUFFIX = ".dump.omino.enc";

export function isOminoBackup(file) {
  return typeof file?.id === "string" &&
    typeof file?.name === "string" &&
    file.name.startsWith(BACKUP_PREFIX) &&
    file.name.endsWith(BACKUP_SUFFIX) &&
    file.trashed === false &&
    Array.isArray(file.parents);
}

export function selectRetentionCandidates(files, {
  now = new Date(),
  retentionDays = 30,
  minimumKeep = 7,
} = {}) {
  if (!Number.isInteger(retentionDays) || retentionDays < 1) {
    throw new Error("retentionDays must be a positive integer");
  }
  if (!Number.isInteger(minimumKeep) || minimumKeep < 1) {
    throw new Error("minimumKeep must be a positive integer");
  }
  const valid = files
    .filter(isOminoBackup)
    .map((file) => ({ ...file, createdAt: new Date(file.createdTime) }))
    .filter((file) => !Number.isNaN(file.createdAt.getTime()))
    .sort((a, b) => b.createdAt - a.createdAt);
  const protectedIds = new Set(valid.slice(0, minimumKeep).map((file) => file.id));
  const cutoff = now.getTime() - retentionDays * DAY_MS;
  return valid.filter((file) =>
    !protectedIds.has(file.id) && file.createdAt.getTime() < cutoff
  );
}

async function getDriveToken() {
  const required = (name) => {
    const value = process.env[name]?.trim();
    if (!value) throw new Error(`Missing required environment variable: ${name}`);
    return value;
  };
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

async function listBackups(folderId, token) {
  const files = [];
  let pageToken;
  do {
    const url = new URL("https://www.googleapis.com/drive/v3/files");
    url.searchParams.set("q", `'${folderId.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}' in parents and trashed = false`);
    url.searchParams.set("pageSize", "1000");
    url.searchParams.set("orderBy", "createdTime desc");
    url.searchParams.set("fields", "nextPageToken,files(id,name,mimeType,size,createdTime,parents,trashed)");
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

async function main() {
  const folderId = process.env.GOOGLE_DRIVE_BACKUP_FOLDER_ID?.trim();
  if (!folderId) throw new Error("Missing required environment variable: GOOGLE_DRIVE_BACKUP_FOLDER_ID");
  const retentionDays = Number(process.env.OMINO_BACKUP_RETENTION_DAYS ?? 30);
  const minimumKeep = Number(process.env.OMINO_BACKUP_MINIMUM_KEEP ?? 7);
  const token = await getDriveToken();
  const allFiles = await listBackups(folderId, token);
  const backups = allFiles.filter((file) => isOminoBackup(file) && file.parents.includes(folderId));
  const candidates = selectRetentionCandidates(backups, { retentionDays, minimumKeep });

  console.log(`Found ${backups.length} encrypted OMINO backups in the configured folder.`);
  console.log(`Policy: retain backups newer than ${retentionDays} days and always protect the newest ${minimumKeep} backups.`);
  if (candidates.length === 0) {
    console.log("Dry run: no backups qualify for retention cleanup.");
    return;
  }
  console.log("DRY RUN ONLY — no Drive files were deleted.");
  for (const file of candidates) {
    console.log(`Would delete: ${file.name} | ${file.createdAt.toISOString()} | ${file.id} | ${file.size ?? "unknown"} bytes`);
  }
  console.log(`Dry-run candidate count: ${candidates.length}`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    console.error("OMINO backup retention audit failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
