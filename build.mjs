// 単一HTML版を作る：node build.mjs（または npm run build）
// 出力：dist/PDF校正ツール.html
//   - ダブルクリックで開ける（file://）。サーバー・Python・ネット接続は不要
//   - pdf.js（legacy 版）・pdf-lib・日本語用 CMap・標準フォントをすべて埋め込む
//   - 古い Edge / Chrome でも動くよう、構文を chrome87 相当まで変換する
import { build } from 'esbuild';
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(dirname(fileURLToPath(import.meta.url))); // どこから実行してもプロジェクト直下を基準にする

const TARGET = ['chrome87', 'edge87', 'safari15']; // safari15：iPhone（iOS 15 以降）
const PDFJS = 'node_modules/pdfjs-dist';

// HTML の <script> 内に置いても壊れないようにする
const safe = (js) => js.replace(/<\/script/gi, '<\/script').replace(/<!--/g, '<\!--');

async function bundle(entry, extra = {}) {
  const r = await build({
    entryPoints: [entry], bundle: true, format: 'iife', target: TARGET, minify: true, write: false,
    legalComments: 'none', logLevel: 'warning', ...extra,
  });
  return r.outputFiles[0].text;
}

const app = await bundle('src/app.js', { define: { 'import.meta.url': '""' } });
const worker = await bundle(`${PDFJS}/legacy/build/pdf.worker.mjs`);
const pdfLib = readFileSync('node_modules/pdf-lib/dist/pdf-lib.min.js', 'utf8');

// 並びは OS で変わるので、名前（大文字小文字を区別しない）で固定する（Windows とクラウドで同じ dist にするため）
const dirB64 = (dir, filter) => Object.fromEntries(readdirSync(dir).filter(filter).sort((x, y) => (x.toUpperCase() < y.toUpperCase() ? -1 : x.toUpperCase() > y.toUpperCase() ? 1 : 0)).map((f) => [f, readFileSync(join(dir, f)).toString('base64')]));
const cmaps = Object.fromEntries(Object.entries(dirB64(`${PDFJS}/cmaps`, (f) => f.endsWith('.bcmap'))).map(([k, v]) => [k.replace(/\.bcmap$/, ''), v]));
const fonts = dirB64(`${PDFJS}/standard_fonts`, (f) => /\.(pfb|ttf)$/.test(f));

const html = readFileSync('src/index.html', 'utf8');
const body = html.match(/<body>([\s\S]*)<\/body>/)[1];
const css = readFileSync('src/style.css', 'utf8');
const version = new Date().toISOString().slice(0, 10);

const out = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>PDF校正ツール</title>
<!-- PDF校正ツール 単一HTML版 ${version}。ネット接続なしで動作します。
     同梱：pdf.js 4.10.38 legacy (Apache-2.0) / pdf-lib 1.17.1 (MIT) / Foxit・Liberation フォント（pdf.js 同梱、各ライセンス） -->
<style>
${css}
</style>
</head>
<body>${body}
<script>${safe(pdfLib)}</script>
<script>window.PROOF_EMBED=${safe(JSON.stringify({ cmaps, fonts }))};window.PROOF_WORKER_SRC=${safe(JSON.stringify(worker))};</script>
<script>${safe(app)}</script>
</body>
</html>
`;
mkdirSync('dist', { recursive: true });
const file = 'dist/PDF校正ツール.html';
writeFileSync(file, out);
console.log(`${file}  ${(Buffer.byteLength(out) / 1048576).toFixed(1)} MB`);
