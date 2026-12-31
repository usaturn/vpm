import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";

const read = file => readFileSync(file, "utf8");
const releases = "https://github.com/usaturn/usaturn-avatar-tools/releases/download";

// Pages は docs の中身を /vpm/ で公開する。手元の親ディレクトリを基準にしない。
const site = new URL("https://usaturn.github.io/vpm/");

function publicPaths(files) {
  const paths = new Set();
  for (const file of files) {
    const path = site.pathname + file;
    paths.add(path);
    if (path.endsWith("/index.html")) {
      const directory = path.slice(0, -"index.html".length);
      paths.add(directory);
      paths.add(directory.slice(0, -1));
    }
  }
  return paths;
}

function inSite(pathname) {
  // サイト名は最初の空でない区間。ファイルの照合では元の区切りを残す。
  const root = pathname.split(/\/|%2f|%5c/i).find(Boolean);
  if (!root) return false;
  try {
    return `/${decodeURIComponent(root)}/` === site.pathname;
  } catch {
    return false;
  }
}

function resolveReference(ref, base, file) {
  const label = `${file}: ${ref}`;
  const url = new URL(ref, base.url);
  assert.notEqual(url.protocol, "file:", label);
  if (url.origin !== site.origin) return { url };

  if (!inSite(url.pathname)) {
    // 公開範囲から別サイトに移るときは、ホスト名の明示が必要。
    if (base.path !== undefined) assert.match(ref.trim(), /^(?:https:)?\/\//i, label);
    return { url };
  }

  // 空の区間を詰めると、CSS から見た相対 URL の解決先が変わる。
  assert.doesNotMatch(url.pathname, /%2f|%5c/i, label);
  return { url, path: decodeURIComponent(url.pathname) };
}

function checkReferences() {
  const script = fileURLToPath(new URL("./references.py", import.meta.url));
  const output = execFileSync("uv", ["run", "--script", script], { encoding: "utf8" });

  const { files, sources } = JSON.parse(output);
  const paths = publicPaths(files);
  for (const [file, { base, refs }] of Object.entries(sources)) {
    const url = new URL(file.split("/").map(encodeURIComponent).join("/"), site);
    const source = { url, path: site.pathname + file };
    const origin = base == null ? source : resolveReference(base, source, file);
    for (const ref of refs) {
      const { path } = resolveReference(ref, origin, file);
      if (path !== undefined) assert(paths.has(path), `${file}: ${ref} → ${path}`);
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
