# Usaturn VPM

[Usaturn Avatar Tools](https://github.com/usaturn/usaturn-avatar-tools) の配布ページと VPM リポジトリです。配布ページは `https://usaturn.github.io/vpm/`、VCC と ALCOM に登録する URL は次のとおりです。

```text
https://usaturn.github.io/vpm/index.json
```

初回の正式リリースまでは [一覧](docs/index.json) が空です。Usaturn Avatar Tools のバージョンが一覧に載ると、ページに VCC の登録ボタンとコピー用 URL が表示されます。

## ローカルで確認する

Node.js と Git、uv を用意し、リポジトリのルートから `./scripts/verify.sh` を実行します。参照の検査では uv が Python 3.14 以上と tinyhtml5、tinycss2 を使います。初回は依存関係を取得するためにネットワーク接続が必要です。

コミットの空白、JavaScript の構文、一覧内のパッケージ情報を確認し、検証スクリプトのテストを実行します。配布ページと撮影手順の HTML では `src` と `href`、`docs` 内の各 CSS ファイルでは `url()` に直接書いた参照を検査します。

公開先の `/vpm/` 以下の URL を、`docs` 内の通常ファイルの一覧と照合します。HTML の相対参照はページの URL（`<base href>` があれば最初の指定を適用）、CSS の相対参照はその CSS ファイルの URL を基準に解決します。ディレクトリへのリンクには、その中に `index.html` が必要です。

配布ファイルのパスは `/` 1 つで区切ります。`styles//base.css` のように区切りを重ねると、CSS が読み込めても `../fonts/` の参照先が変わります。ファイル名の末尾には `/` を付けず、パスの区切りに `%2F` や `%5C` を使わないでください。

別のサイトを指す場合はホスト名を含む URL を指定してください。同じホストの別サイトも含め、外部リンクの接続確認は行いません。JavaScript が組み立てる URL や実際の読み込み結果はブラウザーで確認します。

```sh
uv run --no-project --python 3.14 python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

ブラウザーで [配布ページ](http://127.0.0.1:8000/) と [説明図付きの撮影手順](http://127.0.0.1:8000/capture.html) を確認します。撮影手順は A4 縦で印刷できます。登録ボタンは表示中のサイトと同じ場所の一覧を開くので、実際の登録には公開ページを使ってください。

## 一覧を更新する

1. [ツール側の配布手順](https://github.com/usaturn/usaturn-avatar-tools/blob/main/docs/vpm.md) に従い、このリポジトリの最新の `main` にある `docs/index.json` を入力にして配布 ZIP と次の一覧を作ります。初回も同じ手順です。
2. [撮影手順](docs/capture.html) に沿って Windows 版 Unity と Resonite で動作を確認します。GitHub Releases で ZIP を公開し、一覧の URL から同じファイル名でダウンロードします。
3. **一覧を差し替える前に**、「ローカルで確認する」と同じ環境で、このリポジトリのルートから次を実行します。公開済みの各バージョンがそのまま残り、追加が 1 件で、ファイル名と SHA-256 が一致することを確認します。Usaturn Avatar Tools は、配布 URL のタグ `v<version>` と ZIP 名 `com.usaturn.avatar-tools-<version>.zip` が一覧のバージョンに対応することも確認します。下のパスは実際の保存場所に置き換えてください。

   ```sh
   node scripts/verify.mjs /path/to/dist/index.json /path/to/downloads/com.usaturn.avatar-tools-1.6.0.zip
   ```

4. 確認した一覧を `docs/index.json` に反映し、PR を作成します。ZIP は Releases で管理します。並行して一覧が更新された場合は、最新の一覧に今回のバージョンだけを追加して再確認してください。

## 初回の公開設定

管理者が [GitHub Pages の公開元](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) に **Deploy from a branch**、`main`、`/docs` を指定します。リポジトリ作成時には Actions を無効にしています。公開時は Pages のデプロイ結果を確認してください。配布 URL から取得した JSON が最新の一覧と一致すること、VCC と ALCOM から登録・導入できることを確認します。

## ライセンス

サイトのコードは [MIT](LICENSE) です。フォントは [Outfit](docs/fonts/outfit-license.txt) と [Noto Sans JP](docs/fonts/noto-license.txt) を SIL Open Font License 1.1 に従って同梱しています。
