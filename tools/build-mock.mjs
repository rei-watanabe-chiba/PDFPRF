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

// src/app.js の定義を読み取る
const appSrc = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
const readObj = (name) => new Function(`return ${appSrc.match(new RegExp(`const ${name} = (\\{[\\s\\S]*?\\n\\});`))[1]}`)();
const SYMBOL_GROUPS = new Function('SYM_INPUT', `return ${appSrc.match(/const SYMBOL_GROUPS = (\[[\s\S]*?\n\]);/)[1]}`)('修正'); // SYM_INPUT は一覧では「修正」と表示

const PI = readObj('PI');
const DEL_ITEMS = new Function(`return ${appSrc.match(/const DEL_ITEMS = (\[[^\]]*\]);/)[1]}`)();
const insMarkIcons = new Function('S', `${appSrc.match(/function insMarkIcons\(\) \{[\s\S]*?\n\}/)[0]}; return insMarkIcons();`);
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
let PROPOSALS = [];
// 注釈を選んだときの左パネル下部（propPanel）。app.js の renderProps の見た目をそろえた静的な写し
const markBtns = (cur) => [['line', '取消線'], ['diag', '斜線'], ['box', '囲い（四角囲み）']].map(([k, t]) => `<button data-v="${k}" title="${t}"${k === cur ? ' class="sel"' : ''}><svg viewBox="0 0 24 24">${PI[k]}</svg></button>`).join('');
const propStrike = (cur, withGroup) => `<h2>選択中：取消線</h2><section class="ctx"><div>
  ${withGroup ? '<div class="prow"><span class="hint">グループ（2件）：まとめて移動・削除</span><button>グループ解除</button></div>' : ''}
  <div class="lbl">修正位置の示し方</div><div class="seg tools">${markBtns(cur)}</div>
  <div class="hint">取消線・p.1</div>
  <label>レイヤー <select><option>赤字</option></select></label>
  <div class="hint">コメント（Acrobatのポップアップに表示）</div>
  <textarea></textarea>
  <div class="row"><button>${withGroup ? 'グループごと削除 (Del)' : '削除 (Del)'}</button></div></div></section>`;

// 校正パネル：app.js の renderPanel と同じ作りの静的な写し。st = { place, mark, tab, sym, up }（階層：位置→指示箇所の表示→内容）
const proofCard = (st) => {
  const { place, mark, sym } = st, tab = st.tab || 'text';
  const caret = mark === 'none' || mark === 'vline';
  const btns = (cur, list, on = true) => `<div class="seg tools">${list.map(([v, l, svg]) => `<button${cur === v ? ' class="sel"' : ''}${on ? '' : ' disabled'}><svg viewBox="0 0 24 24">${svg}</svg><span>${l}</span></button>`).join('')}</div>`;
  const [none, vline] = insMarkIcons({ pPlace: place, insUp: !!st.up }).map(([, , svg]) => svg);
  const tabs = [['text', 'テキスト', []], ['del', '削除', DEL_ITEMS], ...SYMBOL_GROUPS.map(([g, l]) => [g, g, l]), ['my', '登録', ['以下同', '要確認', 'ママ']]];
  const list = tabs.find(([k]) => k === tab)[2];
  const body = tab === 'text' ? '<textarea rows="2" placeholder="テキストを入れて、PDFをクリック"></textarea>'
    : `<div class="symgrid">${list.map((x) => `<button class="sym${sym === x ? ' active' : ''}">${x}</button>`).join('')}</div>${tab === 'my' ? '<div class="prow"><button class="small">＋ 追加</button><button class="small sym free">自由入力…</button></div>' : ''}`;
  const side = caret ? `<div class="prow"><span>記号の位置</span><div class="seg"><button${st.up ? '' : ' class="sel"'}>下付き</button><button${st.up ? ' class="sel"' : ''}>上付き</button></div></div>` : '';
  const line = mark === 'vline' ? '<div class="prow"><span>*文字認識なしの線設定</span><span><input type="number" value="12"> pt</span></div>' : '';
  const fix = mark && !caret && place === 'std' ? '<div class="prow"><span>*文字認識なしの距離</span><span><input type="number" value="2"> pt</span></div>' : '';
  return `<h2>校正</h2><section class="ctx">
    <div><div class="lbl">指示テキストの位置</div>${btns(place, [['std', '標準', PI.posStd], ['leader', '引出し線', PI.posLeader]])}</div>
    <div><div class="lbl">指示箇所の表示</div>${btns(mark, [['line', '横線', PI.line], ['diag', '斜線', PI.diag], ['box', '囲い', PI.box], ['none', '挿入', none], ['vline', '縦線', vline]])}${side}${line}${fix}</div>
    <div class="${mark ? '' : 'off'}"><div class="lbl">指示の内容</div><div class="symside"><div class="symcats">${tabs.map(([k, n]) => `<button class="${k === tab ? 'sel' : ''}">${n}</button>`).join('')}</div><div class="symbody">${body}</div></div></div></section>`;
};
const proofCards = [
  ['起動直後（位置＝標準）', proofCard({ place: 'std' }), '指示箇所の表示を選ぶまで、内容はグレー'],
  ...[['line', '取り消し（横線）'], ['diag', '取り消し（斜線）'], ['box', '囲い'], ['none', '挿入記号'], ['vline', '挿入記号＋縦線']].map(([m, n]) => [`表示＝${n}`, proofCard({ place: 'std', mark: m })]),
  ['引出し線＋挿入記号（上付き）', proofCard({ place: 'leader', mark: 'vline', up: true })],
  ...[['del', '削除', 'トル'], ...SYMBOL_GROUPS.map(([g, l]) => [g, g, l[0]]), ['my', '登録', '要確認']].map(([t, n, x]) => [`内容＝${n}`, proofCard({ place: 'std', mark: 'line', tab: t, sym: x })]),
];

