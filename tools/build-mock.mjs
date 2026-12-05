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

// ---- 検討中：赤字修正の指示の入れ方（引き出し線あり／なし）。ページ上のスケッチ（密集した行の例）
const LINES = ['令和六年度の事業計画書を作成し、', '関係各課へ送付してください。提出', '期限は四月末日までとなっておりま', 'す。なお、不明な点がありましたら', '総務課までお問い合わせください。'];
const CELL = 16, PITCH = 40, LM = 100, RM = 130, TOP0 = 34, NC = 16, PW = LM + NC * CELL + RM, PH = TOP0 + 5 * PITCH + 4;
const X = (c) => LM + c * CELL, Y = (l) => TOP0 + l * PITCH;
const RED = '#e60012';
const MARKS = [
  { l: 0, c: 3, n: 2, kind: 'fix', t: '修正後' }, { l: 1, c: 2, n: 2, kind: 'del', t: 'トル' }, { l: 2, c: 4, n: 2, kind: 'fix', t: '修正後' },
  { l: 3, c: 6, n: 2, kind: 'fix', t: '修正後' }, { l: 3, c: 12, n: 2, kind: 'del', t: 'トル' }, { l: 4, c: 1, n: 2, kind: 'fix', t: '修正後' }, { l: 4, c: 6, n: 2, kind: 'del', t: 'トル' },
];
const INS = { l: 1, c: 3, t: 'に' }; // 挿入（引き出し線なし：∧は行の下、文字は行の上）
const ab = (st, h = '') => `<div style="position:absolute;${st}">${h}</div>`;
const small = (x, y, t, o = '') => ab(`left:${x}px;top:${y}px;font-size:11px;line-height:12px;color:${RED};white-space:nowrap;${o}`, t);
function sketch(title, note, build) {
  const base = LINES.map((t, l) => ab(`left:${LM}px;top:${Y(l)}px;font-size:16px;line-height:16px;white-space:nowrap;color:#222`, t)).join('')
    + MARKS.map((m) => ab(`left:${X(m.c)}px;top:${Y(m.l) + 8}px;width:${m.n * CELL}px;border-top:1.5px solid ${RED}`)).join('')
    + `<svg style="position:absolute;left:${X(INS.c) - 5}px;top:${Y(INS.l) + 17}px" width="10" height="8"><path d="M0 8 L5 1 L10 8" fill="none" stroke="${RED}" stroke-width="1.3"/></svg>`
    + small(X(INS.c) - 5, Y(INS.l) - 14, INS.t, 'font-size:13px;line-height:13px;');
  return `<div class="m-card" style="width:${PW}px"><div class="m-cap">${title}</div><div style="position:relative;width:${PW}px;height:${PH}px;background:#fff;border:1px solid #c9ced6">${base}${build()}</div><div class="m-note">${note}</div></div>`;
}
const mid = (m) => X(m.c) + (m.n * CELL) / 2;
const leaderSketch = () => MARKS.map((m, i) => {
  const ax = mid(m), ay = Y(m.l), bx = ax + 22, by = ay - 24;
  return `<svg style="position:absolute;left:0;top:0" width="${PW}" height="${PH}"><line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by + 10}" stroke="${RED}" stroke-width="1"/></svg>`
    + ab(`left:${bx}px;top:${by}px;font-size:11px;line-height:14px;color:${RED};background:#fff;border:1px solid ${RED};padding:0 3px;white-space:nowrap`, m.t);
}).join('');
// 行間の直書き：∧とぶつかるときは横にずらす
const gapX = (m) => mid(m) + (m.l === INS.l && Math.abs(mid(m) - X(INS.c)) < 14 ? 22 : 0);
const gapSketch = () => MARKS.map((m) => small(gapX(m), Y(m.l) + 17, m.t, 'transform:translateX(-50%);')).join('');
const marginSketch = () => {
  const out = [];
  for (let l = 0; l < 5; l++) {
    const ms = MARKS.filter((m) => m.l === l);
    const left = ms.filter((m) => m.c + m.n / 2 < NC / 2), right = ms.filter((m) => m.c + m.n / 2 >= NC / 2);
    if (left.length) out.push(small(LM - 6, Y(l) + 2, left.map((m) => m.t).join('・'), 'transform:translateX(-100%);'));
    if (right.length) out.push(small(X(NC) + 6, Y(l) + 2, right.map((m) => m.t).join('・')));
  }
  return out.join('');
};
const circ = ['①', '②', '③', '④', '⑤', '⑥', '⑦'];
const numSketch = (marks, offset = 0) => marks.map((m, i) => small(X(m.c) + m.n * CELL - 2, Y(m.l) - 8, circ[i + offset], 'font-size:10px;')).join('');
const numList = (marks, offset = 0) => {
  const out = [];
  for (let l = 0; l < 5; l++) {
    const ms = marks.map((m, i) => [m, i]).filter(([m]) => m.l === l);
    if (ms.length) out.push(small(X(NC) + 6, Y(l) + 2, ms.map(([m, i]) => `${circ[i + offset]}${m.t}`).join(' ')));
  }
  return out.join('');
};
const crowded = (m) => MARKS.filter((x) => x.l === m.l).length >= 2;
const mixSketch = () => {
  const free = MARKS.filter((m) => !crowded(m)), busy = MARKS.filter(crowded);
  return free.map((m) => small(gapX(m), Y(m.l) + 17, m.t, 'transform:translateX(-50%);')).join('') + numSketch(busy) + numList(busy);
};
const insNote = '（挿入：∧は行の下、文字は行の上。赤字の指示と同じ行間を使う）';
const FIX_SKETCHES = [
  sketch('現状：引き出し線（印の右上へ）', '行が詰まっていると、引き出し線の箱が上の行の文字に重なる。隣の行の指示と線が交差しやすい。' + insNote, leaderSketch),
  sketch('案1：行間に直書き（印の真下）', '引き出し線なし。印のすぐ下に書くので対応は明確。ただし行間は挿入の∧・文字と共用なので、行間が狭いと重なる（上段＝上の行の指示、下段＝下の行の挿入文字に分け、∧とぶつかるときは横にずらす）。', gapSketch),
  sketch('案2：行端（左右の余白）に直書き', '印が行の左半分なら左余白、右半分なら右余白に、同じ行の高さで書く。同じ側に複数あるときは「・」で印の並び順に並べる。行間は使わないので挿入とぶつからない。同じ行に3つ以上は対応が分かりにくい。', marginSketch),
  sketch('案3：番号で対応（印に①、余白に①○○）', '印の右上に番号、余白に同じ番号の指示。密集していても取り違えにくい。印を見て余白を読みに行く手間が増える。', () => numSketch(MARKS) + numList(MARKS)),
  sketch('案4（おすすめ）：自動で使い分け', '空きのある行は「行間に直書き」、同じ行に複数ある・行間が詰まっているときだけ「番号＋余白」に自動で切り替え。どれも収まらなければ引き出し線に切り替える提案を出す。', mixSketch),
].join('');
const fixPanel = `<div class="m-card"><div class="m-cap">左パネル案：指示の入れ方</div><aside id="left" class="m-aside"><h2>赤字修正</h2><section class="ctx">
  <div class="lbl">指示の入れ方</div>
  <div class="seg tools"><button class="sel" title="引き出し線で余白へ"><svg viewBox="0 0 24 24"><text x="9" y="19" text-anchor="middle" font-size="10">字</text><line x1="2" y1="15.5" x2="16" y2="15.5" class="r"/><path d="M9 12 L16 6" class="r"/><text x="19.5" y="7.5" text-anchor="middle" font-size="6" class="rt">トル</text></svg><span>引出し線</span></button><button title="引き出し線なしで直接書く"><svg viewBox="0 0 24 24"><text x="12" y="14" text-anchor="middle" font-size="11">字</text><line x1="3" y1="10" x2="21" y2="10" class="r"/><text x="12" y="22" text-anchor="middle" font-size="7" class="rt">トル</text></svg><span>直書き</span></button></div>
  <div class="lbl">直書きの位置</div>
  <div class="seg"><button class="sel">自動</button><button>行間</button><button>行端</button><button>番号</button></div>
  <p class="hint">自動：行間に空きがあれば行間、なければ行端、密集していれば番号＋余白。入れた位置は、選んでから動かして直せます。</p></section></aside><div class="m-note">「直書き」を選んだときだけ「直書きの位置」が出る。引出し線のときは今までどおり。</div></div>`;
