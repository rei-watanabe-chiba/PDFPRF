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

// src/app.js のヒント文（画面を開くと入る文）を読み取る
const appSrc = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
const readObj = (name) => new Function(`return ${appSrc.match(new RegExp(`const ${name} = (\\{[\\s\\S]*?\\n\\});`))[1]}`)();
const HINT = { ...readObj('TOOL_HINT'), ...readObj('INS_HINT') };

// 左パネルの部品（ids を残す）。状態（選択中のボタン・ヒント文・無効化・非表示）を指定して1枚作る
const raw = (id) => html.match(new RegExp(`<section id="${id}"[\\s\\S]*?</section>`))[0].replace(` id="${id}"`, '');
function state(id, { sel = {}, hint = {}, hide = [], disable = [], hideRow = [] } = {}) {
  let s = raw(id);
  for (const [sid, v] of Object.entries(sel)) {
    s = s.replace(new RegExp(`(<div class="seg[^"]*" id="${sid}"[^>]*>)([\\s\\S]*?)(</div>)`), (m, a, inner, c) =>
      a + inner.replace(/ class="sel"/g, '').replace(new RegExp(`<button data-v="${v}"`), `<button class="sel" data-v="${v}"`) + c);
  }
  for (const [hid, t] of Object.entries(hint)) s = s.replace(`<p class="hint" id="${hid}"></p>`, `<p class="hint">${t}</p>`);
  for (const hid of hide) s = s.replace(new RegExp(`<div id="${hid}"[\\s\\S]*?</div>\\s*</div>`), '');
  for (const did of disable) s = s.replace(`id="${did}"`, `id="${did}" disabled`);
  for (const rid of hideRow) s = s.replace(new RegExp(`<div class="prow" id="${rid}"[\\s\\S]*?</div>\\n`), '');
  return s.replace(/ id="[^"]*"/g, '').replace('<input type="number"', '<input type="number" value="12"');
}
const panel = (title, body, note = '') => `<div class="m-card"><div class="m-cap">${title}</div><aside id="left" class="m-aside">${body}</aside>${note ? `<div class="m-note">${note}</div>` : ''}</div>`;

// ---- 案を出すとき：PROPOSALS に [タイトル, パネルのHTML, 補足] を足す（決まって実装したら外す）
// テキスト入力欄の案（左パネル）。実画面の部品（.lbl .hint .prow button.primary）を使った静的な写し
const tx = ({ label, tag, val = '', ph = '', rows = 3, focus = false, btns = true, chips = [], note = '' }) => `<div class="m-tx${focus ? ' on' : ''}">
  <div class="m-txh"><span class="lbl" style="margin:0">${label}</span>${tag ? `<span class="m-tag">${tag}</span>` : ''}</div>
  <textarea rows="${rows}" placeholder="${ph}">${val}</textarea>
  ${chips.length ? `<div class="m-chips">${chips.map((c) => `<button>${c}</button>`).join('')}</div>` : ''}
  ${btns ? '<div class="prow end"><button class="primary">確定 Ctrl+Enter</button><button>取消 Esc</button></div>' : ''}
  ${note ? `<p class="hint">${note}</p>` : ''}</div>`;
