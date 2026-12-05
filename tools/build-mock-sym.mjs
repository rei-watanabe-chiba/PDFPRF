// 校正指示パレットの表示パターンの個別モック： node tools/build-mock-sym.mjs  →  mock-sym/index.html（git管理外）
// 全体モック（tools/build-mock.mjs）とは別のアーティファクトとして置く。左パネルの部品は src/index.html・src/style.css をそのまま使う。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
const SYMBOL_GROUPS = new Function(`return ${appSrc.match(/const SYMBOL_GROUPS = (\[[\s\S]*?\n\]);/)[1]}`)();
const CATS = [...SYMBOL_GROUPS, ['マイ', ['以下同', '要確認', 'ママ']]];
const items = (c) => CATS.find(([n]) => n === c)[1];
const grid = (c) => `<div class="symgrid">${items(c).map((x, i) => `<button class="sym${i === 1 ? ' active' : ''}">${x}</button>`).join('')}</div>`
  + (c === 'マイ' ? '<div class="prow"><button class="small">＋ 登録</button><button class="small sym free">自由入力…</button></div>' : '');

// 上部（示し方・指示の入れ方・高さ）は実画面の部品。示し方「なし」・入れ方「直書き」を選んだ状態
const top = (() => {
  let s = html.match(/<section id="secSym"[\s\S]*?<div id="symGrid"><\/div>/)[0].replace(/^<section[^>]*>/, '').replace('<div id="symGrid"></div>', '');
  const pick = (id, v) => { s = s.replace(new RegExp(`(<div class="seg[^"]*" id="${id}"[^>]*>)([\\s\\S]*?)(</div>)`), (m, a, inner, c) => a + inner.replace(new RegExp(`<button data-v="${v}"`), `<button class="sel" data-v="${v}"`) + c); };
  pick('segSymMark', 'none'); pick('segSymPlace', 'inline');
  return s.replace(/ id="[^"]*"/g, '').replace('<input type="number"', '<input type="number" value="2"');
})();

const tabsV = (cur, cls) => `<div class="${cls}">${CATS.map(([c]) => `<button class="${c === cur ? 'sel' : ''}">${c}</button>`).join('')}</div>`;
const P = [
  ['A　現状（左に縦タブ・本体と分かれる）', '今の配置。タブは文字だけで、本体との区切りがない', (c) => `<div class="symside">${tabsV(c, 'symcats')}<div class="symbody">${grid(c)}</div></div>`],
  ['B　左にタブ（今の配置のまま、本体とつながるタブ）', '【ご提案の案】配置はそのまま。選んだタブが本体の枠につながり、「どの分類を開いているか」が一目で分かる', (c) => `<div class="m-hd">指示の一覧</div><div class="m-tabs v">${tabsV(c, 'tl')}<div class="body">${grid(c)}</div></div>`],
  ['C　上にタブ（横並び）', 'タブを一覧の上に横並び。分類が増えても幅の許す限り並ぶ。一覧の幅が広く使える（3列→4列も可）', (c) => `<div class="m-tabs h">${tabsV(c, 'tl')}<div class="body">${grid(c)}</div></div>`],
  ['D　見出しの折りたたみ（アコーディオン）', '分類名を見出しにして、開いた分類だけ一覧を出す。複数を開いたままにもできる', (c) => CATS.map(([n]) => `<div class="m-acc${n === c ? ' open' : ''}"><div class="h"><span>${n === c ? '▾' : '▸'}</span>${n}<em>${items(n).length}</em></div>${n === c ? `<div class="b">${grid(n)}</div>` : ''}</div>`).join('')],
  ['E　上にボタン（既存の切り替えボタンと同じ見た目）', '「示し方」「入れ方」と同じ seg ボタンで分類を切り替える。見た目がそろう', (c) => `<div class="seg">${CATS.map(([n]) => `<button class="${n === c ? 'sel' : ''}">${n}</button>`).join('')}</div><div style="margin-top:8px">${grid(c)}</div>`],
  ['F　全分類を縦に並べる（見出し付き）', 'タブなし。見出しの下にその分類の指示を続けて並べる。切り替えの手間がなく、スクロールで探す', () => CATS.map(([n]) => `<div class="m-sec"><div class="lbl">${n}</div>${grid(n)}</div>`).join('')],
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
/* B・C：本体とつながるタブ */
.m-tabs { margin-top: 10px; } .m-tabs.v { display: flex; align-items: flex-start; }
.m-tabs .tl { display: flex; } .m-tabs.v .tl { flex-direction: column; width: 48px; flex: none; position: relative; z-index: 1; }
.m-tabs .tl button { border: 1px solid #c9ced6; background: #eef0f3; color: #555; font-size: 11px; padding: 6px 4px; cursor: pointer; white-space: nowrap; }
.m-tabs.v .tl button { border-radius: 6px 0 0 6px; border-right-color: #c9ced6; margin-bottom: 2px; text-align: left; }
.m-tabs.v .tl button.sel { background: #fff; color: #1d5fd1; font-weight: bold; border-left: 3px solid #1d5fd1; border-right-color: #fff; margin-right: -1px; }
.m-tabs.v .body { flex: 1; min-width: 0; border: 1px solid #c9ced6; border-radius: 0 6px 6px 6px; padding: 6px; background: #fff; }
.m-tabs.h .tl button { flex: 1; border-radius: 6px 6px 0 0; margin-right: 2px; }
.m-tabs.h .tl button.sel { background: #fff; color: #1d5fd1; font-weight: bold; border-top: 3px solid #1d5fd1; border-bottom-color: #fff; margin-bottom: -1px; position: relative; }
.m-tabs.h .body { border: 1px solid #c9ced6; border-radius: 0 0 6px 6px; padding: 6px; background: #fff; }
.m-tabs.v .symgrid { grid-template-columns: repeat(2, 1fr); }
/* D：折りたたみ */
.m-acc { border: 1px solid #c9ced6; border-radius: 4px; margin-top: 4px; background: #fff; }
.m-acc .h { display: flex; gap: 6px; align-items: center; padding: 5px 8px; font-size: 12px; cursor: pointer; background: #f4f6f9; }
.m-acc.open .h { background: #eef3fb; color: #1d5fd1; font-weight: bold; } .m-acc .h em { margin-left: auto; font-style: normal; font-size: 10px; color: #888; }
.m-acc .b { padding: 6px; }
.m-sec { margin-top: 8px; border-top: 1px solid #e1e4e8; }
</style></head><body>
<h1>校正指示パレットの表示案（個別モック）</h1>
<p class="m-s">左パネルの部品は実際の画面から作っています。上の「示し方」「指示の入れ方」は今の状態のまま、下の「指示の一覧」の見せ方だけを変えた案です（分類は「体裁」を開いた例。B・C は他の分類も並べています）。</p>
<div class="m-row">${P.map((x) => card(x, '体裁')).join('')}</div>
<h1 style="margin-top:24px;font-size:15px">B案（左にタブ）で他の分類を開いたとき</h1>
<div class="m-row">${['文字種', '書体', 'マイ'].map((c) => card(P[1], c)).join('')}</div>
</body></html>`;
fs.mkdirSync(path.join(root, 'mock-sym'), { recursive: true });
fs.writeFileSync(path.join(root, 'mock-sym/index.html'), page);
console.log('mock-sym/index.html', Math.round(page.length / 1024) + 'KB');