// 案：入力欄を内容の最上段に常設し、グループは「入力欄に入れる雛形」にする。「削除」は「体裁」に統合し、体裁の中を小見出しで分ける
const FORM_SUBS = [['削除', ['トル', 'トルツメ', 'トル全角アキ', 'トル半角アキ']], ['アキ・ベタ', ['全角アキ', '半角アキ', 'ベタ', 'ツメ']], ['行・字下げ', ['改行', '追込', '１字下げ', '１字ツメ']]];
const GROUPS2 = [['体裁', null], ['文字種', SYMBOL_GROUPS[1][1]], ['書体', SYMBOL_GROUPS[2][1]], ['登録', ['以下同', '要確認', 'ママ']]];
const sb = (x, act) => `<button class="sym${act === x ? ' active' : ''}">${x}</button>`;
const contentBlock = ({ tab = '体裁', act, val = '', variant = 'A', sub = '削除', extra = '' }) => {
  const cats = GROUPS2.map(([k]) => `<button class="${k === tab ? 'sel' : ''}">${k}</button>`).join('');
  let body;
  if (tab !== '体裁') body = `<div class="m-flow">${GROUPS2.find(([k]) => k === tab)[1].map((x) => sb(x, act)).join('')}</div>${extra}`;
  else if (variant === 'A') body = FORM_SUBS.map(([n, l]) => `<div class="m-gl">${n}</div><div class="symgrid">${l.map((x) => sb(x, act)).join('')}</div>`).join('');
  else if (variant === 'B') body = FORM_SUBS.map(([n, l]) => `<div class="m-gl">${n}</div><div class="m-flow">${l.map((x) => sb(x, act)).join('')}</div>`).join('');
  else body = `<div class="seg m-sub">${FORM_SUBS.map(([n]) => `<button${n === sub ? ' class="sel"' : ''}>${n}</button>`).join('')}</div><div class="symgrid">${FORM_SUBS.find(([n]) => n === sub)[1].map((x) => sb(x, act)).join('')}</div>`;
  return `<div class="lbl">指示の内容</div>
    <textarea class="m-in" rows="1" placeholder="指示のテキスト（直接入力もできます）">${val}</textarea>
    <div class="symside"><div class="symcats">${cats}</div><div class="symbody">${body}</div></div>`;
};
const withContent = (html, block) => html.replace(/<div class="lbl">指示の内容<\/div>[\s\S]*?<\/section>/, `${block}</div></section>`);
const base = proofCard({ place: 'std', mark: 'line' });
const ALLG = [['体裁', FORM_SUBS.flatMap(([, l]) => l)], ['文字種', GROUPS2[1][1]], ['書体', GROUPS2[2][1]], ['登録', GROUPS2[3][1]]];
const tok = (x, act) => `<span class="m-tk${act === x ? ' on' : ''}">${x}</span>`;
const rail = (tab) => `<div class="symcats">${GROUPS2.map(([k]) => `<button class="${k === tab ? 'sel' : ''}">${k}</button>`).join('')}</div>`;
const inBox = (val, ph, arrow = true) => `<div class="m-combo"><textarea class="m-in" rows="1" placeholder="${ph}">${val}</textarea>${arrow ? '<span class="m-arr">▾</span>' : ''}</div>`;
// 体裁の中身：小見出しは行頭の薄い見出し語、項目は枠のない文字（選択中だけ色が付く）
const tokRows = (act) => FORM_SUBS.map(([n, l]) => `<div class="m-tr"><span class="m-tn">${n}</span>${l.map((x) => tok(x, act)).join('')}</div>`).join('');
const PH = '指示のテキスト（直接入力もできます）';
// 案G改：バッジは4つ（体裁・文字種・書体・登録）。どれも選んでいなければ全グループを出し、選んだバッジをもう一度押すと解除（＝全部表示）
const BADGES = ['体裁', '文字種', '書体', '登録'];
const MY = ['以下同', '要確認', 'ママ'];
const gBadges = (cur, vertical = false) => `<div class="m-bdr${vertical ? ' v' : ''}">${BADGES.map((n) => `<span class="m-bd${n === cur ? ' on' : ''}">${n}</span>`).join('')}</div>`;
const gRow = (x, { act, del = false } = {}) => `<div class="m-sr${act === x ? ' on' : ''}"><span>${x}</span>${del ? '<span class="m-x">×</span>' : ''}</div>`;
const gAdd = '<div class="m-sr m-add">＋ 項目追加</div>';
const subHead = (n) => `<div class="m-sh">${n}</div>`;
// 一覧の中身：cur＝選んだバッジ（なければ全グループ）。体裁だけ小見出し付き
const gRows = (cur, act, q = '') => {
  const keep = (x) => !q || x.includes(q);
  const body = (g) => g === '体裁' ? FORM_SUBS.map(([n, l]) => l.filter(keep).length ? subHead(n) + l.filter(keep).map((x) => gRow(x, { act })).join('') : '').join('')
    : g === '登録' ? MY.filter(keep).map((x) => gRow(x, { act, del: true })).join('') + gAdd
    : GROUPS2.find(([k]) => k === g)[1].filter(keep).map((x) => gRow(x, { act })).join('');
  return cur ? body(cur) : BADGES.map((g) => `<div class="m-gh">${g}</div>` + body(g)).join('');
};
const gList = (rows) => `<div class="m-lst">${rows}</div>`;
const gCard = (inner) => withContent(base, `<div class="lbl">指示の内容</div>${inner}`);
const subHeadB = (n) => `<div class="m-shb"><span class="m-pill s">${n}</span></div>`;
const gHeadB = (n) => `<div class="m-shb"><span class="m-pill">${n}</span></div>`;
// 一覧の中のグループ名は、見出し行ではなく小さなバッジで示す
const gRowsB = (cur, act, q = '') => {
  const keep = (x) => !q || x.includes(q);
  const body = (g, withSub) => g === '体裁' ? FORM_SUBS.map(([n, l]) => l.filter(keep).length ? (withSub ? subHeadB(n) : '') + l.filter(keep).map((x) => gRow(x, { act })).join('') : '').join('')
    : g === '登録' ? MY.filter(keep).map((x) => gRow(x, { act, del: true })).join('') + gAdd
    : GROUPS2.find(([k]) => k === g)[1].filter(keep).map((x) => gRow(x, { act })).join('');
  return cur ? body(cur, true) : BADGES.map((g) => (body(g, false).includes('m-sr') ? gHeadB(g) + body(g, false) : '')).join('');
};
const vCard = (val, cur, rows) => gCard(`${inBox(val, PH, false)}<div class="symside">${gBadges(cur, true)}<div class="symbody"><div class="m-lst m-l5">${rows}</div></div></div>`);
// 行の右端にバッジ：全グループ表示では所属グループ（青）、体裁を選んだときは小分類（グレー）。ほかのグループを選んだときはバッジなし
const rowC = (x, pill, { act, del = false, soft = false } = {}) => `<div class="m-sr${act === x ? ' on' : ''}"><span>${x}</span>${pill ? `<span class="m-pill r${soft ? ' s' : ''}">${pill}</span>` : ''}${del ? '<span class="m-x">×</span>' : ''}</div>`;
const gRowsC = (cur, act, q = '') => {
  const keep = (x) => !q || x.includes(q);
  const out = [];
  for (const g of BADGES) {
    if (cur && g !== cur) continue;
    if (g === '体裁') for (const [n, l] of FORM_SUBS) for (const x of l.filter(keep)) out.push(rowC(x, cur ? n : g, { act, soft: !!cur }));
    else if (g === '登録') for (const x of MY.filter(keep)) out.push(rowC(x, cur ? '' : g, { act, del: true }));
    else for (const x of GROUPS2.find(([k]) => k === g)[1].filter(keep)) out.push(rowC(x, cur ? '' : g, { act }));
  }
  if (!cur || cur === '登録') out.push(gAdd);
  return out.join('');
};
const cCard = (val, cur, rows) => gCard(`${inBox(val, PH, false)}<div class="symside">${gBadges(cur, true)}<div class="symbody"><div class="m-lst m-l5">${rows}</div></div></div>`);
// 案H：縦バッジ列をなくし、一覧だけにする。各行の左端にグループのバッジ。バッジを押すとそのグループに絞り込み（もう一度押すと解除）
const G5 = [['削除', FORM_SUBS[0][1]], ['体裁', [...FORM_SUBS[1][1], ...FORM_SUBS[2][1]]], ['文字種', GROUPS2[1][1]], ['書体', GROUPS2[2][1]], ['登録', MY]];
const GC = { 削除: '#fde2e2:#b42318', 体裁: '#e0ecff:#1d4fa8', 文字種: '#e3f4e6:#1f6b35', 書体: '#fff0d9:#8a5a00', 登録: '#ece4fa:#5b3aa0' };
const hRow = (g, x, { cur, act, color }) => {
  const [bg, fg] = GC[g].split(':');
  const on = cur === g;
  const st = color ? (on ? `background:${fg};color:#fff` : `background:${bg};color:${fg}`) : '';
  return `<div class="m-sr m-hr${act === x ? ' on' : ''}"><span class="m-pill l${on ? ' fil' : ''}${color ? ' c' : ''}" style="${st}">${g}</span><span>${x}</span>${g === '登録' ? '<span class="m-x">×</span>' : ''}</div>`;
};
const hRows = (cur, o = {}, q = '') => {
  const out = [];
  for (const [g, l] of G5) { if (cur && g !== cur) continue; for (const x of l.filter((v) => !q || v.includes(q))) out.push(hRow(g, x, { cur, ...o })); }
  if (!cur || cur === '登録') out.push('<div class="m-sr m-hr m-add"><span class="m-pill l ghost">登録</span><span>＋ 項目追加</span></div>');
  return out.join('');
};
const hCard = (val, rows, hint = '') => gCard(`${inBox(val, PH, false)}<div class="m-lst m-l5 m-wide">${rows}</div>${hint ? `<p class="hint">${hint}</p>` : ''}`);
// 案I：グループの切り替えは一覧の外のボタン。必ずどれか1つが選ばれている（「全部」はなし）。行のバッジはなし
const L = (g) => G5.find(([k]) => k === g)[1];
const iRows = (g, act, cols = 1) => {
  const items = L(g).map((x) => `<div class="m-sr m-ir${act === x ? ' on' : ''}"><span>${x}</span>${g === '登録' ? '<span class="m-x">×</span>' : ''}</div>`);
  if (g === '登録') items.push('<div class="m-sr m-ir m-add"><span>＋ 項目追加</span></div>');
  return `<div class="m-lst m-l5 m-wide${cols === 2 ? ' m-c2' : ''}">${items.join('')}</div>`;
};
const segG = (cur, cls = '') => `<div class="seg m-seg5 ${cls}">${G5.map(([k]) => `<button${k === cur ? ' class="sel"' : ''}>${k}</button>`).join('')}</div>`;
const pillG = (cur) => `<div class="m-bdr">${G5.map(([k]) => `<span class="m-bd${k === cur ? ' on' : ''}">${k}</span>`).join('')}</div>`;
const iCard = (inner) => gCard(inner);
PROPOSALS = [
  ['現状（体裁タブ）', proofCard({ place: 'std', mark: 'line', tab: '体裁', sym: '改行' }), '内容の外にテキスト入力欄（別セクション）、タブは6つ、項目は枠付きボタン'],
  ['案I-1：横のセグメント（入力欄とリストの間）', iCard(`${inBox('', PH, false)}${segG('体裁')}${iRows('体裁', '')}`), '5つ等幅の切り替え。必ずどれか1つが選ばれている。リストは1列で幅いっぱい（約5項目の高さ）。最も標準的で分かりやすい'],
  ['案I-2：横のセグメント＋リスト2列', iCard(`${inBox('', PH, false)}${segG('体裁')}${iRows('体裁', '', 2)}`), '同じ高さで2列にして、体裁の8項目がスクロールなしで見える。長い項目（トル全角アキ）は2列だと切れるので、削除グループだけ1列にする'],
  ['案I-3：バッジ形（丸い小さなボタン）', iCard(`${inBox('', PH, false)}${pillG('体裁')}${iRows('体裁', '')}`), 'セグメントより軽い見た目。5つが1行に収まる'],
  ['案I-4：縦タブ（左）', iCard(`${inBox('', PH, false)}<div class="symside"><div class="symcats">${G5.map(([k]) => `<button class="${k === '体裁' ? 'sel' : ''}">${k}</button>`).join('')}</div><div class="symbody">${iRows('体裁', '')}</div></div>`), '現状の縦タブに近い。縦に5つ並ぶ分、リストは幅が狭いが、高さは節約できない（縦タブが5つ分ある）'],
  ['案I-5：入力欄と同じ行にグループ選択（▾）', iCard(`<div class="m-one"><div class="m-sel">体裁 ▾</div>${inBox('', '指示のテキスト', false)}</div>${iRows('体裁', '')}`), 'グループ選択を入力欄の左に置いて1行にまとめる。ボタン行がなくなり最も低い。グループを変えるには1回押して選ぶ（ドロップダウン）'],
  ['案I-6：◀ ▶ で切り替え（ステッパー）', iCard(`${inBox('', PH, false)}<div class="m-step"><span class="m-sa">◀</span><b>体裁</b><span class="m-cnt">2/5</span><span class="m-sa">▶</span></div>${iRows('体裁', '')}`), '1行で前後のグループに送る。省スペースだが、目的のグループまで数回押す必要がある'],
  ['案I-7：切り替えをリストの下に', iCard(`${inBox('', PH, false)}${iRows('体裁', '')}${segG('体裁', 'm-below')}`), '入力欄とリストを近づけて、切り替えを補助的に下へ'],
  ['案I-1：登録を選択', iCard(`${inBox('要確認', PH, false)}${segG('登録')}${iRows('登録', '要確認')}`), '登録の行は右端に「×」。リストの末尾に「＋項目追加」'],
];