const sec = (title, body) => `<h2>${title}</h2><section class="ctx">${body}</section>`;
const PROPOSALS = [
  ['現状：選択したとき（テキスト引出し線）', sec('選択中：引出し指示', `<div class="hint">引出し指示・p.1</div><label>レイヤー <select><option>赤字</option></select></label><div class="hint">テキスト</div><textarea rows="3">ここを直す</textarea><div class="row"><button>削除 (Del)</button></div>`),
    '・PDF上で入力中も、ここは古い文字のまま　・この欄をクリックすると PDF側が確定され、欄が作り直されて入力できない（実測）　・欄を離れるまで反映されない　・新規作成中は出ない　・挿入の∧の文字には反映されない'],
  ['案A：PDF上が主・パネルは同期（新規作成直後）', sec('修正（入力中）', tx({ label: '直す文字', tag: 'PDF上と同期', val: '修正後', focus: false, note: 'PDF上でも、ここでも入力できます。どちらも同じ文字で、打つたびに反映されます。' })),
    'PDFをなぞった直後、カーソルは今までどおりPDF上。パネルは長文・貼り付け・確認用。欄をクリックしても確定されず、フォーカスだけ移る'],
  ['案B：パネルが主（新規作成直後）', sec('修正（入力中）', tx({ label: '直す文字', tag: 'ここで入力', val: '修正後', focus: true, rows: 4, note: 'PDF上の枠には打つたびに表示されます。PDF上をクリックしても編集できます。' })),
    '作成直後のカーソルは左パネルの欄。PDF上は表示のみ。PDFが小さい・文字が重なる場所でも、見やすい大きさで入力できる'],
  ['案C：先に入力してから置く（テキスト・修正・挿入…）', sec('テキスト（引出し線）', `<div class="lbl">次に置く文字</div>${tx({ label: '', val: '', ph: '文字を入れて、PDFをクリック', rows: 2, btns: false, chips: ['トル', 'トルツメ', '最近：ルビ', '最近：要確認'], note: 'PDFをクリック／ドラッグすると、この文字で置きます（空ならPDF上で入力）。' })}`),
    '赤字修正の「自由入力」と同じ考え方を全テキストツールに広げる案。同じ文字を続けて置くときに速い。置いたあとの編集は案A／Bのどちらかと組み合わせる'],
  ['選択したとき（案A・B共通）', sec('選択中：引出し指示', `<div class="hint">引出し指示・p.1</div>${tx({ label: 'テキスト', tag: '確定済み', val: 'ここを直す', btns: false, note: '挿入の指示は、∧の文字にも同じ文字が入ります。' })}<label>レイヤー <select><option>赤字</option></select></label><div class="row"><button>削除 (Del)</button></div>`),
    '選ぶと入力欄が出る点は今のまま。見出し付き・状態表示付きにして、打つたびに反映する'],
];
const PROPOSAL_NOTES = `<h3>入力が衝突するときの決めごと（案A・B・C共通の提案）</h3>
<table class="m-t"><tr><th>場面</th><th>現状（確認した動き）</th><th>提案</th></tr>
<tr><td>PDF上で入力中にパネルの欄をクリック</td><td>PDF側が確定され、パネルが作り直されてフォーカスが外れる</td><td>編集は続行。確定せず、フォーカスだけ移る（編集中の注釈は1つだけ）</td></tr>
<tr><td>PDF上で入力中のパネルの表示</td><td>古い文字のまま</td><td>打つたびに同じ文字へ更新</td></tr>
<tr><td>パネルで入力したときのPDF側</td><td>欄を離れるまで反映されない</td><td>打つたびにPDFの枠へ反映（枠の高さも伸縮）</td></tr>
<tr><td>挿入の∧の文字</td><td>パネルで直しても∧は古いまま（PDF上の確定時だけ反映）</td><td>どちらで直しても、∧と指示の文字を常にそろえる</td></tr>
<tr><td>確定・取消</td><td>PDF上：Ctrl+Enter／欄の外をクリック／Esc で取消</td><td>パネルの欄でも同じキー。確定・取消ボタンも置く</td></tr>
<tr><td>元に戻す（Ctrl+Z）</td><td>PDF上：確定1回＝1履歴。パネル：欄を離れるたび</td><td>どちらも確定1回＝1履歴（入力中の細かい反映は履歴に積まない）</td></tr>
<tr><td>空にして確定</td><td>PDF上：新規は取り消し・既存は注釈ごと削除。パネル：空のまま残る</td><td>PDF上と同じ動きにそろえる（既存を削除するのは危ないので、確認を出すか要検討）</td></tr>
<tr><td>日本語入力（変換中）</td><td>—</td><td>変換が確定するまで反映を待つ（変換中の文字が消えないように）</td></tr>
<tr><td>別の注釈を選ぶ・ツール切替</td><td>PDF上の入力は確定される</td><td>同じ（パネルの入力も確定）</td></tr></table>
<p class="m-s">決めたいこと：①案A／B／C（組み合わせ可）　②パネルの欄を新規作成時にも出す場合、最初のカーソルをPDF上とパネルのどちらに置くか　③空にして確定したときの扱い</p>`;

// 注釈を選んだときの左パネル下部（propPanel）。app.js の renderProps の見た目をそろえた静的な写し。示し方のアイコンは secFix のものをそのまま使う
const markBtns = (cur) => ['line', 'diag', 'box'].map((k) => {
  const b = html.match(new RegExp(`<button data-v="${k}" title="([^"]*)">(<svg[\\s\\S]*?</svg>)`));
  return `<button data-v="${k}" title="${b[1]}"${k === cur ? ' class="sel"' : ''}>${b[2]}</button>`;
}).join('');
const propStrike = (cur, withGroup) => `<h2>選択中：取消線</h2><section class="ctx"><div>
  ${withGroup ? '<div class="prow"><span class="hint">グループ（2件）：まとめて移動・削除</span><button>グループ解除</button></div>' : ''}
  <div class="lbl">修正位置の示し方</div><div class="seg tools">${markBtns(cur)}</div>
  <div class="hint">取消線・p.1</div>
  <label>レイヤー <select><option>赤字</option></select></label>
  <div class="hint">コメント（Acrobatのポップアップに表示）</div>
  <textarea></textarea>
  <div class="row"><button>${withGroup ? 'グループごと削除 (Del)' : '削除 (Del)'}</button></div></div></section>`;
