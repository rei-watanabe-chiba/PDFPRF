// モック（デザイン案）ページを作る： node tools/build-mock.mjs  →  mock/index.html
// 左パネルの部品は src/index.html と src/style.css をそのまま使うので、他のツールと並べて比べられる。
// 案の中身はこのファイルの PROPOSALS を書き換える。できたページは claude.ai のアーティファクトとして置き、
// クラウド・ローカルのどちらからも同じURLで見る（更新は同じアーティファクトに上書き）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');

const section = (id) => html.match(new RegExp(`<section id="${id}"[\\s\\S]*?</section>`))[0].replace(/ id="[^"]*"/g, '');
// 各 seg で選択中のボタンが無ければ先頭を選択状態にする。sel は data-v の値で指定
function pick(s, sel = {}) {
  return s.replace(/<div class="seg[^"]*"([^>]*)>([\s\S]*?)<\/div>/g, (m, attr, inner) => {
    const want = sel[(m.match(/data-key="([^"]*)"/) || [])[1]];
    let done = false;
    const out = inner.replace(/<button data-v="([^"]*)"/g, (b, v) => (!done && (want ? v === want : true) ? ((done = true), `<button class="sel" data-v="${v}"`) : b));
    return m.replace(inner, out);
  });
}
const panel = (title, body, note = '') => `<div class="m-card"><div class="m-cap">${title}</div><aside id="left" class="m-aside">${body}</aside>${note ? `<div class="m-note">${note}</div>` : ''}</div>`;

// ---- 挿入ツール（現状の実画面）と、高さ欄のラベル案
const ins = (labelHtml) => {
  let s = section('secIns').replace('<p class="hint" id="insHint"></p>', '<p class="hint">クリック：行の下に∧、その上に文字</p>');
  s = s.replace(/<p class="hint"><\/p>/, '<p class="hint">クリック：行の下に∧、その上に文字</p>');
  s = s.replace(/<div class="seg tools"([^>]*)>/, '<div class="seg tools" data-key="mode">');
  // 1つ目の seg（標準／引出し線）は「標準」、縦線の seg は「自動」を選択
  let n = 0;
  s = s.replace(/<button data-v="(std|auto)"/g, (m, v) => `<button class="sel" data-v="${v}"`);
  s = s.replace(/<span title="文字が読み取れない所での縦線の高さ">/, labelHtml).replace('<input type="number"', '<input type="number" value="12"');
  return s.replace(/ data-key="mode"/, '');
};
const ARROW = '<span style="display:inline-flex;align-items:center;gap:3px"><svg width="14" height="18" viewBox="0 0 14 18" fill="none" stroke="#555" stroke-width="1.3"><path d="M7 2v14M4 5l3-3 3 3M4 13l3 3 3-3"/></svg>';
const PROPOSALS = [
  ['現状（ラベルなし・ホバーで説明）', '<span>', ''],
  ['案1：↕ 記号だけ（おすすめ）', ARROW, '文字を使わず、縦線の長さを表す記号だけ'],
  ['案2：「高さ」', '<span>高さ ', ''],
  ['案3：「余白」', '<span>余白 ', '読めない所＝余白に置くときの高さ'],
];

// ---- 他ツールの左パネル（比較用）
const OTHERS = [
  ['テキスト', pick(section('secTextForm')), ''],
  ['赤字修正', pick(section('secFix')), ''],
  ['マーカー', section('secMark').replace('<p class="hint" id="markHint"></p>', '<p class="hint">PDFの文字をドラッグで選択して塗る。文字のない所は Alt＋ドラッグで範囲</p>').replace('<p class="hint"></p>', '<p class="hint">PDFの文字をドラッグで選択して塗る。文字のない所は Alt＋ドラッグで範囲</p>'), ''],
  ['付箋', section('secNote'), ''],
];

const page = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>PDF校正ツール デザインモック</title>
<style>${css}</style>
<style>
html, body { display: block !important; height: auto !important; overflow: auto !important; background: #e5e7eb; }
body { margin: 0; padding: 18px; font-family: "Yu Gothic UI", "Meiryo", sans-serif; color: #222; }
h1 { font-size: 18px; margin: 0 0 4px; } h2 { font-size: 15px; margin: 26px 0 8px; border-bottom: 1px solid #c9ced6; padding-bottom: 4px; }
.m-s { margin: 0 0 12px; font-size: 12px; color: #555; }
.m-row { display: flex; flex-wrap: wrap; gap: 14px; align-items: flex-start; }
.m-card { width: 240px; } .m-cap { font-size: 12px; font-weight: bold; margin-bottom: 6px; min-height: 18px; }
.m-note { font-size: 11px; color: #555; margin-top: 4px; }
aside.m-aside { width: 236px !important; height: auto !important; box-sizing: border-box; border: 1px solid #e1e4e8; display: block !important; overflow: visible !important; }
.m-aside section[hidden] { display: block !important; }
</style></head><body>
<h1>PDF校正ツール デザインモック</h1>
<p class="m-s">左パネルの部品は実際の画面（src/index.html・src/style.css）と同じものです。更新: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC</p>
<h2>挿入ツール：縦線の高さ欄（ラベル案）</h2>
<p class="m-s">「標準」＋縦線「自動」を選んだ状態。高さ欄の左のラベルだけが違います。</p>
<div class="m-row">${PROPOSALS.map(([t, l, n]) => panel(t, ins(l), n)).join('')}</div>
<h2>比較用：ほかのツールの左パネル（現状）</h2>
<div class="m-row">${OTHERS.map(([t, b, n]) => panel(t, b, n)).join('')}</div>
</body></html>`;

fs.mkdirSync(path.join(root, 'mock'), { recursive: true });
fs.writeFileSync(path.join(root, 'mock/index.html'), page);
console.log('mock/index.html', Math.round(page.length / 1024) + 'KB');
