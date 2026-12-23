import assert from "node:assert/strict";
import test from "node:test";
import { findAndroidUpdate, selectAndroidUpdate, releaseRepos } from "../packages/shared/src/android.ts";

const tag = "omino-android-1234-1";
const builds = { "com.omino.client": 15, "com.omino.rider": 7, "com.omino.merchant": 9, "com.omino.admin": 23 };
const manifest = { tag, builds, url: "https://example.org/untrusted.apk" };

test("downloads are pinned to the selected role, release and repository", () => {
  for (const [id, role] of [["client", "customer"], ["rider", "rider"], ["merchant", "merchant"]]) {
    const pkg = "com.omino." + id;
    assert.deepEqual(selectAndroidUpdate(manifest, pkg, 1, releaseRepos[0]), {
      code: builds[pkg],
      url: "https://github.com/smdgamekingindo-TN/OMINO/releases/download/omino-android-1234-1/omino-" + role + ".apk",
    });
  }
});

test("ignores other packages, Admin, stale builds and malformed metadata", () => {
  const select = (data, id = "com.omino.client", code = 1, repo = releaseRepos[0]) =>
    selectAndroidUpdate(data, id, code, repo);
  for (const pkg of ["com.omino.admin", "host.exp.exponent", "unknown"]) assert.equal(select(manifest, pkg), null);
  for (const code of [15, 16, NaN, -1]) assert.equal(select(manifest, undefined, code), null);
  for (const data of [null, {}, { tag: "../latest", builds }, { tag, builds: { "com.omino.client": "30" } }])
    assert.equal(select(data), null);
  assert.equal(select(manifest, undefined, 1, "another/repository"), null);
});

test("chooses the highest version across releases and handles unavailable sources", async t => {
  const signal = new AbortController().signal;
  const check = () => findAndroidUpdate("com.omino.client", 10, signal);
  const mock = t.mock.method(globalThis, "fetch", async url =>
    Response.json(url.includes(releaseRepos[0]) ? manifest : { tag, builds: { "com.omino.client": 18 } }));
  assert.equal((await check()).code, 18);
  mock.mock.mockImplementation(async url => {
    if (url.includes(releaseRepos[0])) return Response.json(manifest);
    throw Error("offline");
  });
  assert.equal((await check()).code, 15);
  mock.mock.mockImplementation(async () => new Response("missing", { status: 404 }));
  assert.equal(await check(), null);
});