// ---- 各ツールの全パターン（選択肢の組み合わせごとに1枚）
const TOOLS = [
  ['テキスト', ['freetext', 'callout'].map((v) => [v === 'freetext' ? 'ボックス' : '引出し線', state('secTextForm', { sel: { segTextForm: v }, hint: { textFormHint: HINT[v] } })])],
  ['赤字修正', [
    ['トル（指示の文字：トル）', { segFix: 'del', segDelText: 'トル' }, '消す文字をなぞる → 取消線＋「トル」', ['rowDelFree']],
    ['トル（指示の文字：トルツメ）', { segFix: 'del', segDelText: 'トルツメ' }, '消す文字をなぞる → 取消線＋「トルツメ」', ['rowDelFree']],
    ['トル（指示の文字：自由入力）', { segFix: 'del', segDelText: '自由' }, '消す文字をなぞる → 取消線＋入力した文字', []],
    ['修正', { segFix: 'replace' }, HINT.replace, ['delTextBox']],
    ['線のみ', { segFix: 'strike' }, HINT.strike, ['delTextBox']],
  ].flatMap(([name, sel, hint, hide]) => [['line', '横線'], ['diag', '斜線'], ['box', '四角囲み']].map(([v, vn]) => [
    `${name}＋${vn}`, state('secFix', { sel: { ...sel, segFixLine: v }, hint: { fixHint: hint }, hide: hide.filter((x) => x === 'delTextBox'), hideRow: hide.filter((x) => x !== 'delTextBox') }),
  ]))],
  ['挿入', ['std', 'leader'].flatMap((m) => ['auto', 'none'].map((l) => [
    `${m === 'std' ? '標準' : '引出し線'}＋縦線${l === 'auto' ? '自動' : 'なし'}`,
    state('secIns', { sel: { segIns: m, segInsLine: l }, hint: { insHint: HINT[m] }, hideRow: l === 'none' ? ['rowInsLineH'] : [] }),
  ]))],
  ['校正指示', [
    ['記号のみ', state('secSym', { sel: { segSymLeader: '0' }, hint: { symHint: 'クリックで指示だけを置く（ドラッグで引出し線付き）' } }), '指示の一覧は画面を開くと作られるため省略'],
    ['引出し線', state('secSym', { sel: { segSymLeader: '1' }, hint: { symHint: 'クリックした位置を指す引出し線付きで置く' } }), '指示の一覧は画面を開くと作られるため省略'],
  ]],
  ['マーカー・下線', [
    ['マーカー', state('secMark', { hint: { markHint: HINT.highlight } })],
    ['下線', state('secMark', { hint: { markHint: HINT.underline } })],
  ]],
  ['付箋', [['付箋', state('secNote')]]],
  ['選択中の注釈（赤字の印）：選択ツールで取消線を選んだとき', [['line', '横線', false], ['diag', '斜線', false], ['box', '四角囲み', false], ['line', '横線（引出し線とグループ）', true]].map(([v, n, g]) => [n, propStrike(v, g)])],
];
const row = (items) => `<div class="m-row">${items.map(([t, b, n]) => panel(t, b, n)).join('')}</div>`;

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
h3 { font-size: 14px; margin: 18px 0 8px; }
.m-t { border-collapse: collapse; font-size: 12px; background: #fff; max-width: 980px; } .m-t th, .m-t td { border: 1px solid #c9ced6; padding: 5px 8px; text-align: left; vertical-align: top; }
.m-t th { background: #f1f3f6; }
.m-tx { margin: 4px 0 8px; } .m-txh { display: flex; justify-content: space-between; align-items: center; margin-bottom: 3px; }
.m-tag { font-size: 10px; color: #1d4fa8; background: #e6efff; border-radius: 8px; padding: 1px 7px; }
.m-tx textarea { width: 100%; box-sizing: border-box; font-size: 13px; } .m-tx.on textarea { outline: 2px solid #1d5fd1; }
.m-chips { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0; } .m-chips button { font-size: 11px; padding: 2px 8px; border: 1px solid #c8c8c8; border-radius: 10px; background: #fff; }
aside.m-aside { width: 236px !important; height: auto !important; box-sizing: border-box; border: 1px solid #e1e4e8; display: block !important; overflow: visible !important; }
.m-aside section[hidden] { display: block !important; }
</style></head><body>
<h1>PDF校正ツール デザインモック</h1>
<p class="m-s">左パネルの部品・ヒント文は実際の画面（src/index.html・src/style.css・src/app.js）から作っています。選択肢ごとの全パターンを並べています。更新: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC</p>
${PROPOSALS.length ? `<h2>検討中の案：テキスト入力欄（左パネル）</h2>${row(PROPOSALS)}${PROPOSAL_NOTES}` : ''}
${TOOLS.map(([name, items]) => `<h2>${name}（${items.length}パターン）</h2>${row(items)}`).join('\n')}
</body></html>`;

fs.mkdirSync(path.join(root, 'mock'), { recursive: true });
fs.writeFileSync(path.join(root, 'mock/index.html'), page);
console.log('mock/index.html', Math.round(page.length / 1024) + 'KB');
