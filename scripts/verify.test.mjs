import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

function site(t) {
  const cwd = mkdtempSync(join(tmpdir(), "vpm-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  cpSync("docs", join(cwd, "docs"), { recursive: true });
  return {
    write(path, contents) {
      writeFileSync(join(cwd, path), contents);
    },
    verify(...args) {
      const result = spawnSync(process.execPath, [resolve("scripts/verify.mjs"), ...args], {
        cwd, encoding: "utf8",
      });
      if (result.error) throw result.error;
      assert.equal(result.signal, null);
      return result.status;
    },
  };
}

test("Avatar Tools の追加版と配布タグ・ZIP 名を照合する", t => {
  const { write, verify } = site(t);
  const name = "com.usaturn.avatar-tools";
  const release = "https://github.com/usaturn/usaturn-avatar-tools/releases/download";
  function artifact(version) {
    const file = `${name}-${version}.zip`;
    const bytes = Buffer.from(version);
    write(file, bytes);
    const zipSHA256 = createHash("sha256").update(bytes).digest("hex");
    return { file, entry: { name, version, url: `${release}/v${version}/${file}`, zipSHA256 } };
  }
  const old = artifact("1.0.0");
  const next = artifact("1.1.0");
  function listing(...entries) {
    const versions = Object.fromEntries(entries.map(entry => [entry.version, entry]));
    return JSON.stringify({
      name: "test",
      id: "test",
      url: "https://example.org/index.json",
      packages: { [name]: { versions } },
    });
  }
  write("docs/index.json", listing(old.entry));
  function check(entry, file) {
    write("next.json", listing(old.entry, entry));
    return verify("next.json", file);
  }
  assert.equal(check(next.entry, next.file), 0);
  assert.notEqual(check({ ...old.entry, version: next.entry.version }, old.file), 0);
  const wrongTag = next.entry.url.replace(`/v${next.entry.version}/`, `/v${old.entry.version}/`);
  assert.notEqual(check({ ...next.entry, url: wrongTag }, next.file), 0);
});

test("HTML と CSS の参照は引用符や空白によらず URL のパスで検査する", t => {
  const { write, verify } = site(t);
  const html = "docs/index.html";
  const css = "docs/styles/site.css";
  write("docs/images/test.svg", "<svg/>");
  write(html, '<img src="images/test.svg?v=2#icon">');
  write(css, "p { background: url( '../images/test.svg?v=1' ) }");
  assert.equal(verify(), 0);
  write(css, "");
  for (const markup of ["<img src='missing.svg'>", "<img src=missing.svg>", '<a HREF = "missing.html">']) {
    write(html, markup);
    assert.notEqual(verify(), 0, markup);
  }
  write(html, "");
  write(css, 'p { background: url( "../images/missing.svg" ) }');
  assert.notEqual(verify(), 0);
});
