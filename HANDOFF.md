# 引き継ぎ：手で確かめる項目（2026-12-10 時点）

リモート（claude.ai/code）のセッションで続ける作業。下の「ユーザー確認事項」の結果を受けて直したら、このファイルは削除する。

## 完了
- 全件テスト：**498件すべて成功**（alt 18・annot 66・convert 136・document 12・proof 208・random 40・regress 18）。クラウドの Chromium で実行
- 校正パネルの2段化・モード表示・上部バーの変更を入れた状態で通った。前回の失敗4件（document・random）も解消
- このため、失敗の切り分けと修正の作業は残っていない

## いまの状態
- main へ反映済み：不具合5件と改善2件の修正、自動テスト（tools/test/）、左上のモード表示ボタンと黒い吹き出し、上部バー（下部バーは廃止）、校正パネルの組み直し（位置 → 指示箇所の表示 → 内容。`S.pMark` が表示、`S.pItem` は text／del／sym）、ダミー原稿とユーザーテスト版
- dist/ はローカルで `node build.mjs` してコミットする（クラウドではコミットしない）。package-lock.json も `npm install` の差分はコミットしない

## 次にやること（Claude）
1. ユーザーから確認結果が届いたら、不具合を直す（regress.test.js に再現を足す）
2. ローカルで main を origin/main に追いつかせ、`node build.mjs` → dist をコミット → push（tools/sync-check.sh の表示のとおり。ローカル作業）
3. すべて済んだらこのファイルを削除する

## クラウド（Linux）での注意
- Edge の代わりに Chromium 系を使う：`EDGE=/opt/pw-browsers/chromium npm test`（このクラウド環境で動作確認済み。約6分）。無ければ `npx @puppeteer/browsers install chrome-headless-shell@stable` などで入れる
- Node は 22 以上（tools/cdp.mjs が組み込みの WebSocket を使う）
- Linux では tools/cdp.mjs が `--no-sandbox` を付けて起動する（コンテナ内の root で動かすため）
- 日本語フォントの有無で文字の幅が変わる。寸法に関わる失敗は、先にフォントの差を疑う

## ユーザーテスト版
- 作り方：`node build.mjs` → `node tools/build-usertest.mjs`（testdata/usertest.html。git管理外）
- 公開先：アーティファクト slug `3494b1cc-9039-456f-ae5f-3ce84b84f30b`（downloads を宣言済み。更新は同じ slug に上書き）
- ダミー原稿は testdata/manuscript.pdf（元は testdata/manuscript.html。Edge の `--print-to-pdf` で作成）

## ユーザーテスト版（公開ページ）の確認結果
- 表示：確認済み。ビューア内で起動し、ダミー原稿（3ページ）が開く。エラーなし（※公開済みの実物は5.5MBで取得できないため、同じサイズ5,555,795バイトで作り直したローカル版で確認）
- 書き出し：「書き出し」→ ダイアログ → 「書き出す」まで動くが、確認用ビューアでは downloads の宣言（caps）が空で保存が「キャンセルしました」になった。保存そのものは**未確認**（公開ページで実際に押して確かめる＝ユーザー確認事項へ）

## ユーザー確認事項（人が実機で確かめる。Claudeは代行できない）
- 実際のマウス・キー操作（テストは合成イベントのため、実機の感触・Alt の押し離しなど）
- 日本語入力（IME）の変換中の入力欄の挙動
- Acrobat での表示と編集（書き出した注釈が標準の注釈として開けるか）
- Chrome/Edge 87 相当の古いブラウザでの動作（対象ブラウザ）
- 実際の原稿（役所PC・本番のPDF）での動作
- 公開ページ（ユーザーテスト版）で「書き出す」を押し、PDFが実際にダウンロードできるか
- ユーザーテスト版を実際に配って得る操作感の感想
