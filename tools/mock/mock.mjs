// モック（デザイン案）ページを作る： node tools/mock/mock.mjs  →  mock/main/index.html
// 左パネルの部品は packages/core/index.html と packages/core/style.css をそのまま使うので、他のツールと並べて比べられる。
// 案の中身はこのファイルの PROPOSALS を書き換える。できたページは claude.ai のアーティファクトとして置き、
// クラウド・ローカルのどちらからも同じURLで見る（更新は同じアーティファクトに上書き）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const html = fs.readFileSync(path.join(root, 'packages/core/index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'packages/core/style.css'), 'utf8');

// packages/core/app.js の定義を読み取る
const appSrc = fs.readFileSync(path.join(root, 'packages/core/app.js'), 'utf8');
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
  const { place, mark, sym } = st, tab = st.tab || '体裁';
  const caret = mark === 'none' || mark === 'vline';
  const btns = (cur, list, on = true) => `<div class="seg tools">${list.map(([v, l, svg]) => `<button${cur === v ? ' class="sel"' : ''}${on ? '' : ' disabled'}><svg viewBox="0 0 24 24">${svg}</svg><span>${l}</span></button>`).join('')}</div>`;
  const [none, vline] = insMarkIcons({ pPlace: place, insUp: !!st.up }).map(([, , svg]) => svg);
  const tabs = [['体裁', '体裁', [...DEL_ITEMS, ...SYMBOL_GROUPS[0][1]]], ...SYMBOL_GROUPS.slice(1).map(([g, l]) => [g, g, l]), ['my', '登録', ['以下同', '要確認', 'ママ']]];
  const list = tabs.find(([k]) => k === tab)[2];
  const row = (x, i) => `<div class="symrow${sym === x ? ' active' : ''}"><button class="sym">${x}</button>${tab === 'my' ? '<button class="del">×</button>' : ''}</div>`;
  const body = `<div class="symlist">${list.map(row).join('')}${tab === 'my' ? '<button class="symadd">＋ 項目追加</button>' : ''}</div>`;
  const inVal = sym || '';
  const side = caret ? `<div class="prow"><span>記号の位置</span><div class="seg"><button${st.up ? '' : ' class="sel"'}>下付き</button><button${st.up ? ' class="sel"' : ''}>上付き</button></div></div>` : '';
  const line = mark === 'vline' ? '<div class="prow"><span>*文字認識なしの線設定</span><span><input type="number" value="12"> pt</span></div>' : '';
  const fix = mark && !caret && place === 'std' ? '<div class="prow"><span>*文字認識なしの距離</span><span><input type="number" value="2"> pt</span></div>' : '';
  return `<h2>校正</h2><section class="ctx">
    <div><div class="lbl">指示テキストの位置</div>${btns(place, [['std', '標準', PI.posStd], ['leader', '引出し線', PI.posLeader]])}</div>
    <div><div class="lbl">指示箇所の表示</div>${btns(mark, [['line', '横線', PI.line], ['diag', '斜線', PI.diag], ['box', '囲い', PI.box], ['none', '挿入', none], ['vline', '縦線', vline]])}${side}${line}${fix}</div>
    <div class="${mark ? '' : 'off'}"><div class="lbl">指示の内容</div><div class="fl" style="margin-top:8px"><span class="fll">指示のテキスト</span><textarea rows="1" placeholder="空なら置いてからPDF上で入力">${inVal}</textarea></div><div class="symside"><div class="symcats">${tabs.map(([k, n]) => `<button class="${k === tab ? 'sel' : ''}">${n}</button>`).join('')}</div><div class="symbody">${body}</div></div></div></section>`;
};
const proofCards = [
  ['起動直後（位置＝標準）', proofCard({ place: 'std' }), '指示箇所の表示を選ぶまで、内容はグレー'],
  ...[['line', '取り消し（横線）'], ['diag', '取り消し（斜線）'], ['box', '囲い'], ['none', '挿入記号'], ['vline', '挿入記号＋縦線']].map(([m, n]) => [`表示＝${n}`, proofCard({ place: 'std', mark: m })]),
  ['引出し線＋挿入記号（上付き）', proofCard({ place: 'leader', mark: 'vline', up: true })],
  ...[['体裁', '体裁（削除を含む）', 'トル'], ['文字種', '文字種', '大文字'], ['書体', '書体', 'ゴシック'], ['my', '登録', '要確認']].map(([t, n, x]) => [`内容＝${n}`, proofCard({ place: 'std', mark: 'line', tab: t, sym: x })]),
  ['内容＝文字入力（定型を選んでいない）', proofCard({ place: 'std', mark: 'line', tab: '体裁' }), '入力欄は常に表示。定型を選ぶと入力欄にその文字が入り、打ち直すと文字入力になる'],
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
.m-tk { display: inline-block; padding: 0 5px; margin-right: 1px; border-radius: 3px; color: #c00018; cursor: pointer; } .m-tk:hover { background: #eef3fc; } .m-tk.on { background: #1d5fd1; color: #fff; }
.m-sg { border: 1px solid #b9c2cf; border-radius: 4px; background: #fff; margin: -2px 0 6px; } .m-sr { display: flex; justify-content: space-between; padding: 4px 8px; font-size: 12px; color: #c00018; } .m-sr.on { background: #dbe7fb; } .m-sgg { color: #888; font-size: 10px; }
.m-aside .symgrid button.active { background: #1d5fd1; color: #fff; }
</style></head><body>
<h1>PDF校正ツール デザインモック</h1>
<p class="m-s">左パネルの部品・文言は実際の画面（packages/core/index.html・packages/core/style.css・packages/core/app.js）から作っています。選択肢ごとの全パターンを並べています。更新: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC</p>
${PROPOSALS.length ? `<h2>検討中の案</h2>${row(PROPOSALS)}` : ''}
${TOOLS.map(([name, items]) => `<h2>${name}（${items.length}パターン）</h2>${row(items)}`).join('\n')}
</body></html>`;

fs.mkdirSync(path.join(root, 'mock/main'), { recursive: true });
fs.writeFileSync(path.join(root, 'mock/main/index.html'), page);
console.log('mock/main/index.html', Math.round(page.length / 1024) + 'KB');
