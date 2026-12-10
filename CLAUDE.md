# PDF校正ツール — 開発メモ

元のPDFは変更せず、校正指示を標準のPDF注釈（Acrobatで編集できる）として重ねるブラウザアプリ。
配布物は単一HTML（ネット接続・Python・.bat なしの役所PCで動かす前提）。UI・コメント・README・ユーザーへの返答は日本語。

**引き継ぎ中の作業があるときは、はじめに HANDOFF.md を読む。**

## 構成
- src/app.js   … UI全体（約1700行）。区切り行 `// ------...------ 見出し` で分かれている
- src/pdfio.js … 注釈モデル ⇔ PDF の読み込み・書き出し（pdf-lib）、文字レイアウト。**注釈の種類の性質（名称・アイコン・文字を持つか・マーカー類か・指示の部品か・既定スタイル）は `TYPE_INFO` の1か所**。種類を足す・直すときはここを先に見る
- src/index.html / src/style.css
- build.mjs → dist/PDF校正ツール.html（約4.8MB。pdf.js・ワーカー・CMap・フォントを埋め込み）
- samples/sample.pdf（「入力と署名」の文字 "test" 入り）、samples/sample_form.pdf（フォーム）
- testdata/（ダミー原稿PDF）、tools/build-usertest.mjs（ユーザーテスト版のHTMLを作る）
- tools/test.mjs・tools/test/（配布版の自動テスト）、tools/cdp-test.mjs と tools/smoke.js（単発の確認）、tools/cdp.mjs（両方の共通処理）

## 読み方（トークン節約）
- node_modules/、dist/、package-lock.json は読まない
- app.js は全体を読まない。`grep -n "^// -----" src/app.js` で見出しを出し、必要な範囲だけ読む
- 関数は `grep -n "function 名前"` で探す

## コマンド
- 構文チェック（app.js の変更後に毎回）:
  `(echo "var PDFLib={};"; cat src/app.js) | sed 's#\.\./node_modules#./node_modules#' > "$TEMP/c.mjs"; node --check "$TEMP/c.mjs"`
- ビルド: `node build.mjs`（機能を変えたら最後に必ず実行して dist を更新）
- 配布版の確認: `node tools/cdp-test.mjs [テストJS]`（headless Edge で file:// を開き `RESULT ...` を表示）
- 自動テスト: `npm test`（ビルド＋代表の組み合わせ。並列で約1分）。区切り・main に入れる前は `npm run test:full`（全組み合わせ。約3〜6分）、日常の確認は `npm run test:smoke`（約30秒）。出力は1行＋失敗の要約で、詳細は tools/test/last-failures.txt。結果は全文を読まず、`> log` に書いて末尾だけ見る。機能を直したら実行し、不具合を直したら tools/test/regress.test.js に再現を足す

## 動作確認
- 開発サーバー: preview_start name "pdfediter"（.claude/launch.json、ポート8766）
  URL: http://localhost:8766/src/index.html?src=../samples/sample.pdf
- テスト用フック: `window.__proof = { S, exportPdf, importPdf, openBytes, setTool }`
  - 書き出し: `exportPdf(S.baseBytes, S.annots, S.layers, { fields: S.fields })` → `{ bytes }`
  - PDF上の操作は `S.pages[i].svg` への PointerEvent（pointerdown は svg、move/up は window）
  - 既存の注釈の上を押すと選択になるので、新規作成のテストは空いている位置で行う
- 単一HTML（4.8MB の file://）はブラウザペインで開けない → tools/cdp-test.mjs を使う
- テストで変えた localStorage は最後に戻す: proof.styles / proof.ui / proof.recentColors / proof.symUse / proof.mySymbols

## 同期（ローカル ⇔ クラウド）
- GitHub の main が正本。クラウドの作業は `claude/...` ブランチに上がるので、ローカルで main に取り込む
- セッション開始時に `.claude/settings.json` のフックが `tools/sync-check.sh` を実行し、差分を表示する（書き換えはしない）。
  未取り込みのブランチや遅れがあれば、作業の前にユーザーに取り込みを提案する
- 取り込み手順: 未コミットの変更を先にコミット → `git merge --ff-only <ブランチ>`（分岐していれば通常の `git merge`）
  → 分岐して merge したときだけ `node build.mjs` → dist をコミット（早送りなら dist は取り込み済み）→ `git push origin main` → 取り込み済みのリモートブランチは確認してから削除
- `reset --hard`・`push --force`・`rebase`・`checkout -- .` などデータが消える操作はしない
- dist/PDF校正ツール.html は git 管理する。ビルドは決定的で、OS（Windows／クラウドのLinux）によらず同じ結果になる
  （埋め込むファイルの並びは build.mjs で名前順に固定済み。確認済み）。**ローカルでもクラウドでも、`node build.mjs` の結果をコミットしてよい**
  - src を変えたコミットには、ビルドした dist を一緒に入れる（古い dist を残さない）
  - **package-lock.json はコミットしない**（`npm install` のたびに環境で変わるため）。差分が残っていても無視する
  - dist が競合したら、手で直さず、src をマージしてから `node build.mjs` で作り直す
- 作業の終わりにはビルド・コミット・push まで行う（クラウドは GitHub の main から始まるため）

## デザインモック（クラウド・ローカル共通で見る場所）
- アーティファクト「PDF校正ツール デザインモック」（slug `6b56013d-e028-485f-b34e-fedea4fd0feb`、https://claude.ai/artifact/EFkUGuWXCWd7PSKQ91uwGE）。
  左パネルは src/index.html・src/style.css・src/app.js（ヒント文）から作り、各ツールの選択肢ごとの全パターンを並べる（他のツールと比べられる）。ボタン構成を変えたら build-mock.mjs の TOOLS の状態一覧も直す
- 案を変えるとき: `tools/build-mock.mjs` の PROPOSALS などを書き換え → `node tools/build-mock.mjs`（mock/index.html を作る。git管理外）
  → publish_files で同じ slug に上書き（base_version は get_artifact で確認）。案が決まって実装したら、その案はモックから外す
- モックは**新しく作らず**、必ず上の既存アーティファクトを更新する（モックの依頼でもこの slug。別に作った場合は削除する）
- モックは作業中のブランチの src から作る。`origin/claude/*` に未取り込みの画面変更があると、その分が古い表示で上書きされる。
  更新の前に `git log HEAD..origin/<他ブランチ> -- src/index.html src/app.js` で確認し、あれば先にそのブランチを取り込むか、ユーザーに確認する

- 校正指示パレットの表示案だけの個別モック: `node tools/build-mock-sym.mjs`（mock-sym/index.html、git管理外）。アーティファクト slug `8d27ae70-5b4a-48a1-b38e-e96b4a04233f`（https://claude.ai/artifact/JRxwUArTdVixYqq6t91VpA）。案が決まって実装したら削除してよい

- iPhone版のレイアウト・操作の案だけの個別モック: `node tools/build-mock-iphone.mjs`（mock-iphone/index.html、git管理外）。アーティファクト slug `59b4951d-9ab4-4103-86e6-6d46c7809b65`（https://claude.ai/artifact/C5Uig6JkdHNU73mvAp5oBz）。案が決まって実装したら削除してよい

## 守ること
- 対象ブラウザは Chrome/Edge 87 相当（esbuild の target）。外部への通信・CDN は使わない
- 注釈は標準のPDF注釈として書き出す（独自の項目は /ProofLayer など補助的なものだけ）
- pdf.js のドキュメントは使い終わったら destroy する（しないと単一HTML版でワーカーのエラーになる）
- ユーザー向けの機能を変えたら README.md も更新する
