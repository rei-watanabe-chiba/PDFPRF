// 校正指示パレットの表示パターンの個別モック： node tools/mock/mock-sym.mjs  →  mock/sym/index.html（git管理外）
// 全体モック（tools/mock/mock.mjs）とは別のアーティファクトとして置く。左パネルの部品は packages/core/index.html・packages/core/style.css をそのまま使う。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const html = fs.readFileSync(path.join(root, 'packages/core/index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'packages/core/style.css'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'packages/core/app.js'), 'utf8');
const SYMBOL_GROUPS = new Function('SYM_INPUT', `return ${appSrc.match(/const SYMBOL_GROUPS = (\[[\s\S]*?\n\]);/)[1]}`)('修正');
const CATS = [...SYMBOL_GROUPS, ['登録', ['以下同', '要確認', 'ママ']]];
const items = (c) => CATS.find(([n]) => n === c)[1];
const grid = (c) => `<div class="symgrid">${items(c).map((x, i) => `<button class="sym${i === 1 && c === '体裁' ? ' active' : ''}">${x}</button>`).join('')}</div>`
  + (c === '登録' ? '<div class="prow"><button class="small">＋ 追加</button><button class="small sym free">自由入力…</button></div>' : '');

// 上部（示し方・指示の入れ方・高さ）は実画面の部品。示し方「なし」・入れ方「直書き」を選んだ状態
const top = (() => {
  let s = html.match(/<section id="secSym"[\s\S]*?<div id="symGrid"><\/div>/)[0].replace(/^<section[^>]*>/, '').replace('<div id="symGrid"></div>', '');
  const pick = (id, v) => { s = s.replace(new RegExp(`(<div class="seg[^"]*" id="${id}"[^>]*>)([\\s\\S]*?)(</div>)`), (m, a, inner, c) => a + inner.replace(new RegExp(`<button data-v="${v}"`), `<button class="sel" data-v="${v}"`) + c); };
  pick('segSymMark', 'none'); pick('segSymPlace', 'inline');
  return s.replace(/ id="[^"]*"/g, '').replace('<input type="number"', '<input type="number" value="2"');
})();

const cnt = (c) => items(c).length;
// 左の縦タブ（分類）。tab(c, 選択中, 追加の中身) で1つ分のHTMLを返す。armed = 選んでいる指示が属する分類（●で示す案用）
const col = (cls, cur, tab) => `<div class="${cls}">${CATS.map(([c]) => tab(c, c === cur)).join('')}</div>`;
const side = (cls, cur, tab, body) => `<div class="symside">${col(cls, cur, tab)}<div class="symbody">${body}</div></div>`;
const sample = (c) => items(c).slice(0, 2).join('・');
const tb = (n, on) => `<button class="${on ? 'sel' : ''}">${n}</button>`;
const P = [
  ['A　現状', '選択は「左の青い線＋薄い青の背景」', (c) => side('symcats', c, tb, grid(c))],
  ['C　（前回）青の塗りつぶしの矢印', '前回の案。選んだ分類が濃い青の矢印', (c) => side('t3', c, tb, grid(c))],
  ['C1　薄い青の矢印', '矢印の形はそのまま、塗りを薄い青・文字を青の太字に', (c) => side('t3 c1', c, tb, grid(c))],
  ['C2　薄い青の矢印＋左に青い線', 'C1に、現状と同じ左の青い線を足す。現状からの変化が小さい', (c) => side('t3 c2', c, tb, grid(c))],
  ['C3　薄い青の矢印＋一覧の左端に薄い青の帯', '矢印が指す先（一覧の左端）にも薄い青の帯を引き、結び付きを強める', (c) => side('t3 c1', c, tb, `<div class="m-band">${grid(c)}</div>`)],
  ['C4　薄い青の帯＋右端に ▸', '矢印の形にせず、薄い青の帯の右端に ▸ を付ける（形が単純で崩れにくい）', (c) => side('t3 c4', c, (n, on) => `<button class="${on ? 'sel' : ''}">${n}${on ? '<i>▸</i>' : ''}</button>`, grid(c))],
];

