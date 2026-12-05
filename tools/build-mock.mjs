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
const SYMBOL_GROUPS = new Function(`return ${appSrc.match(/const SYMBOL_GROUPS = (\[[\s\S]*?\n\]);/)[1]}`)();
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
  return s.replace('<input type="number" id="fixInlineH"', '<input type="number" value="2" id="fixInlineH"').replace('<input type="number" id="fixSymH"', '<input type="number" value="2" id="fixSymH"').replace(/ id="[^"]*"/g, '').replace(/<input type="number"(?![^>]*value=)/, '<input type="number" value="12"');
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
const PROPOSALS = [];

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
  ['赤字修正', (() => {
    // 修正：「直す文字」の欄（実画面では「次に置く文字」の欄を修正の設定の下に置く）
    const nextBox = state('secNext', {}).replace(/^<section[^>]*>/, '').replace(/<\/section>\s*$/, '').replace('次に置く文字', '直す文字');
    const V = [
      ['トル', { segFix: 'del', segDelText: 'トル' }, '消す文字をなぞる → 取消線＋「トル」', ['rowDelAki']],
      ['トルツメ', { segFix: 'del', segDelText: 'トルツメ' }, '消す文字をなぞる → 取消線＋「トルツメ」', ['rowDelAki']],
      ['トルアキ（全角）', { segFix: 'del', segDelText: 'トルアキ' }, '消す文字をなぞる → 取消線＋「トル全角アキ」', [], 'full'],
      ['トルアキ（半角）', { segFix: 'del', segDelText: 'トルアキ' }, '消す文字をなぞる → 取消線＋「トル半角アキ」', [], 'half'],
      ['修正', { segFix: 'replace' }, HINT.replace, ['delTextBox', 'rowDelAki'], null, true],
    ];
    let akiN = 0;
    const card = (name, sel, hint, hide, place, shape = 'line', aki = null, withNext = false) => {
      let h = state('secFix', { sel: { ...sel, segFixLine: shape, segFixPlace: place }, hint: { fixHint: hint + (place === 'inline' ? '（印の真下に直書き）' : '') },
        hide: hide.filter((x) => x === 'delTextBox'), hideRow: [...hide.filter((x) => x !== 'delTextBox'), ...(place === 'inline' ? [] : ['rowFixInlineH'])] });
      h = h.replace(/name="delAki"/g, `name="delAki${++akiN}"`); // 同じページに並べるので、カードごとにラジオの組を分ける
      if (aki) h = h.replace(`value="${aki}"`, `value="${aki}" checked`);
      if (withNext) h = h.replace('<p class="hint">', nextBox + '<p class="hint">');
      return [`${name}＋${place === 'inline' ? '直書き' : '引出し線'}${shape === 'line' ? '' : '＋' + (shape === 'diag' ? '斜線' : '四角囲み')}`, h];
    };
    return [
      ...V.flatMap(([n, sel, hint, hide, aki, nx]) => ['leader', 'inline'].map((pl) => card(n, sel, hint, hide, pl, 'line', aki, nx))),
      card('トル', V[0][1], V[0][2], V[0][3], 'leader', 'diag'),
      card('トル', V[0][1], V[0][2], V[0][3], 'leader', 'box'),
    ];
  })()],
  ['挿入', ['std', 'leader'].flatMap((m) => ['auto', 'none'].map((l) => [
    `${m === 'std' ? '標準' : '引出し線'}＋縦線${l === 'auto' ? '自動' : 'なし'}`,
    state('secIns', { sel: { segIns: m, segInsLine: l }, hint: { insHint: HINT[m] }, hideRow: l === 'none' ? ['rowInsLineH'] : [] }),
  ]))],
  ['校正指示', (() => {
    // 下の一覧（左に分類の縦タブ、右にその分類の指示）は app.js の renderSymbols と同じ作り。マイは登録例を入れる
    const cats = [...SYMBOL_GROUPS, ['マイ', ['以下同', '要確認', 'ママ']]];
    const list = (cur) => {
      const items = cats.find(([c]) => c === cur)[1];
      const tabs = cats.map(([c]) => `<button class="${c === cur ? 'sel' : ''}">${c}</button>`).join('');
      const extra = cur === 'マイ' ? '<div class="prow"><button class="small">＋ 登録</button><button class="small sym free">自由入力…</button></div>' : '';
      return `<div class="symside"><div class="symcats">${tabs}</div><div class="symbody"><div class="symgrid">${items.map((x) => `<button class="sym">${x}</button>`).join('')}</div>${extra}</div></div>`;
    };
    const hintOf = (place, mark) => mark === 'none' ? (place === 'inline' ? 'クリックした位置の真下に直書き（ドラッグで引出し線付き）' : 'クリックした位置を指す引出し線付きで置く')
      : `文字をなぞる → ${mark === 'box' ? '四角囲み' : '下線'}＋指示（${place === 'inline' ? '真下に直書き' : '引出し線付き'}）。クリックだけなら指示のみ`;
    const card = (place, cur, mark = 'none') => [`示し方${{ none: 'なし', underline: '下線', box: '四角' }[mark]}＋${place === 'inline' ? '直書き' : '引出し線'}＋分類「${cur}」`,
      state('secSym', { sel: { segSymPlace: place, segSymMark: mark }, hint: { symHint: hintOf(place, mark) }, hideRow: place === 'inline' ? [] : ['rowFixSymH'] })
        .replace('<div></div>\n    </section>', list(cur) + '\n    </section>')];
    const first = cats[0][0];
    return [
      ...['none', 'underline', 'box'].flatMap((m) => ['leader', 'inline'].map((pl) => card(pl, first, m))),
      ...cats.slice(1).map(([c]) => card('inline', c)),
    ];
  })()],
  ['マーカー・下線・取消線', [
    ['マーカー', state('secMark', { hint: { markHint: HINT.highlight } }).replace(/<div class="seg tools" id="segLineKind"[\s\S]*?<\/div>\s*/, '')],
    ['下線・取消線：下線', state('secMark', { sel: { segLineKind: 'underline' } }), HINT.underline],
    ['下線・取消線：取消線', state('secMark', { sel: { segLineKind: 'strike' } }), HINT.strike],
  ]],
  ['付箋', [['付箋', state('secNote')]]],
  ['テキスト入力欄（左パネル）', [
    ['新規作成の直後・PDF上でも入力中', sec('入力中：引出し指示', `${tx({ label: '指示の文字', tag: '編集中・PDF上と同期', val: '修正後', focus: true })}`), 'PDF上にカーソル。左の欄にも同じ文字が出て、どちらで打っても反映される。欄をクリックしても確定しない'],
    ['選択したとき', sec('選択中：引出し指示', `${tx({ label: 'テキスト', tag: '確定済み', val: 'ここを直す', btns: false })}`), '打ち始めると「編集中」になり、PDF上の枠にも打つたびに反映'],
    ['次に置く文字（テキスト・引出し線・修正・挿入）', state('secNext', {}), '先に入れた文字でPDFに置く。空ならPDF上で入力。最近使った文字は押して入れる'],
  ]],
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
.m-i { position: relative; display: inline-block; width: 14px; height: 14px; line-height: 14px; text-align: center; border-radius: 50%; background: #dbe6fb; color: #1d4fa8; font-size: 10px; cursor: help; margin-left: 2px; }
.m-pop { display: none; position: absolute; left: -4px; top: 18px; width: 190px; z-index: 5; background: #333; color: #fff; padding: 6px 8px; border-radius: 4px; font-size: 11px; font-weight: normal; line-height: 1.4; text-align: left; }
.m-i:hover .m-pop, .m-i:focus .m-pop { display: block; }
.m-d summary { font-size: 11px; color: #1d4fa8; cursor: pointer; margin: 6px 0 2px; }
.m-aside section[hidden] { display: block !important; }
</style></head><body>
<h1>PDF校正ツール デザインモック</h1>
<p class="m-s">左パネルの部品・ヒント文は実際の画面（src/index.html・src/style.css・src/app.js）から作っています。選択肢ごとの全パターンを並べています。更新: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC</p>
${PROPOSALS.length ? `<h2>検討中の案</h2>${row(PROPOSALS)}` : ''}
${TOOLS.map(([name, items]) => `<h2>${name}（${items.length}パターン）</h2>${row(items)}`).join('\n')}
</body></html>`;

fs.mkdirSync(path.join(root, 'mock'), { recursive: true });
fs.writeFileSync(path.join(root, 'mock/index.html'), page);
console.log('mock/index.html', Math.round(page.length / 1024) + 'KB');
