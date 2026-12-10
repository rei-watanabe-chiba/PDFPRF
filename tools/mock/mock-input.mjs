// テキスト入力欄（校正の「挿入するテキスト」「修正後のテキスト」）の見た目案の個別モック： node tools/mock/mock-input.mjs  →  mock/input/index.html（git管理外）
// 全体モック（tools/mock/mock.mjs）とは別のアーティファクトとして置く。左パネルと同じ幅・書体で、案ごとに「空」と「入力中」の2状態を並べる。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const css = fs.readFileSync(path.join(root, 'packages/core/style.css'), 'utf8');
const PH = 'テキストを入れて、PDFをクリック';
const RECENT = ['令和六年', '株式会社', '要確認'];
const chips = (cls = 'chips') => `<div class="${cls}">${RECENT.map((x) => `<button>${x}</button>`).join('')}</div>`;
const x = (s) => (s ? `<span class="v-x" title="クリア">×</span>` : '');
// 案：[タイトル, 説明, (label, text, on) => HTML]
const V = [
  ['A. 現状（参考）', '見出し＋2行の入力欄＋最近使った文字。', (l, t) => `<div class="lbl">${l}</div><textarea rows="2" placeholder="${PH}">${t}</textarea>${chips()}`],
  ['B. 1行入力＋クリア', '1行が基本（長ければ折り返して伸びる）。右端の×で消す。フォーカス時は青い枠。', (l, t, on) => `<div class="lbl">${l}</div><div class="v-in${on ? ' on' : ''}"><input type="text" value="${t}" placeholder="${PH}">${x(t)}</div>${chips()}`],
  ['C. 浮かぶ見出し', '見出しを枠の上辺に載せる。省スペースで、入力中も何の欄か分かる。', (l, t, on) => `<div class="v-fl${on ? ' on' : ''}"><span class="v-fll">${l}</span><textarea rows="2" placeholder="${PH}">${t}</textarea><span class="v-cnt">${t.length ? t.length + '文字' : ''}</span></div>${chips()}`],
  ['D. 枠＋下部バー', '欄と「最近使った」「クリア」を1つの枠にまとめる。下のバーは横に並ぶ。', (l, t, on) => `<div class="lbl">${l}</div><div class="v-card${on ? ' on' : ''}"><textarea rows="2" placeholder="${PH}">${t}</textarea><div class="v-bar"><span class="v-recent">最近 ▾</span><span class="v-sp"></span><span class="v-clr">${t ? 'クリア' : ''}</span></div></div>`],
  ['E. 履歴プルダウン', '1行の入力欄の右端の▾から、最近使った文字を選ぶ（開いた状態も表示）。', (l, t, on) => `<div class="lbl">${l}</div><div class="v-in${on ? ' on' : ''}"><input type="text" value="${t}" placeholder="${PH}"><span class="v-dd">▾</span></div>${on ? `<div class="v-menu">${RECENT.map((r) => `<div>${r}</div>`).join('')}</div>` : ''}`],
  ['F. 指示ボックスの見本つき', '入力した文字が、PDFに入るときの見た目（赤枠・白地）で上に出る。', (l, t, on) => `<div class="lbl">${l}</div><div class="v-pv"><span class="v-pvb">${t || '<i>（見本）</i>'}</span></div><div class="v-in${on ? ' on' : ''}"><input type="text" value="${t}" placeholder="${PH}">${x(t)}</div>${chips()}`],
  ['G. 赤字そのまま', '入力欄を、PDFの指示と同じ赤い文字・赤い枠にする（見たまま入力）。', (l, t, on) => `<div class="lbl v-red">${l}</div><textarea class="v-redta${on ? ' on' : ''}" rows="2" placeholder="${PH}">${t}</textarea>${chips()}`],
  ['H. よく使う文字を先に', '最近使った文字を大きめのボタンで先に出し、押すと入力欄に入る。入力欄は下に小さめ。', (l, t, on) => `<div class="lbl">${l}</div><div class="v-big">${RECENT.map((r) => `<button class="${r === t ? 'sel' : ''}">${r}</button>`).join('')}</div><div class="v-in${on ? ' on' : ''}"><input type="text" value="${t}" placeholder="直接入力…"></div>`],
];
const card = ([title, note, f]) => `<div class="m-card"><div class="m-cap">${title}</div><div class="m-note0">${note}</div>
  <div class="m-st">空（最後の階層に着いたとき）</div><aside id="left" class="m-aside">${f('修正後のテキスト', '', false)}</aside>
  <div class="m-st">入力中</div><aside id="left" class="m-aside">${f('修正後のテキスト', '令和六年', true)}</aside>
  <div class="m-st">挿入のとき</div><aside id="left" class="m-aside">${f('挿入するテキスト', '', false)}</aside></div>`;
