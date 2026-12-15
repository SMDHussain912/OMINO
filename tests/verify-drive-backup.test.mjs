import test from "node:test";
import assert from "node:assert/strict";
import { assertBackupFresh, isEncryptedBackup, selectLatestBackup } from "../scripts/verify-drive-backup.mjs";

const now = new Date("2026-12-16T12:00:00.000Z");
function file(id, ageHours, overrides = {}) {
  return {
    id,
    name: `omino-db-${id}.dump.omino.enc`,
    size: "2048",
    md5Checksum: "0123456789abcdef0123456789abcdef",
    createdTime: new Date(now.getTime() - ageHours * 3600000).toISOString(),
    parents: ["folder-1"],
    trashed: false,
    ...overrides,
  };
}

test("selects newest valid encrypted backup in the configured folder", () => {
  const latest = file("latest", 1);
  const result = selectLatestBackup([
    file("older", 12),
    latest,
    file("wrong-folder", 0, { parents: ["other"] }),
    file("unrelated", 0, { name: "orders.csv" }),
  ], "folder-1");
  assert.equal(result.id, "latest");
});

test("rejects invalid, trashed, empty, and malformed backup metadata", () => {
  assert.equal(isEncryptedBackup(file("ok", 1), "folder-1"), true);
  assert.equal(isEncryptedBackup(file("trash", 1, { trashed: true }), "folder-1"), false);
  assert.equal(isEncryptedBackup(file("empty", 1, { size: "0" }), "folder-1"), false);
  assert.equal(isEncryptedBackup(file("bad-date", 1, { createdTime: "bad" }), "folder-1"), false);
});

test("fails when no valid backup exists or the newest backup is stale", () => {
  assert.throws(() => assertBackupFresh(null, { now }), /No valid encrypted/);
  assert.throws(() => assertBackupFresh(file("old", 40), { now, maxAgeHours: 36 }), /stale/);
});

test("accepts a fresh backup and rejects future timestamps or invalid thresholds", () => {
  assert.equal(assertBackupFresh(file("fresh", 3), { now, maxAgeHours: 36 }), 3 * 3600000);
  assert.throws(() => assertBackupFresh(file("future", -1), { now }), /future/);
  assert.throws(() => assertBackupFresh(file("fresh", 1), { now, maxAgeHours: 0 }), /positive number/);
});
