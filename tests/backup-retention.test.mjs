import test from "node:test";
import assert from "node:assert/strict";
import { isOminoBackup, selectRetentionCandidates } from "../scripts/backup-retention-audit.mjs";

const now = new Date("2026-12-16T00:00:00.000Z");
function backup(id, ageDays, overrides = {}) {
  return {
    id,
    name: `omino-db-${id}.dump.omino.enc`,
    createdTime: new Date(now.getTime() - ageDays * 24 * 60 * 60 * 1000).toISOString(),
    parents: ["backup-folder"],
    trashed: false,
    ...overrides,
  };
}

test("selects only old encrypted OMINO backups outside the newest protected set", () => {
  const files = [
    backup("newest", 1),
    backup("second", 40),
    backup("third", 50),
    backup("fourth", 60),
    backup("fifth", 70),
  ];
  assert.deepEqual(
    selectRetentionCandidates(files, { now, retentionDays: 30, minimumKeep: 2 }).map((file) => file.id),
    ["third", "fourth", "fifth"],
  );
});

test("never selects recent files, unrelated files, trashed files, or malformed dates", () => {
  const files = [
    backup("recent", 5),
    backup("unrelated", 90, { name: "customer-export.csv" }),
    backup("trashed", 90, { trashed: true }),
    backup("bad-date", 90, { createdTime: "not-a-date" }),
    backup("no-parent", 90, { parents: undefined }),
  ];
  assert.deepEqual(selectRetentionCandidates(files, { now, retentionDays: 30, minimumKeep: 1 }), []);
});

test("always preserves at least the configured minimum number of backups", () => {
  const files = Array.from({ length: 4 }, (_, index) => backup(`old-${index}`, 60 + index));
  assert.deepEqual(
    selectRetentionCandidates(files, { now, retentionDays: 30, minimumKeep: 4 }),
    [],
  );
});

test("rejects unsafe retention policy values", () => {
  assert.throws(() => selectRetentionCandidates([], { now, retentionDays: 0 }), /positive integer/);
  assert.throws(() => selectRetentionCandidates([], { now, minimumKeep: 0 }), /positive integer/);
});

test("recognizes only encrypted OMINO backup-shaped Drive files", () => {
  assert.equal(isOminoBackup(backup("valid", 2)), true);
  assert.equal(isOminoBackup(backup("wrong", 2, { name: "other.dump" })), false);
});
