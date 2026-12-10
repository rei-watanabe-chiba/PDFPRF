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
const SYMBOL_GROUPS = new Function('SYM_INPUT', `return ${appSrc.match(/const SYMBOL_GROUPS = (\[[\s\S]*?\n\]);/)[1]}`)('修正'); // SYM_INPUT は一覧では「修正」と表示
const HINT = { ...readObj('TOOL_HINT'), ...readObj('INS_HINT') };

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
const PROPOSALS = [];
// 案：下部バーを廃止し、PDF画面の上にファイル名と表示倍率のバーを置く
const TOPBAR = (() => {
  const ico = (d) => `<svg viewBox="0 0 16 16">${d}</svg>`;
  const one = ico('<rect x="1.5" y="2.5" width="13" height="11" rx="1"/><path d="M4.5 6l1-.7V11M10 6l1-.7V11M8 7v.1M8 9.9v.1"/>');
  const fit = ico('<rect x="4.5" y="3.5" width="7" height="9"/><path d="M1 4V1h3M12 1h3v3M15 12v3h-3M4 15H1v-3"/>');
  const doc = ico('<path d="M3.5 1.5h6l3 3v10h-9z M9.5 1.5v3h3"/>');
  const zoom = '<button class="q">－</button><span class="sel">100% ▾</span><button class="q">＋</button>';
  const name = '<span class="nm">校正原稿_第3章_初校.pdf</span><span class="pg">12ページ</span>';
  const mode = '<span class="md">校正モード</span><span class="ch"><kbd>Alt</kbd>＋クリックで挿入／<kbd>Alt</kbd>＋ドラッグで指示</span>';
  const view = (bar, float = true) => `<div class="tp-view">${bar}${float ? `<div class="tp-float">${mode}</div>` : ''}<div class="tp-page"></div></div>`;
  return [
    ['案A　文字のボタン（おすすめ）', view(`<div class="tp">${name}<i></i>${zoom}<b></b><button>100%表示</button><button>全体表示</button></div>`), '言葉で書くので迷わない。モード表示はいまの位置（PDFの左上）のまま'],
    ['案B　アイコンのボタン', view(`<div class="tp">${doc}${name}<i></i>${zoom}<b></b><button class="q" title="100%表示 (Ctrl+0)">${one}</button><button class="q" title="1ページ全体を表示">${fit}</button></div>`), '幅を取らず、ファイル名が長く出せる。意味はマウスを乗せたときの説明で補う'],
    ['案C　モード表示も上のバーに入れる（2段）', view(`<div class="tp">${name}<i></i>${zoom}<span class="seg"><button>100%</button><button>全体</button></span></div><div class="tp sub">${mode}</div>`, false), 'PDFの上に何も重ならない。そのぶんPDFの表示が1段低くなる'],
  ].map(([t, v, note]) => `<div class="tp-v"><div class="m-cap">${t}</div>${v}<div class="m-note">${note}</div></div>`).join('');
})();
const TOPBAR_CSS = `
.tp-w { display: flex; flex-wrap: wrap; gap: 18px; } .tp-v { width: 640px; }
.tp-view { background: #8b9098; position: relative; } .tp-page { margin: 40px auto 0; width: 78%; height: 54px; background: #fff; } .tp.sub ~ .tp-page { margin-top: 8px; }
.tp { display: flex; align-items: center; gap: 5px; height: 36px; padding: 0 10px; background: #f6f7f9; border-bottom: 1px solid #d9dce1; font-size: 12px; color: #333; white-space: nowrap; }
.tp i { flex: 1; } .tp b { width: 1px; height: 18px; background: #c9ced6; margin: 0 4px; }
.tp .nm { font-weight: bold; overflow: hidden; text-overflow: ellipsis; } .tp .pg { color: #777; margin-left: 4px; }
.tp button { height: 25px; padding: 0 9px; border: 1px solid #c4c9d0; border-radius: 5px; background: #fff; font-size: 12px; } .tp button.q { width: 27px; padding: 0; }
.tp .sel { display: inline-block; line-height: 23px; padding: 0 8px; border: 1px solid #c4c9d0; border-radius: 5px; background: #fff; }
.tp .seg { display: inline-flex; margin-left: 8px; } .tp .seg button { border-radius: 0; } .tp .seg button:first-child { border-radius: 5px 0 0 5px; } .tp .seg button + button { border-left: 0; border-radius: 0 5px 5px 0; }
.tp-w svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.3; vertical-align: -2px; }
.tp-float { position: absolute; left: 8px; top: 44px; display: flex; gap: 8px; align-items: center; font-size: 11.5px; } .tp.sub { height: 32px; background: #fff; }
.tp-w .md { background: #fff; border: 1px solid #c4c9d0; border-radius: 6px; padding: 3px 10px; font-weight: bold; font-size: 12px; }
.tp-w .ch { background: rgba(255,255,255,.94); border: 1px solid #d5d9df; border-radius: 14px; padding: 3px 11px; font-size: 11.5px; }
.tp-w kbd { font: 600 10.5px sans-serif; background: #fff; border: 1px solid #b8bec7; border-bottom-width: 2px; border-radius: 4px; padding: 0 4px; }
`;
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

