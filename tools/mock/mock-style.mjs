// スタイル行（文字サイズ・フォント・囲み・線幅・線種）の見た目案の個別モック： node tools/mock/mock-style.mjs  →  mock/style/index.html（git管理外）
// 全体モック（tools/mock/mock.mjs）とは別のアーティファクトとして置く。見出しを左、枠なしのアイコンを右に並べ、行の高さをそろえる。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const css = fs.readFileSync(path.join(root, 'packages/core/style.css'), 'utf8');
const T = (x, y, s, t) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${s}">${t}</text>`;
const ICON = {
  size: [['10', `<svg viewBox="0 0 24 24">${T(12, 19, 18, '文')}</svg>`, '大 10pt'], ['7', `<svg viewBox="0 0 24 24">${T(12, 17, 13, '文')}</svg>`, '中 7pt'], ['5', `<svg viewBox="0 0 24 24">${T(12, 16, 9, '文')}</svg>`, '小 5pt']],
  font: [['gothic', `<svg viewBox="0 0 24 24">${T(12, 18, 15, 'ゴ')}</svg>`, 'ゴシック'], ['mincho', `<svg viewBox="0 0 24 24" class="mc">${T(12, 18, 15, '明')}</svg>`, '明朝']],
  box: [['on', '<svg viewBox="0 0 24 24"><rect x="3.5" y="6" width="17" height="12" rx="1" class="bx"/><path d="M7 12h10" stroke-width="1.3"/></svg>', '線・背景']],
  width: [['0.5', '<svg viewBox="0 0 24 24"><line x1="3" y1="12" x2="21" y2="12" stroke-width="0.8"/></svg>', '0.5pt'], ['1', '<svg viewBox="0 0 24 24"><line x1="3" y1="12" x2="21" y2="12" stroke-width="1.7"/></svg>', '1pt'], ['2.5', '<svg viewBox="0 0 24 24"><line x1="3" y1="12" x2="21" y2="12" stroke-width="4"/></svg>', '2.5pt']],
  dash: [['solid', '<svg viewBox="0 0 24 24"><line x1="3" y1="12" x2="21" y2="12" stroke-width="1.8"/></svg>', '実線'], ['dashed', '<svg viewBox="0 0 24 24"><line x1="3" y1="12" x2="21" y2="12" stroke-width="1.8" stroke-dasharray="4 3"/></svg>', '破線'], ['dotted', '<svg viewBox="0 0 24 24"><line x1="3.5" y1="12" x2="21" y2="12" stroke-width="2" stroke-dasharray="0.1 4" stroke-linecap="round"/></svg>', '点線']],
};
const LABEL = { size: '文字サイズ', font: 'フォント', box: '囲み', width: '線幅', dash: '線種' };
// 状態：各行の { sel, off }
const STATES = [
  ['テキストボックス（囲みオン）', { size: ['7'], font: ['gothic'], box: ['on'], width: ['1'], dash: ['solid'] }, {}],
  ['テキストボックス（囲みオフ）', { size: ['10'], font: ['mincho'], box: [], width: ['1'], dash: ['solid'] }, { width: 1, dash: 1 }],
  ['矩形・直線など（文字・囲みは使えない）', { size: [], font: [], box: [], width: ['2.5'], dash: ['dashed'] }, { size: 1, font: 1, box: 1 }],
];
const row = (k, sel, off) => `<div class="r${off ? ' off' : ''}"><span class="rl">${LABEL[k]}</span><span class="rb">${ICON[k].map(([v, svg, t]) => `<span class="b${sel.includes(v) ? ' on' : ''}" title="${t}">${svg}</span>`).join('')}</span></div>`;
const panel = (st, offs) => `<aside id="left" class="m-aside"><div class="grp">${Object.keys(ICON).map((k) => row(k, st[k], offs[k])).join('')}</div></aside>`;
const V = [
  ['A. 枠なし・青と灰', 'ボタンの枠・背景なし。選択＝青、未選択＝濃いグレー、無効＝薄いグレー。', 'va'],
  ['B. 選択に薄青の背景', 'Aに、選択中だけ薄い青の角丸背景を付ける（クリックできる範囲が分かる）。', 'vb'],
  ['C. 選択に下線', 'Aに、選択中だけ青い下線を付ける。文字サイズなど横幅の違う絵でもそろう。', 'vc'],
  ['D. 薄グレーのトラック', '行ごとに薄いグレーの帯の中へ並べ、選択だけ青い丸の塗り＋白い絵にする。', 'vd'],
  ['E. 未選択はごく薄く', '未選択を薄いグレー、選択を濃い青にして強弱を大きくする。無効はさらに薄くする。', 've'],
  ['F. 選択＝青い絵＋太く', '選択中の絵を青くして線を太くする。背景は付けない。', 'vf'],
];
const cards = V.map(([t, note, cls]) => `<div class="m-card ${cls}"><div class="m-cap">${t}</div><div class="m-note0">${note}</div>${STATES.map(([n, st, off]) => `<div class="m-st">${n}</div>${panel(st, off)}`).join('')}</div>`).join('');
const page = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>スタイル行の見た目案</title>
<style>${css}</style>
<style>
html, body { display: block !important; height: auto !important; overflow: auto !important; background: #e5e7eb; }
body { margin: 0; padding: 18px; font-family: "Yu Gothic UI", "Meiryo", sans-serif; color: #222; }
h1 { font-size: 18px; margin: 0 0 4px; } .m-s { margin: 0 0 14px; font-size: 12px; color: #555; }
.m-row { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
.m-card { width: 252px; } .m-cap { font-size: 13px; font-weight: bold; } .m-note0 { font-size: 11px; color: #555; margin: 2px 0 6px; min-height: 44px; }
.m-st { font-size: 10px; color: #888; margin: 6px 0 2px; }
aside.m-aside { width: 236px !important; height: auto !important; box-sizing: border-box; border: 1px solid #e1e4e8; display: block !important; overflow: visible !important; padding: 6px 10px; }
/* 共通：見出し左（固定幅）・ボタン右、行の高さをそろえる */
.r { display: flex; align-items: center; height: 30px; gap: 6px; }
.rl { width: 64px; flex: none; font-size: 12px; color: #444; white-space: nowrap; }
.rb { flex: 1; display: flex; align-items: center; justify-content: flex-end; gap: 2px; }
.b { display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 26px; border-radius: 5px; color: #555; cursor: pointer; }
.b svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linecap: round; } .b svg text { fill: currentColor; stroke: none; font-family: "Yu Gothic UI", "Meiryo", sans-serif; } .b svg.mc text { font-family: "Yu Mincho", "YuMincho", "MS Mincho", serif; } .b svg .bx { fill: #fff; }
.r.off { opacity: .38; pointer-events: none; }
.rl, .b { transition: none; }
/* A */
.va .b.on { color: #1d5fd1; }
/* B */
.vb .b.on { color: #1d5fd1; background: #e3ecfb; }
/* C */
.vc .b { position: relative; } .vc .b.on { color: #1d5fd1; } .vc .b.on::after { content: ""; position: absolute; left: 5px; right: 5px; bottom: 0; height: 2px; background: #1d5fd1; border-radius: 1px; }
/* D */
.vd .rb { background: #eef0f3; border-radius: 15px; padding: 2px; justify-content: flex-end; flex: none; margin-left: auto; } .vd .b { border-radius: 13px; width: 28px; } .vd .b.on { background: #1d5fd1; color: #fff; } .vd .b.on svg .bx { fill: #1d5fd1; }
/* E */
.ve .b { color: #b6bbc2; } .ve .b.on { color: #0f4fc0; } .ve .r.off .b { color: #c9cdd3; } .ve .r.off { opacity: .6; }
/* F */
.vf .b.on { color: #1d5fd1; } .vf .b.on svg { stroke-width: 2.2; } .vf .b { color: #777; }
</style></head><body>
<h1>スタイル行の見た目案</h1>
<p class="m-s">文字サイズ・フォント・囲み・線幅・線種の行です。見出しを左、枠なしのアイコンを右に並べ、行の高さをそろえています。案ごとに「囲みオン」「囲みオフ（線幅・線種が無効）」「矩形など（文字・囲みが無効）」を並べています。更新: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC</p>
<div class="m-row">${cards}</div>
</body></html>`;
fs.mkdirSync(path.join(root, 'mock/style'), { recursive: true });
fs.writeFileSync(path.join(root, 'mock/style/index.html'), page);
console.log('mock/style/index.html', Math.round(page.length / 1024) + 'KB');
