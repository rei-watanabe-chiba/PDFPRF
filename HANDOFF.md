# 引き継ぎ：全件テストの確認（2026-12-11 時点）

リモート（claude.ai/code）のセッションで続ける作業。終わったらこのファイルは削除する。

## やること
1. `npm install` → `npm test`（ビルド＋全件。約6分）
2. 失敗があれば、アプリの不具合かテスト側の古さかを切り分けて直す。アプリの不具合を直したら tools/test/regress.test.js に再現を足す
3. クラウドでは `dist/` をコミットしない（CLAUDE.md の同期のとおり）。`claude/...` ブランチに push する

## いまの状態
- main へ反映済み：不具合5件と改善2件の修正、自動テスト（tools/test/）、左上のモード表示ボタンと黒い吹き出し、上部バー（下部バーは廃止）、ダミー原稿とユーザーテスト版
- 最後に全件を最後まで流したときの結果：495件中4件失敗（alt・annot・convert・proof・regress は成功）
  - document「開くが反応しない」：テストがボタン操作の完了を待っていなかった → `await` を足した
  - random「消えた注釈を選択／入力欄」：レイヤー削除後も選択が残る → app.js で直した。ほかの2件は実行ツールにフォーカスの再現を足す前のもの
- **上の修正のあと、全件は通していない**。そのあとの画面の変更（モード表示・上部バー・`#pages` の上の余白）も全件テスト未実行
- 実行済みなのは `node tools/cdp-test.mjs`（簡単な確認）だけ

## その後の変更（全件テスト未実行）
- 校正パネルを「位置 → 指示箇所の表示（横線・斜線・囲い・挿入・縦線）→ 内容（テキスト・削除・体裁・文字種・書体・登録）」に組み直した（`S.pMark` が表示、`S.pItem` は text／del／sym）
- tools/test/lib.js の `level('item', …)` は新しいパネルの操作に置き換えて合わせている。この変更後、テストは一度も最後まで流していない。古い構造を前提にした失敗が出る可能性がある

## クラウド（Linux）での注意
- Edge の代わりに Chromium 系を使う：`EDGE=/usr/bin/chromium npm test`（パスは環境に合わせる。無ければ `npx @puppeteer/browsers install chrome-headless-shell@stable` などで入れる）
- Node は 22 以上（tools/cdp.mjs が組み込みの WebSocket を使う）
- Linux では tools/cdp.mjs が `--no-sandbox` を付けて起動する（コンテナ内の root で動かすため）
- 日本語フォントの有無で文字の幅が変わる。寸法に関わる失敗は、先にフォントの差を疑う

## ユーザーテスト版
- 作り方：`node build.mjs` → `node tools/build-usertest.mjs`（testdata/usertest.html。git管理外）
- 公開先：アーティファクト slug `3494b1cc-9039-456f-ae5f-3ce84b84f30b`（downloads を宣言済み。更新は同じ slug に上書き）
- 公開ページ上での表示と書き出し（保存）は未確認
- ダミー原稿は testdata/manuscript.pdf（元は testdata/manuscript.html。Edge の `--print-to-pdf` で作成）

## 未確認（手で確かめる）
実際のマウス・キー操作、日本語入力の変換、Acrobat での表示、Chrome 87、実際の原稿