const card = ([t, note, f], cur) => `<div class="m-card"><div class="m-cap">${t}</div><aside class="m-aside"><section class="ctx">${top}${f(cur)}</section></aside><div class="m-note">${note}</div></div>`;
const page = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>校正指示パレットの表示案（個別モック）</title>
<style>${css}</style>
<style>
html, body { display: block !important; height: auto !important; overflow: auto !important; background: #e5e7eb; }
body { margin: 0; padding: 18px; font-family: "Yu Gothic UI", "Meiryo", sans-serif; color: #222; }
h1 { font-size: 18px; margin: 0 0 4px; } .m-s { margin: 0 0 14px; font-size: 12px; color: #555; }
.m-row { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
.m-card { width: 260px; } .m-cap { font-size: 12px; font-weight: bold; margin-bottom: 6px; min-height: 32px; }
.m-note { font-size: 11px; color: #555; margin-top: 4px; line-height: 1.5; }
aside.m-aside { width: 256px !important; height: auto !important; box-sizing: border-box; border: 1px solid #e1e4e8; display: block !important; overflow: visible !important; background: #fff; }
.m-hd { font-size: 11px; color: #666; margin: 10px 0 4px; }
/* C 薄い青の案 */
.t3.c1 button.sel, .t3.c2 button.sel { background: #dbe7fb; color: #1d5fd1; }
.t3.c2 button.sel { box-shadow: inset 3px 0 0 #1d5fd1; }
.t3.c4 button { padding-right: 6px; position: relative; } .t3.c4 button.sel { clip-path: none; background: #dbe7fb; color: #1d5fd1; border-radius: 4px 0 0 4px; }
.t3.c4 button i { position: absolute; right: 3px; font-style: normal; font-size: 10px; }
.m-band { border-left: 3px solid #dbe7fb; padding-left: 4px; }
/* 左の縦タブの見せ方 */
.t2, .t3, .t4, .t5, .t6 { display: flex; flex-direction: column; flex: none; gap: 2px; }
.t2 { width: 66px; } .t3 { width: 68px; } .t4 { width: 86px; } .t5 { width: 68px; gap: 4px; } .t6 { width: 62px; }
.t2 button, .t3 button, .t4 button, .t5 button, .t6 button { border: 0; background: none; font-size: 11px; color: #555; text-align: left; cursor: pointer; white-space: nowrap; padding: 5px 6px; }
.t2 button:hover, .t3 button:hover, .t4 button:hover, .t6 button:hover { background: #f2f5f9; }
.t2 button { display: flex; align-items: center; justify-content: space-between; border-radius: 4px; }
.t2 button em { font-style: normal; font-size: 9px; color: #999; } .t2 button.sel { background: #1d5fd1; color: #fff; font-weight: bold; } .t2 button.sel em { color: #cfe0ff; }
.t3 button { padding-right: 14px; } .t3 button.sel { background: #1d5fd1; color: #fff; font-weight: bold; clip-path: polygon(0 0, calc(100% - 9px) 0, 100% 50%, calc(100% - 9px) 100%, 0 100%); }
.t4 button { border-left: 3px solid transparent; padding: 4px 4px 4px 6px; } .t4 button b { display: block; font-weight: bold; font-size: 11px; }
.t4 button small { display: block; font-size: 9px; color: #999; overflow: hidden; text-overflow: ellipsis; max-width: 76px; }
.t4 button.sel { border-left-color: #1d5fd1; background: #eef3fb; } .t4 button.sel b { color: #1d5fd1; }
.t5 button { border: 1px solid #c9ced6; border-radius: 5px; background: #fff; padding: 6px; position: relative; }
.t5 button.sel { border: 2px solid #1d5fd1; padding: 5px; color: #1d5fd1; font-weight: bold; background: #f3f7ff; }
.t5 button i { position: absolute; right: 4px; top: 50%; transform: translateY(-50%); font-style: normal; font-size: 8px; color: #e11d1d; }
.t6 button { border-right: 3px solid transparent; text-align: right; padding: 5px 8px 5px 4px; }
.t6 button.sel { border-right-color: #1d5fd1; background: #eef3fb; color: #1d5fd1; font-weight: bold; }
.hd { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #1d5fd1; margin-bottom: 6px; padding: 0 2px 2px; }
.hd b { font-size: 12px; color: #1d5fd1; } .hd span { font-size: 10px; color: #888; }
</style></head><body>
<h1>校正指示パレットの表示案（個別モック）</h1>
<p class="m-s">C案（選んだ分類が矢印になる）で、選択を薄い青にしたパターンです。上の「示し方」「指示の入れ方」は実際の画面の部品です。分類は「体裁」を開いた例で、下に「文字種」を開いた例も並べています（A・前回のCは比較用）。</p>
<div class="m-row">${P.map((x) => card(x, '体裁')).join('')}</div>
<h1 style="margin-top:24px;font-size:15px">「文字種」を開いたとき</h1>
<div class="m-row">${P.map((x) => card(x, '文字種')).join('')}</div>
</body></html>`;
fs.mkdirSync(path.join(root, 'mock/sym'), { recursive: true });
fs.writeFileSync(path.join(root, 'mock/sym/index.html'), page);
console.log('mock/sym/index.html', Math.round(page.length / 1024) + 'KB');