const FIX_NOTES = `<h3>一般の校正ルールの考え方（私の理解。JIS Z 8208 などの校正記号の趣旨で、お使いの社内ルールで要確認）</h3>
<table class="m-t"><tr><th>考え方</th><th>内容</th><th>この提案での扱い</th></tr>
<tr><td>本文に重ねて書かない</td><td>指示は本文の文字に重ねず、行間か版面の外（欄外）に書く。本文の文字は読める状態を保つ</td><td>案1・2・3とも文字の上には置かない。重なる位置は避ける</td></tr>
<tr><td>誤り箇所を印で特定</td><td>直す文字に取消線（または斜線・囲み）を引き、指示と結ぶ。トル・トルツメは印＋記号</td><td>印の形（横線・斜線・四角囲み）はそのまま。指示との結び方を選ぶ</td></tr>
<tr><td>引出し線は交差させない</td><td>同じ行に複数の指示があるときは、左右に振り分けて線を交差させない。余白に出すのが基本</td><td>案2は引出し線なしで同じ振り分け（行の左半分→左、右半分→右）を使う</td></tr>
<tr><td>印と指示を対応させる手段</td><td>（1）引出し線　（2）同じ行の高さ・近接　（3）番号　（4）色・印の形での区別</td><td>案1＝近接、案2＝行の高さ＋左右、案3＝番号。(4)は印の形が使えるが種類が少なく補助にとどめる</td></tr>
<tr><td>挿入記号とのすみ分け</td><td>挿入の∧と文字は行の上下の行間に書く。同じ行間に他の指示を入れるときは、位置を分ける</td><td>案1：行間を上段（上の行の指示）・下段（下の行の挿入文字）に分け、∧とぶつかるときは横にずらす。案2・3は行間を使わない</td></tr></table>
<h3>隣接する行に指示が多い場合の確認ポイント</h3>
<p class="m-s">・取り違えにくさ：案3（番号）＞案2（行端）＞案1（行間）＞引き出し線（交差しやすい）　・見た目の少なさ：案1＞案2＞案3　・挿入との相性：案2・3は行間を使わないので重ならない　→ 自動で使い分ける案4を提案します。<br>決めたいこと：①指示の入れ方の既定（引出し線／直書き）　②直書きの既定位置（自動のおすすめでよいか）　③番号の振り方（ページごとに①から／文書全体の通し番号）　④番号案を採るとき、Acrobat では指示がコメント（注釈）なので、番号は文字として指示の文頭に入る（例：「①修正後」）ことの了承</p>`;
const PROPOSAL_HTML = `<h2>検討中の案：赤字修正の指示の入れ方（引出し線なし・隣接行の対応）</h2><p class="m-s">下の5枚は同じ文章・同じ指示（修正4・トル3、挿入1）を使った比べです。印は赤の横線、指示は赤い小さい文字です。見た目のイメージで、実際の画面の描画ではありません。</p><div class="m-row">${fixPanel}${FIX_SKETCHES}</div>${FIX_NOTES}`;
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
.m-aside section[hidden] { display: block !important; }
</style></head><body>
<h1>PDF校正ツール デザインモック</h1>
<p class="m-s">左パネルの部品・ヒント文は実際の画面（src/index.html・src/style.css・src/app.js）から作っています。選択肢ごとの全パターンを並べています。更新: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC</p>
${PROPOSAL_HTML}
${TOOLS.map(([name, items]) => `<h2>${name}（${items.length}パターン）</h2>${row(items)}`).join('\n')}
</body></html>`;

fs.mkdirSync(path.join(root, 'mock'), { recursive: true });
fs.writeFileSync(path.join(root, 'mock/index.html'), page);
console.log('mock/index.html', Math.round(page.length / 1024) + 'KB');
