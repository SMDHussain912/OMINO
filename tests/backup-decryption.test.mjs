import test from "node:test";
import assert from "node:assert/strict";
import { createCipheriv, randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const scriptPath = fileURLToPath(new URL("../scripts/decrypt-db-backup.mjs", import.meta.url));
const magic = Buffer.from("OMINO-DB-BACKUP-V1\n");

function makeBackup(plaintext, key) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return Buffer.concat([magic, nonce, ciphertext, cipher.getAuthTag()]);
}

async function withTempDir(run) {
  const directory = await mkdtemp(join(tmpdir(), "omino-backup-test-"));
  try {
    await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function decrypt(input, output, encodedKey) {
  return spawnSync(process.execPath, [scriptPath, input, output], {
    encoding: "utf8",
    env: { ...process.env, OMINO_BACKUP_ENCRYPTION_KEY: encodedKey },
  });
}

test("decrypts a valid authenticated backup", async () => {
  await withTempDir(async (directory) => {
    const key = randomBytes(32);
    const plaintext = Buffer.from("OMINO backup round-trip test data");
    const input = join(directory, "backup.enc");
    const output = join(directory, "restore.dump");
    await writeFile(input, makeBackup(plaintext, key));

    const result = decrypt(input, output, key.toString("base64"));
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(await readFile(output), plaintext);
  });
});

test("rejects a backup with a modified authentication tag", async () => {
  await withTempDir(async (directory) => {
    const key = randomBytes(32);
    const backup = makeBackup(Buffer.from("tamper detection"), key);
    backup[backup.length - 1] ^= 0xff;
    const input = join(directory, "tampered.enc");
    const output = join(directory, "must-not-exist.dump");
    await writeFile(input, backup);

    const result = decrypt(input, output, key.toString("base64"));
    assert.notEqual(result.status, 0);
    await assert.rejects(readFile(output), { code: "ENOENT" });
  });
});

test("refuses to overwrite an existing restore file", async () => {
  await withTempDir(async (directory) => {
    const key = randomBytes(32);
    const input = join(directory, "backup.enc");
    const output = join(directory, "existing.dump");
    const original = Buffer.from("keep this file unchanged");
    await writeFile(input, makeBackup(Buffer.from("new restore data"), key));
    await writeFile(output, original);

    const result = decrypt(input, output, key.toString("base64"));
    assert.notEqual(result.status, 0);
    assert.deepEqual(await readFile(output), original);
  });
});
