// 単一HTML版を作る：node build.mjs [pc|iphone]（省略時は両方。npm run build / build:pc / build:iphone）
//   pc     → dist/pc/PDF校正ツール.html   … ダブルクリックで開ける（file://）。サーバー・Python・ネット接続は不要
//   iphone → dist/iphone/index.html       … GitHub Pages に置いて、iPhone の Safari で開く
//   どちらも pdf.js（legacy 版）・pdf-lib・日本語用 CMap・標準フォントをすべて埋め込む
//   構文は古いブラウザでも動くよう変換する（PC：Edge/Chrome 87 相当、iPhone：Safari 15 以降）
import { build } from 'esbuild';
import { readFileSync, readdirSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { composePage } from './tools/lib/page.mjs';

process.chdir(dirname(fileURLToPath(import.meta.url))); // どこから実行してもプロジェクト直下を基準にする

const APPS = {
  pc: { target: ['chrome87', 'edge87'], file: 'dist/pc/PDF校正ツール.html', title: 'PDF校正ツール' },
  iphone: { target: ['safari15'], file: 'dist/iphone/index.html', title: 'PDF校正ツール' },
};
const names = process.argv[2] ? [process.argv[2]] : Object.keys(APPS);
for (const n of names) if (!APPS[n]) { console.error(`不明な端末: ${n}（${Object.keys(APPS).join(' / ')}）`); process.exit(1); }

const PDFJS = 'node_modules/pdfjs-dist';

// HTML の <script> 内に置いても壊れないようにする
const safe = (js) => js.replace(/<\/script/gi, '<\/script').replace(/<!--/g, '<\!--');

async function bundle(entry, target, extra = {}) {
  const r = await build({
    entryPoints: [entry], bundle: true, format: 'iife', target, minify: true, write: false,
    legalComments: 'none', logLevel: 'warning', ...extra,
  });
  return r.outputFiles[0].text;
}

// 並びは OS で変わるので、名前（大文字小文字を区別しない）で固定する（Windows とクラウドで同じ dist にするため）
const dirB64 = (dir, filter) => Object.fromEntries(readdirSync(dir).filter(filter).sort((x, y) => (x.toUpperCase() < y.toUpperCase() ? -1 : x.toUpperCase() > y.toUpperCase() ? 1 : 0)).map((f) => [f, readFileSync(join(dir, f)).toString('base64')]));
const cmaps = Object.fromEntries(Object.entries(dirB64(`${PDFJS}/cmaps`, (f) => f.endsWith('.bcmap'))).map(([k, v]) => [k.replace(/\.bcmap$/, ''), v]));
const fonts = dirB64(`${PDFJS}/standard_fonts`, (f) => /\.(pfb|ttf)$/.test(f));
const pdfLib = readFileSync('node_modules/pdf-lib/dist/pdf-lib.min.js', 'utf8');
const version = new Date().toISOString().slice(0, 10);

for (const n of names) {
  const { target, file } = APPS[n];
  const app = await bundle(`apps/${n}/main.js`, target, { define: { 'import.meta.url': '""' } });
  const worker = await bundle(`${PDFJS}/legacy/build/pdf.worker.mjs`, target);
  const css = readFileSync('packages/core/style.css', 'utf8') + '\n' + readFileSync(`apps/${n}/style.css`, 'utf8');
  const out = composePage(n, {
    head: `<!-- PDF校正ツール 単一HTML版（${n}）${version}。ネット接続なしで動作します。
     同梱：pdf.js 4.10.38 legacy (Apache-2.0) / pdf-lib 1.17.1 (MIT) / Foxit・Liberation フォント（pdf.js 同梱、各ライセンス） -->
<style>
${css}
</style>`,
    scripts: `<script>${safe(pdfLib)}</script>
<script>window.PROOF_EMBED=${safe(JSON.stringify({ cmaps, fonts }))};window.PROOF_WORKER_SRC=${safe(JSON.stringify(worker))};</script>
<script>${safe(app)}</script>`,
  });
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, out);
  // ホーム画面に追加するときのアイコンと設定（apps/<端末>/pwa/ があれば、HTML と同じ場所に置く）
  if (existsSync(`apps/${n}/pwa`)) for (const f of readdirSync(`apps/${n}/pwa`)) copyFileSync(`apps/${n}/pwa/${f}`, join(dirname(file), f));
  console.log(`${file}  ${(Buffer.byteLength(out) / 1048576).toFixed(1)} MB`);
}
