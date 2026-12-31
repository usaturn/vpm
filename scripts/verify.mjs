import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { basename, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const read = file => readFileSync(file, "utf8");
const releases = "https://github.com/usaturn/usaturn-avatar-tools/releases/download";

function checkReferences() {
  const files = ["index.html", "capture.html", "styles/base.css", "styles/site.css", "styles/capture.css"];
  const script = fileURLToPath(new URL("./references.py", import.meta.url));
  const output = execFileSync("uv", ["run", "--script", script, ...files], { encoding: "utf8" });

  // Pages は docs の中身を /vpm/ で公開する。手元の親ディレクトリを基準にしない。
  const site = new URL("https://usaturn.github.io/vpm/");
  const root = realpathSync("docs");
  for (const [file, refs] of Object.entries(JSON.parse(output))) {
    const base = new URL(file, site);
    for (const ref of refs) {
      const url = new URL(ref, base);
      assert.notEqual(url.protocol, "file:", ref);
      if (url.origin !== site.origin) continue;
      assert(url.pathname.startsWith(site.pathname), ref);
      const path = decodeURIComponent(url.pathname.slice(site.pathname.length));
      const local = resolve(root, path);
      assert(local.startsWith(root + sep), ref);
      const target = realpathSync(local);
      assert(target.startsWith(root + sep) && statSync(target).isFile(), ref);
    }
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
checkReferences();
console.log("VPM listing and site references OK");
