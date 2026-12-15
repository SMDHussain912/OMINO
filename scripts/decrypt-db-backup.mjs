import { createDecipheriv } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";

const [inputArg, outputArg] = process.argv.slice(2);
if (!inputArg || !outputArg) {
  console.error("Usage: node scripts/decrypt-db-backup.mjs <backup.enc> <output.dump>");
  process.exit(2);
}
const encodedKey = process.env.OMINO_BACKUP_ENCRYPTION_KEY?.trim();
if (!encodedKey) throw new Error("Set OMINO_BACKUP_ENCRYPTION_KEY in your environment");
const key = Buffer.from(encodedKey, "base64");
if (key.length !== 32) throw new Error("OMINO_BACKUP_ENCRYPTION_KEY must decode to exactly 32 bytes");

const input = await readFile(resolve(inputArg));
const magic = Buffer.from("OMINO-DB-BACKUP-V1\\n");
const minimumLength = magic.length + 12 + 16;
if (input.length <= minimumLength || !input.subarray(0, magic.length).equals(magic)) {
  throw new Error("Invalid or unsupported OMINO backup file");
}
const nonce = input.subarray(magic.length, magic.length + 12);
const tag = input.subarray(input.length - 16);
const ciphertext = input.subarray(magic.length + 12, input.length - 16);
const decipher = createDecipheriv("aes-256-gcm", key, nonce);
decipher.setAuthTag(tag);
const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
const output = resolve(outputArg);
await writeFile(output, plaintext, { mode: 0o600, flag: "wx" });
console.log(`Authenticated backup decrypted to ${basename(output)}. Restore only after checking the target database.`);