// 校正パネル：app.js の renderPanel と同じ作りの静的な写し。st = { place, mark, item, sym, tab }（階層：位置→項目→示し方→中身）
const proofCard = (st) => {
  const { place, mark, item, sym } = st;
  const ins = item === 'ins';
  const onItem = !!place, onMark = onItem && !!item, onLast = onMark && !!mark;
  const txt = (cur, list, on = true) => `<div class="seg tools">${list.map(([v, l, svg]) => `<button${cur === v ? ' class="sel"' : ''}${on ? '' : ' disabled'}><svg viewBox="0 0 24 24">${svg}</svg><span>${l}</span></button>`).join('')}</div>`;
  const ic = (cur, list, on) => `<div class="seg tools">${list.map(([v, svg]) => `<button class="${cur === v ? 'sel' : ''}"${on ? '' : ' disabled'}><svg viewBox="0 0 24 24">${svg}</svg></button>`).join('')}</div>`;
  const markList = ins ? insMarkIcons({ pPlace: place, insUp: !!st.up }).map(([v, , svg]) => [v, svg]) : [['line', PI.line], ['diag', PI.diag], ['box', PI.box]];
  const lbl = item === 'del' ? '削除の指示' : item === 'sym' ? '指示' : ins ? '挿入するテキスト' : item === 'edit' ? '修正後のテキスト' : '指示の内容';
  const typing = (ins && mark) || item === 'edit';
  let last = '';
  if (onLast && item === 'del') last = `<div class="symside"><div class="symbody"><div class="symgrid">${DEL_ITEMS.map((x) => `<button class="sym${sym === x ? ' active' : ''}">${x}</button>`).join('')}</div></div></div>`;
  else if (onLast && item === 'sym') {
    const cats = [...SYMBOL_GROUPS, ['登録', ['以下同', '要確認', 'ママ']]];
    const items = cats.find(([c]) => c === (st.tab || cats[0][0]))[1];
    const tabs = cats.map(([c]) => `<button class="${c === (st.tab || cats[0][0]) ? 'sel' : ''}">${c}</button>`).join('');
    const extra = (st.tab === '登録') ? '<div class="prow"><button class="small">＋ 追加</button><button class="small sym free">自由入力…</button></div>' : '';
    last = `<div class="symside"><div class="symcats">${tabs}</div><div class="symbody"><div class="symgrid">${items.map((x) => `<button class="sym${sym === x ? ' active' : ''}">${x}</button>`).join('')}</div>${extra}</div></div>`;
  } else if (typing) last = `<div class="lbl">${ins ? '挿入するテキスト' : '修正後のテキスト'}</div><textarea rows="2" placeholder="文字を入れて、PDFをクリック"></textarea>`;
  const rowSide = ins ? `<div class="prow"><span>記号の位置</span><div class="seg"><button${st.up ? '' : ' class="sel"'}>下付き</button><button${st.up ? ' class="sel"' : ''}>上付き</button></div></div>` : '';
  const rowIns = ins && mark === 'vline' ? '<div class="prow"><span>*文字認識なしの線設定</span><span><input type="number" value="12"> pt</span></div>' : '';
  const rowFix = item && !ins && place === 'std' ? '<div class="prow"><span>*文字認識なしの距離</span><span><input type="number" value="2"> pt</span></div>' : '';
  const itemList = [['del', '削除', PI.del], ['sym', '指示', PI.sym], ['edit', '修正', PI.edit], ['ins', '挿入', PI.ins]];
  return `<h2>校正</h2><section class="ctx">
    <div><div class="lbl">指示テキストの位置</div>${txt(place, [['std', '標準', PI.posStd], ['leader', '引出し線', PI.posLeader]])}</div>
    <div class="${onItem ? '' : 'off'}"><div class="lbl">指示する項目</div>${txt(item, itemList, onItem)}</div>
    <div class="${onMark ? '' : 'off'}"><div class="lbl">指示箇所の示し方</div>${ic(mark, markList, onMark)}${rowSide}${rowIns}${rowFix}</div>
    <div class="${onLast ? '' : 'off'}">${typing ? '' : `<div class="lbl">${lbl}</div>`}${last}</div></section>`;
};
const PN = { std: '標準', leader: '引出し線' }, MN = { line: '取消線', diag: '斜線', box: '囲い', none: '記号のみ', vline: '縦線あり' };
const proofCards = [
  ['起動直後（位置＝標準）', proofCard({ place: 'std' }), '位置は標準が選択済み。項目を選ぶまで次の階層はグレー'],
  ['位置＝引出し線', proofCard({ place: 'leader' })],
  ...[['del', '削除'], ['sym', '指示'], ['edit', '修正'], ['ins', '挿入']].map(([i, n]) => [`項目＝${n}（示し方は未選択）`, proofCard({ place: 'std', item: i }), '次の階層：指示箇所の示し方']),
  ...['std', 'leader'].flatMap((p) => ['none', 'vline'].map((m) => [`挿入：${PN[p]}＋${MN[m]}`, proofCard({ place: p, item: 'ins', mark: m }), m === 'vline' ? '縦線の高さ（文字認識なし用）の欄も出る。最後の階層（文字入力）まで有効' : '']))
  ,
  ['挿入：上付き＋縦線あり', proofCard({ place: 'std', item: 'ins', mark: 'vline', up: true }), '記号の位置＝上付き（横書きは∨、縦書きは列の右に＜）。下付きは縦書きなら列の左に＞'],
  ...['line', 'diag', 'box'].map((m) => [`削除：示し方＝${MN[m]}（中身は未選択）`, proofCard({ place: 'std', item: 'del', mark: m }), m === 'line' ? '削除の中身を選ぶまでPDFには入らない' : '']),
  ['削除：トル選択済み', proofCard({ place: 'leader', item: 'del', mark: 'box', sym: 'トル' }), '最後まで選んだので、PDFに入れられる'],
  ...SYMBOL_GROUPS.map(([c]) => [`指示：${c}`, proofCard({ place: 'std', item: 'sym', mark: 'box', tab: c, sym: c === SYMBOL_GROUPS[0][0] ? SYMBOL_GROUPS[0][1][0] : undefined })]),
  ['指示：登録', proofCard({ place: 'std', item: 'sym', mark: 'box', tab: '登録' })],
  ['修正：示し方＝取消線', proofCard({ place: 'std', item: 'edit', mark: 'line' }), '修正後のテキストの入力欄が最後の階層'],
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
.m-i { position: relative; display: inline-block; width: 14px; height: 14px; line-height: 14px; text-align: center; border-radius: 50%; background: #dbe6fb; color: #1d4fa8; font-size: 10px; cursor: help; margin-left: 2px; }
.m-pop { display: none; position: absolute; left: -4px; top: 18px; width: 190px; z-index: 5; background: #333; color: #fff; padding: 6px 8px; border-radius: 4px; font-size: 11px; font-weight: normal; line-height: 1.4; text-align: left; }
.m-i:hover .m-pop, .m-i:focus .m-pop { display: block; }
.m-d summary { font-size: 11px; color: #1d4fa8; cursor: pointer; margin: 6px 0 2px; }
.m-aside section[hidden] { display: block !important; }
.m-aside .off, .m-aside .stg.off { opacity: .4; pointer-events: none; }
.m-aside .psum { display: none; }
.m-aside .fl textarea { display: block; width: 100%; box-sizing: border-box; border: 0; outline: 0; background: none; padding: 8px 8px 14px; resize: none; }
.m-aside .symgrid button.active { background: #1d5fd1; color: #fff; }
${TOPBAR_CSS}</style></head><body>
<h1>PDF校正ツール デザインモック</h1>
<p class="m-s">左パネルの部品・ヒント文は実際の画面（src/index.html・src/style.css・src/app.js）から作っています。選択肢ごとの全パターンを並べています。更新: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC</p>
${PROPOSALS.length ? `<h2>検討中の案</h2>${row(PROPOSALS)}` : ''}
<h2>検討中：上部バー（下部バーは廃止）</h2>
<div class="tp-w">${TOPBAR}</div>
${TOOLS.map(([name, items]) => `<h2>${name}（${items.length}パターン）</h2>${row(items)}`).join('\n')}
</body></html>`;

fs.mkdirSync(path.join(root, 'mock'), { recursive: true });
fs.writeFileSync(path.join(root, 'mock/index.html'), page);
console.log('mock/index.html', Math.round(page.length / 1024) + 'KB');
