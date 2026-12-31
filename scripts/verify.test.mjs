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

test("HTML と CSS の構文に従って参照先を取り出す", t => {
  const { write, verify } = site(t);
  write("docs/images/A&B.svg", "<svg/>");
  write("docs/capture.html", '<img src="images/A&amp;B.svg">');
  assert.equal(verify(), 0);
  write("docs/capture.html", '<p title="例 src=missing.svg"></p>');
  write("docs/styles/site.css", 'p::after { content: "url(missing.svg)" }');
  assert.equal(verify(), 0);
  write("docs/styles/site.css", String.raw`p { background: url(../images/A\ B.svg) }`);
  assert.notEqual(verify(), 0);
  write("docs/images/A B.svg", "<svg/>");
  assert.equal(verify(), 0);
});

test("HTML は最初の base、外部 CSS は CSS 自身を基準に解決する", t => {
  const { write, verify } = site(t);
  write("docs/capture.html", `
    <template><base href="./"></template>
    <base href="images/"><base href="./">
    <link rel="stylesheet" href="/vpm/styles/extra.css">
    <img src="cover.svg">
  `);
  write("docs/images/index.html", "<title>Images</title>");
  write("docs/cover.svg", "<svg/>");
  write("docs/styles/extra.css", "p { background: url(paper.svg) }");
  write("docs/styles/paper.svg", "<svg/>");
  assert.notEqual(verify(), 0);
  write("docs/images/cover.svg", "<svg/>");
  assert.equal(verify(), 0);
});

test("ローカル参照を公開ディレクトリ内で解決する", t => {
  const { write, verify } = site(t);
  write("docs/index.html", '<a href="mailto:a@example.org">連絡先</a>');
  write("docs/styles/site.css", 'p { background: url("data:image/png;base64,YQ==") }');
  assert.equal(verify(), 0);
  write("docs/index.html", '<img src="../docs/images/import.svg">');
  assert.notEqual(verify(), 0);
  write("docs/index.html", "");
  write("docs/styles/site.css", "p { background: url(../../docs/images/import.svg) }");
  assert.notEqual(verify(), 0);
});

test("ディレクトリへのリンクには index.html を要求し、URL の区切りを保つ", t => {
  const { write, verify } = site(t);
  const html = "docs/capture.html";
  write(html, '<a href="./">配布ページ</a>');
  assert.equal(verify(), 0);
  for (const ref of ["images/", "images/import.svg/", "..%2Fdocs%2Fimages%2Fimport.svg"]) {
    write(html, `<a href="${ref}">`);
    assert.notEqual(verify(), 0, ref);
  }
});

test("新しく読み込むスタイルシートからの相対参照を検査する", t => {
  const { write, verify } = site(t);
  write("docs/capture.html", '<link rel="stylesheet" href="styles/extra.css">');
  write("docs/styles/extra.css", "p { background: url(../images/extra.svg) }");
  assert.notEqual(verify(), 0);
  write("docs/images/extra.svg", "<svg/>");
  assert.equal(verify(), 0);
  // 途中の空の区間で .. の解決先が変わり、画像が styles/images/ に向く。
  write("docs/capture.html", '<link rel="stylesheet" href="styles//extra.css">');
  assert.notEqual(verify(), 0);
});

test("ホストを指定したリンクでも配布サイト内の欠落だけを検出する", t => {
  const { write, verify } = site(t);
  write("docs/index.html", '<a href="https://usaturn.github.io/other/a%2Fb">別のサイト</a>');
  assert.equal(verify(), 0);
  for (const path of ["/vpm/missing.html", "//vpm/missing.html", "/%2Fvpm/missing.html"]) {
    write("docs/index.html", `<a href="https://usaturn.github.io${path}">配布資料</a>`);
    assert.notEqual(verify(), 0, path);
  }
});