// 注記パネル：テキスト・図形・マーカー・線引き・付箋
const annoCard = (kind, sub) => {
  const hide = ['rowTextForm', 'rowShape', 'rowLineKind'].filter((r) => r !== { text: 'rowTextForm', shape: 'rowShape', line: 'rowLineKind' }[kind]);
  return '<h2>注記</h2>' + state('secAnno', { sel: { segAnno: kind, ...(kind === 'text' ? { segTextForm: sub } : kind === 'shape' ? { segShape: sub } : kind === 'line' ? { segLineKind: sub } : {}) }, hide });
};
// スタイルパネル：その種類で使えない項目はグレー。spec = { size, font, box, width, dash, off:[使えない項目], label }
const PALETTE = new Function(`return ${appSrc.match(/const PALETTE = (\[[\s\S]*?\]);/)[1]}`)();
const STYLE_CARDS = (() => {
  const off = (...g) => g;
  const mk = (title, spec, note = '') => [title, (() => {
    let h = raw('secStyle');
    const sel = (id, v) => { h = h.replace(new RegExp(`(<div class="(?:seg[^"]*|rb)" id="${id}"[^>]*>)([\\s\\S]*?)(</div>)`), (m, a, inner, c) => a + inner.replace(new RegExp(`<button data-v="${v}"`), `<button class="sel" data-v="${v}"`) + c); };
    if (spec.size) sel('stSize', spec.size); if (spec.font || !(spec.off || []).includes('Font')) sel('stFontFamily', spec.font || 'gothic'); if (spec.width) sel('stWidth', spec.width); sel('stDash', spec.dash || 'solid');
    if (spec.box) sel('stBox', spec.box);
    for (const g of spec.off || []) h = h.replace(`class="stg" id="stg${g}"`, `class="stg off" id="stg${g}"`);
    h = h.replace('<div class="palette" id="palColor"></div>', `<div class="palette"><div class="prow-pal">${PALETTE.map((c, i) => `<button class="sw${i === 0 ? ' sel' : ''}" style="background:${c}"></button>`).join('')}<button class="sw plus">＋</button></div></div>`).replace('id="lblColor">色<', `id="lblColor">${spec.label || '線の色'}<`).replace('<input id="stOpacity"', '<input value="100" id="stOpacity"');
    return '<h2>スタイル</h2><section class="ctx" id="secStyle">' + h.replace(/^<section[^>]*>/, '').replace('</section>', '').replace(/ id="(lblColor|stOpacity|palColor|stColorCustom|stReset|propPreview)"/g, '') + '</section>';
  })(), note];
  return [
    mk('テキストボックス：囲み＝線＋背景', { size: 10, box: 'bg', width: 1, label: '色（線と文字）' }, '線幅・線種は囲みがあるときだけ使える'),
    mk('テキストボックス：囲み＝線', { size: 7, font: 'mincho', box: 'line', width: 2.5, dash: 'dashed', label: '色（線と文字）' }),
    mk('テキストボックス：囲みなし', { size: 7, box: 'none', off: off('Width', 'Dash'), label: '色（線と文字）' }, '囲みなし。線幅・線種はグレー'),
    mk('引出し指示（校正指示・テキスト引出し線）', { size: 7, box: 'line', width: 1, label: '色（線と文字）' }, '引出し線があるので線幅・線種は常に使える。囲みは「線」と「線＋背景」の切り替え（「なし」は使えない）'),
    mk('矩形・楕円', { width: 2.5, off: off('Size', 'Font', 'Box'), label: '線の色' }, '塗りは廃止'),
    mk('直線・矢印・手書き', { width: 0.5, dash: 'dashed', off: off('Size', 'Font', 'Box'), label: '線の色' }),
    mk('取消線・下線・∧', { width: 1, off: off('Size', 'Font', 'Box', 'Dash'), label: '線の色' }),
    mk('マーカー・付箋', { off: off('Size', 'Font', 'Box', 'Width', 'Dash'), label: '色' }),
  ];
})();
const TOOLS = [
  ['校正', proofCards],
  ['スタイル（常に表示。使えない項目はグレー）', STYLE_CARDS.map(([t, h, n]) => [t, h, n])],
  ['注記', [
    ...['freetext', 'callout'].map((v) => [`テキスト：${v === 'freetext' ? 'ボックス' : '引出し線'}`, annoCard('text', v)]),
    ...[['line', '直線'], ['rect', '矩形'], ['ellipse', '楕円'], ['arrow', '矢印'], ['ink', '手書き']].map(([v, n]) => [`図形：${n}`, annoCard('shape', v)]),
    ['マーカー', annoCard('marker')],
    ['線引き：下線', annoCard('line', 'underline')], ['線引き：取消線', annoCard('line', 'strike')],
    ['付箋', annoCard('note')],
  ]],
  ['テキスト入力欄（左パネル）', [
    ['新規作成の直後・PDF上でも入力中', sec('入力中：引出し指示', `${tx({ label: '指示の文字', tag: '編集中・PDF上と同期', val: '修正後', focus: true })}`), 'PDF上にカーソル。左の欄にも同じ文字が出て、どちらで打っても反映される。欄をクリックしても確定しない'],
    ['何も選んでいないとき', `<h2>選択</h2>${raw('secAlt')}`, 'Alt 操作の案内'],
    ['選択したとき', sec('選択中：引出し指示', `${tx({ label: 'テキスト', tag: '確定済み', val: 'ここを直す', btns: false })}`), '打ち始めると「編集中」になり、PDF上の枠にも打つたびに反映'],
    ['次に置く文字（注記のテキスト・引出し線）', state('secNext', {}), '先に入れた文字でPDFに置く。空ならPDF上で入力。最近使った文字は押して入れる'],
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
h1 { font-size: 18px; margin: 0 0 4px; } body > h2 { font-size: 15px; margin: 26px 0 8px; border-bottom: 1px solid #c9ced6; padding-bottom: 4px; }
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
.m-gl { font-size: 10.5px; color: #666; margin: 6px 0 2px; } .m-aside textarea { width: 100%; box-sizing: border-box; }
.m-i { position: relative; display: inline-block; width: 14px; height: 14px; line-height: 14px; text-align: center; border-radius: 50%; background: #dbe6fb; color: #1d4fa8; font-size: 10px; cursor: help; margin-left: 2px; }
.m-pop { display: none; position: absolute; left: -4px; top: 18px; width: 190px; z-index: 5; background: #333; color: #fff; padding: 6px 8px; border-radius: 4px; font-size: 11px; font-weight: normal; line-height: 1.4; text-align: left; }
.m-i:hover .m-pop, .m-i:focus .m-pop { display: block; }
.m-d summary { font-size: 11px; color: #1d4fa8; cursor: pointer; margin: 6px 0 2px; }
.m-aside section[hidden] { display: block !important; }
.m-aside .off, .m-aside .stg.off { opacity: .4; pointer-events: none; }
.m-aside .psum { display: none; }
.m-aside .fl textarea { display: block; width: 100%; box-sizing: border-box; border: 0; outline: 0; background: none; padding: 8px 8px 14px; resize: none; }
.m-flow { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px; } .m-flow button.sym { width: auto; padding: 5px 7px; } .m-sub { margin: 0 0 6px; } .m-sub button { padding: 3px 4px; font-size: 10.5px; } .m-in { margin: 2px 0 6px; font-size: 12px; }
.m-combo { position: relative; } .m-combo .m-in { padding-right: 20px; } .m-arr { position: absolute; right: 6px; top: 4px; font-size: 11px; color: #555; }
.m-tr { font-size: 12px; line-height: 1.9; margin-bottom: 3px; } .m-tn { display: block; font-size: 10px; color: #888; line-height: 1.4; margin-top: 4px; }
.m-tk { display: inline-block; padding: 0 5px; margin-right: 1px; border-radius: 3px; color: #c00018; cursor: pointer; } .m-tk:hover { background: #eef3fc; } .m-tk.on { background: #1d5fd1; color: #fff; }
.m-pop2 { border: 1px solid #b9c2cf; border-radius: 4px; box-shadow: 0 4px 12px rgba(0,0,0,.18); background: #fff; padding: 6px; margin: -2px 0 6px; }
.m-sg { border: 1px solid #b9c2cf; border-radius: 4px; background: #fff; margin: -2px 0 6px; } .m-sr { display: flex; justify-content: space-between; padding: 4px 8px; font-size: 12px; color: #c00018; } .m-sr.on { background: #dbe7fb; } .m-sgg { color: #888; font-size: 10px; }
.m-bdr { display: flex; flex-wrap: wrap; gap: 3px; margin: 0 0 5px; } .m-bd { font-size: 10.5px; padding: 2px 8px; border: 1px solid #c8c8c8; border-radius: 10px; background: #fff; color: #555; cursor: pointer; } .m-bd.on { background: #1d5fd1; border-color: #1d5fd1; color: #fff; font-weight: bold; }
.m-lst { height: 140px; overflow-y: scroll; border: 1px solid #b9c2cf; border-radius: 4px; background: #fff; margin-bottom: 6px; } .m-lst .m-sr { padding: 3px 8px; } .m-sh { position: sticky; top: 0; background: #f2f5f9; color: #667; font-size: 10px; padding: 1px 8px; }
.m-bdr.v { flex-direction: column; width: 56px; flex: none; margin: 0; } .m-bdr.v .m-bd { text-align: center; } .m-bdr.m-sm { margin: 0 0 6px; }
.m-gh { position: sticky; top: 0; background: #e7edf6; color: #1d4fa8; font-size: 10.5px; font-weight: bold; padding: 2px 8px; }
.m-add { color: #1d5fd1; border-top: 1px dashed #c8d2e0; } .m-x { color: #999; font-size: 12px; cursor: pointer; } .m-sr .m-x { margin-left: auto; }
.m-tkn { display: flex; align-items: center; gap: 4px; border: 1px solid #aab; border-radius: 3px; padding: 2px 4px; background: #fff; margin-bottom: 5px; } .m-tkn .m-in { border: 0; flex: 1; margin: 0; padding: 2px; } .m-tg { font-size: 10.5px; background: #dbe7fb; color: #1d5fd1; border-radius: 9px; padding: 1px 7px; white-space: nowrap; font-weight: bold; }
.m-l5 { height: 126px !important; } .m-lst .m-shb { padding: 3px 6px 0; position: sticky; top: 0; background: #fff; }
.m-pill { display: inline-block; font-size: 9.5px; line-height: 1.5; padding: 0 7px; border-radius: 8px; background: #1d5fd1; color: #fff; font-weight: bold; } .m-pill.s { background: #e3e7ee; color: #556; }
.m-pill.r { margin-left: auto; font-size: 9px; padding: 0 6px; flex: none; } .m-pill.r + .m-x { margin-left: 6px; }
.m-wide { width: 100%; box-sizing: border-box; } .m-hr { gap: 6px; justify-content: flex-start !important; padding: 3px 6px !important; } .m-hr .m-x { margin-left: auto; }
.m-pill.l { width: 34px; flex: none; text-align: center; padding: 0; font-size: 9.5px; background: #e3e7ee; color: #556; cursor: pointer; box-sizing: border-box; } .m-pill.l.fil { background: #1d5fd1; color: #fff; } .m-pill.l.ghost { background: none; color: transparent; }
.m-seg5 { margin: 0 0 5px; } .m-seg5 button { flex: 1; padding: 4px 0; font-size: 11px; } .m-seg5.m-below { margin: 0 0 6px; }
.m-ir { padding: 3px 8px !important; } .m-c2 { display: grid; grid-template-columns: 1fr 1fr; align-content: start; } .m-c2 .m-ir { white-space: nowrap; }
.m-one { display: flex; gap: 4px; align-items: flex-start; } .m-one .m-combo { flex: 1; } .m-sel { font-size: 11px; border: 1px solid #99a; border-radius: 3px; padding: 3px 6px; margin: 2px 0 6px; background: #f4f6fa; white-space: nowrap; font-weight: bold; color: #1d4fa8; }
.m-step { display: flex; align-items: center; justify-content: space-between; border: 1px solid #c8c8c8; border-radius: 4px; padding: 3px 8px; margin: 0 0 5px; font-size: 12px; background: #f7f8fa; } .m-sa { color: #1d5fd1; cursor: pointer; } .m-cnt { color: #888; font-size: 10px; }
.m-aside .symgrid button.active, .m-aside .m-flow button.active { background: #1d5fd1; color: #fff; }
</style></head><body>
<h1>PDF校正ツール デザインモック</h1>
<p class="m-s">左パネルの部品・文言は実際の画面（src/index.html・src/style.css・src/app.js）から作っています。選択肢ごとの全パターンを並べています。更新: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC</p>
${PROPOSALS.length ? `<h2>検討中の案</h2>${row(PROPOSALS)}` : ''}
${TOOLS.map(([name, items]) => `<h2>${name}（${items.length}パターン）</h2>${row(items)}`).join('\n')}
</body></html>`;

fs.mkdirSync(path.join(root, 'mock'), { recursive: true });
fs.writeFileSync(path.join(root, 'mock/index.html'), page);
console.log('mock/index.html', Math.round(page.length / 1024) + 'KB');