const page = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>テキスト入力欄の見た目案</title>
<style>${css}</style>
<style>
html, body { display: block !important; height: auto !important; overflow: auto !important; background: #e5e7eb; }
body { margin: 0; padding: 18px; font-family: "Yu Gothic UI", "Meiryo", sans-serif; color: #222; }
h1 { font-size: 18px; margin: 0 0 4px; } .m-s { margin: 0 0 14px; font-size: 12px; color: #555; }
.m-row { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
.m-card { width: 252px; } .m-cap { font-size: 13px; font-weight: bold; } .m-note0 { font-size: 11px; color: #555; margin: 2px 0 6px; min-height: 44px; }
.m-st { font-size: 10px; color: #888; margin: 6px 0 2px; }
aside.m-aside { width: 236px !important; height: auto !important; box-sizing: border-box; border: 1px solid #e1e4e8; display: block !important; overflow: visible !important; padding: 8px 10px 4px; }
.m-aside textarea, .m-aside input[type=text] { font: 13px "Yu Gothic UI", "Meiryo", sans-serif; }
/* B・E・F 1行入力 */
.v-in { position: relative; display: flex; align-items: center; border: 1px solid #c8c8c8; border-radius: 6px; background: #fff; }
.v-in.on, .v-card.on, .v-fl.on { border-color: #1d5fd1; box-shadow: 0 0 0 2px rgba(29,95,209,.18); }
.v-in input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; padding: 7px 8px; }
.v-x, .v-dd { padding: 0 8px; color: #888; font-size: 14px; cursor: pointer; } .v-dd { border-left: 1px solid #e1e4e8; line-height: 30px; }
.v-menu { margin: 2px 0 6px; border: 1px solid #c8c8c8; border-radius: 6px; background: #fff; box-shadow: 0 4px 12px rgba(0,0,0,.15); font-size: 12px; } .v-menu div { padding: 6px 10px; } .v-menu div:hover, .v-menu div:first-child { background: #eef3fb; }
/* C 浮かぶ見出し */
.v-fl { position: relative; margin: 10px 0 4px; border: 1px solid #c8c8c8; border-radius: 6px; background: #fff; }
.v-fll { position: absolute; top: -8px; left: 8px; padding: 0 4px; background: #fafbfc; font-size: 11px; color: #666; } .v-fl.on .v-fll { color: #1d5fd1; }
.v-fl textarea { width: 100%; box-sizing: border-box; border: 0; outline: 0; background: none; padding: 8px 8px 14px; resize: none; }
.v-cnt { position: absolute; right: 8px; bottom: 2px; font-size: 10px; color: #999; }
/* D 枠＋下部バー */
.v-card { border: 1px solid #c8c8c8; border-radius: 6px; background: #fff; margin-bottom: 4px; }
.v-card textarea { width: 100%; box-sizing: border-box; border: 0; outline: 0; background: none; padding: 8px 8px 2px; resize: none; }
.v-bar { display: flex; align-items: center; padding: 3px 8px; border-top: 1px solid #eef0f3; font-size: 11px; color: #1d4fa8; background: #f7f9fc; border-radius: 0 0 6px 6px; } .v-sp { flex: 1; } .v-clr { color: #888; }
/* F 見本 */
.v-pv { padding: 8px; margin-bottom: 6px; background: #f3f4f6; border-radius: 6px; min-height: 26px; }
.v-pvb { display: inline-block; padding: 2px 6px; border: 1px solid #e60012; background: #fff; color: #e60012; font-size: 11px; } .v-pvb i { color: #bbb; font-style: normal; }
/* G 赤字 */
.v-red { color: #e60012; }
.v-redta { width: 100%; box-sizing: border-box; border: 1px solid #e60012; background: #fff; color: #e60012; border-radius: 0; padding: 4px 6px; font-size: 12px !important; resize: none; } .v-redta::placeholder { color: #f3a0a8; } .v-redta.on { box-shadow: 0 0 0 2px rgba(230,0,18,.18); outline: 0; }
/* H 先にボタン */
.v-big { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 6px; } .v-big button { flex: 1 1 30%; padding: 7px 4px; border: 1px solid #c8c8c8; border-radius: 6px; background: #fff; font-size: 12px; } .v-big button.sel { background: #1d5fd1; color: #fff; border-color: #1d5fd1; }
</style></head><body>
<h1>テキスト入力欄の見た目案</h1>
<p class="m-s">校正ツールの最後の階層（修正後のテキスト／挿入するテキスト）の入力欄です。左パネルと同じ幅で、案ごとに「空」「入力中」「挿入のとき」を並べています。更新: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC</p>
<div class="m-row">${V.map(card).join('')}</div>
</body></html>`;
fs.mkdirSync(path.join(root, 'mock/input'), { recursive: true });
fs.writeFileSync(path.join(root, 'mock/input/index.html'), page);
console.log('mock/input/index.html', Math.round(page.length / 1024) + 'KB');
