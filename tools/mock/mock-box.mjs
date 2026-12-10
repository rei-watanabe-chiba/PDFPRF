// 囲み（なし／線／線＋背景）のアイコン案の個別モック： node tools/mock/mock-box.mjs  →  mock/box/index.html（git管理外）
// 本体のスタイル行（見出し左・枠なしアイコン右・選択は青）と同じ見た目で、案ごとに3つのボタンの絵だけを変えて並べる。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const css = fs.readFileSync(path.join(root, 'packages/core/style.css'), 'utf8');
const TX = (y = 16.5, s = 10) => `<text x="16" y="${y}" text-anchor="middle" font-size="${s}">文字</text>`;
const RECT = (cls = '') => `<rect x="3" y="3.5" width="26" height="17" rx="1.5" class="${cls}"/>`;
const BARS = '<path d="M5 8h22M5 12h22M5 16h22" class="bar"/>'; // PDF本文の行（グレーの線）
const svg = (inner) => `<svg viewBox="0 0 32 24">${inner}</svg>`;
const V = [
  ['A. 文字＋枠', '「文字」を枠で囲む。なし＝文字だけ、線＝枠、線＋背景＝枠＋うす塗り。', [svg(TX()), svg(RECT() + TX()), svg(RECT('bgf') + TX())]],
  ['B. 枠だけ', '文字なしの単純な図形。なし＝点線の枠（枠がない印）、線＝実線の枠、線＋背景＝枠＋塗り。', [svg('<rect x="3" y="3.5" width="26" height="17" rx="1.5" stroke-dasharray="2 2.5" opacity=".6"/>'), svg(RECT()), svg(RECT('bgf2'))]],
  ['C. 本文の上に重ねる', 'PDFの本文（グレーの行）の上に乗せた図。背景ありは本文が白で隠れ、「背景」の意味が分かる。', [svg(BARS + TX(15, 9)), svg(BARS + RECT() + TX(15, 9)), svg(BARS + RECT('wf') + TX(15, 9))]],
  ['D. 文字だけ変える', '文字「文字」を共通に置き、なし＝そのまま、線＝下線のように枠線、線＋背景＝反転（塗りに白抜き）。', [svg(TX()), svg(RECT() + TX()), svg(`<rect x="3" y="3.5" width="26" height="17" rx="1.5" fill="currentColor" stroke="currentColor"/><text x="16" y="16.5" text-anchor="middle" font-size="10" fill="#fff" stroke="none" class="inv">文字</text>`)]],
  ['E. 文言のみ', 'フォントのボタンと同じ、文言だけのボタン。「なし」「線」「線＋背景」。', ['<span class="t">なし</span>', '<span class="t">線</span>', '<span class="t">線＋背景</span>']],
  ['F. グレーの面に重ねる', '本文を面（グレー）で示し、その上に枠。なし＝面と文字、線＝面に枠、線＋背景＝白い枠で面を隠す。', [svg('<rect x="1.5" y="1.5" width="29" height="21" class="pg"/>' + TX(15, 9)), svg('<rect x="1.5" y="1.5" width="29" height="21" class="pg"/>' + RECT() + TX(15, 9)), svg('<rect x="1.5" y="1.5" width="29" height="21" class="pg"/>' + RECT('wf') + TX(15, 9))]],
];
const row = (label, btns, sel, offFirst) => `<div class="stg"><span class="rl">${label}</span><div class="rb">${btns.map((b, i) => `<button class="${i === sel ? 'sel' : ''}"${offFirst && i === 0 ? ' disabled' : ''}>${b}</button>`).join('')}</div></div>`;
const card = ([t, note, btns]) => `<div class="m-card"><div class="m-cap">${t}</div><div class="m-note0">${note}</div>
  ${['囲みなしを選択', '線を選択', '線＋背景を選択'].map((n, i) => `<div class="m-st">${n}</div><aside id="left" class="m-aside"><section class="ctx" id="secStyle">${row('囲み', btns, i)}</section></aside>`).join('')}
  <div class="m-st">引出し指示（「なし」は使えない）</div><aside id="left" class="m-aside"><section class="ctx" id="secStyle">${row('囲み', btns, 1, true)}</section></aside></div>`;
const page = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>囲みアイコンの案</title>
<style>${css}</style>
<style>
html, body { display: block !important; height: auto !important; overflow: auto !important; background: #e5e7eb; }
body { margin: 0; padding: 18px; font-family: "Yu Gothic UI", "Meiryo", sans-serif; color: #222; }
h1 { font-size: 18px; margin: 0 0 4px; } .m-s { margin: 0 0 14px; font-size: 12px; color: #555; }
.m-row { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
.m-card { width: 252px; } .m-cap { font-size: 13px; font-weight: bold; } .m-note0 { font-size: 11px; color: #555; margin: 2px 0 6px; min-height: 58px; }
.m-st { font-size: 10px; color: #888; margin: 6px 0 2px; }
aside.m-aside { width: 236px !important; height: auto !important; box-sizing: border-box; border: 1px solid #e1e4e8; display: block !important; overflow: visible !important; padding: 4px 10px; }
.m-aside section.ctx { margin: 0 !important; padding: 0 !important; border: 0 !important; }
.rb svg .bgf { fill: currentColor; fill-opacity: .2; } .rb svg .bgf2 { fill: currentColor; fill-opacity: .35; }
.rb svg .wf { fill: #fff; } .rb svg .bar { stroke: #9aa1ab; stroke-width: 1.4; } .rb svg .pg { fill: #d7dbe1; stroke: none; }
.rb svg { width: 36px !important; height: 26px !important; } .rb svg .inv { fill: #fff; } .rb .t { font-size: 11px; }
</style></head><body>
<h1>囲みアイコンの案</h1>
<p class="m-s">スタイル行の「囲み」（なし／線／線＋背景）の3つのボタンの絵の案です。本体と同じ見た目（見出し左・枠なしアイコン右・選択は青）で、案ごとに3つの選択状態と、引出し指示のときの状態を並べています。更新: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC</p>
<div class="m-row">${V.map(card).join('')}</div>
</body></html>`;
fs.mkdirSync(path.join(root, 'mock/box'), { recursive: true });
fs.writeFileSync(path.join(root, 'mock/box/index.html'), page);
console.log('mock/box/index.html', Math.round(page.length / 1024) + 'KB');
