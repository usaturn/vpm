import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { basename, dirname, resolve, sep } from "node:path";

const root = resolve("docs");
const read = file => readFileSync(file, "utf8");

function checkReferences(file) {
  const pattern = file.endsWith(".css")
    ? /url\(["']?([^"')]+)["']?\)/g
    : /(?:src|href)="([^"]+)"/g;
  for (const [, ref] of read(file).matchAll(pattern)) {
    if (/^(https:|#)/.test(ref)) continue;
    const target = resolve(dirname(file), ref.split("#")[0]);
    assert(target.startsWith(root + sep) && statSync(target).isFile(), ref);
  }
}

function object(value) {
  assert(value && typeof value === "object" && !Array.isArray(value));
  return Object.entries(value);
}

function listing(file) {
  const data = JSON.parse(read(file));
  assert(data.name && data.id && new URL(data.url).protocol === "https:");
  for (const [id, pkg] of object(data.packages)) {
    const entries = object(pkg.versions);
    assert(entries.length, id);
    for (const [version, entry] of entries) {
      assert.equal(entry.name, id);
      assert.equal(entry.version, version);
      assert.equal(new URL(entry.url).protocol, "https:");
      assert.match(entry.zipSHA256, /^[0-9a-f]{64}$/i);
    }
  }
  return data;
}

function checkCandidate(current, next, zip) {
  assert.equal(next.id, current.id);
  assert.equal(next.url, current.url);
  for (const [id, pkg] of object(current.packages)) {
    for (const [version, entry] of object(pkg.versions)) {
      assert.deepEqual(next.packages[id]?.versions[version], entry);
    }
  }
  const additions = [];
  for (const [id, pkg] of object(next.packages)) {
    for (const [version, entry] of object(pkg.versions)) {
      if (!current.packages[id]?.versions[version]) additions.push(entry);
    }
  }
  assert.equal(additions.length, 1, "一覧に追加するバージョンは 1 件です");
  const [added] = additions;
  assert.equal(basename(new URL(added.url).pathname), basename(zip));
  assert.equal(createHash("sha256").update(readFileSync(zip)).digest("hex"), added.zipSHA256.toLowerCase());
}

const args = process.argv.slice(2);
assert(args.length === 0 || args.length === 2, "node scripts/verify.mjs [index.json package.zip]");
const current = listing("docs/index.json");
if (args.length) checkCandidate(current, listing(args[0]), args[1]);
for (const path of ["index.html", "capture.html", "styles/base.css", "styles/site.css", "styles/capture.css"]) {
  checkReferences(resolve(root, path));
}
console.log("VPM listing and site references OK");
