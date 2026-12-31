import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { basename, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve("docs");
const read = file => readFileSync(file, "utf8");
const releases = "https://github.com/usaturn/usaturn-avatar-tools/releases/download";

function checkReferences(file) {
  const base = pathToFileURL(file);
  const css = file.endsWith(".css");
  const source = css ? read(file).replace(/\/\*[\s\S]*?\*\//g, "") : read(file).replace(/<!--[\s\S]*?-->/g, "");
  const pattern = css
    ? /\burl\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)"']+))\s*\)/gi
    : /\s(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
  for (const [, double, single, unquoted] of source.matchAll(pattern)) {
    const ref = double ?? single ?? unquoted;
    const url = new URL(ref, base);
    if (url.protocol === "https:") continue;
    const target = fileURLToPath(url);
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
      if (id === "com.usaturn.avatar-tools") {
        assert.equal(entry.url, `${releases}/v${version}/${id}-${version}.zip`);
      }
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
