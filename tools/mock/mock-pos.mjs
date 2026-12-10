// 校正パネルの再編案の個別モック： node tools/mock/mock-pos.mjs  →  mock/pos/index.html（git管理外）
// 案：① 指示テキストの「位置」を第一階層へ（文字つきボタン・アイコンは挿入／校正系で共通）、② 項目を トル／校正／修正／挿入 の4つに（モードの廃止）
// 左パネルの部品は packages/core/index.html・packages/core/style.css・packages/core/app.js（PI・SYMBOL_GROUPS）をそのまま使う
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const css = fs.readFileSync(path.join(root, 'packages/core/style.css'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'packages/core/app.js'), 'utf8');
const SYMBOL_GROUPS = new Function(`return ${appSrc.match(/const SYMBOL_GROUPS = (\[[\s\S]*?\n\]);/)[1]}`)();
const DEL_ITEMS = new Function(`return ${appSrc.match(/const DEL_ITEMS = (\[[^\]]*\]);/)[1]}`)();
const PI = new Function(`return ${appSrc.match(/const PI = (\{[\s\S]*?\n\});/)[1]}`)();
const T = (x, y, s, t, cls = '') => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${s}"${cls ? ` class="${cls}"` : ''}>${t}</text>`;

// ---------------------------------------------------------------- ① 位置アイコン案（挿入・トル・校正・修正のどれでも意味が変わらない絵）
// 赤い「あ」＝指示テキスト。標準＝指示箇所のすぐ下に直書き／引出し線＝引出し線の先（余白）に書く
const POS = [
  {
    id: 'A', name: 'A　行＋赤字（直下／引出し先）', note: '黒い「文字」が対象、赤い「あ」が指示。赤い○が指示箇所。印（取消線・∧）は描かないので、どの項目でも成り立ちます',
    std: T(12, 11, 10, '文字') + '<path d="M12 12.5v2.5" class="r"/>' + T(12, 22, 9, 'あ', 'rt'),
    lead: T(8, 22, 9, '文字') + '<circle cx="8" cy="14.5" r="1.3" class="r"/><path d="M9.2 13.5 L15 7 H16.5" class="r"/>' + T(20, 9.5, 8, 'あ', 'rt'),
  },
  {
    id: 'B', name: 'B　行＋赤いタグ', note: '指示を赤い枠（タグ）で表す。直下にくっつくか、離れて線でつながるかの違いが一目で分かる',
    std: '<path d="M2 8h20" stroke-width="3" opacity=".35"/><rect x="6" y="12.5" width="12" height="8" rx="1.5" class="r"/>' + T(12, 19.2, 7, 'あ', 'rt'),
    lead: '<path d="M2 20h12" stroke-width="3" opacity=".35"/><path d="M8 18 L14 10" class="r"/><rect x="13.5" y="2.5" width="9" height="7.5" rx="1.5" class="r"/>' + T(18, 8.8, 6.5, 'あ', 'rt'),
  },
  {
    id: 'C', name: 'C　ページと余白', note: '標準＝ページの中、引出し線＝ページの外（余白）に書く、という違いを絵にした案。文字認識なしPDFの説明にもなる',
    std: '<rect x="2" y="2.5" width="20" height="19" rx="1" stroke-width="1"/><path d="M5 7h14M5 11h14" stroke-width="2" opacity=".35"/>' + T(12, 18.5, 7.5, 'あ', 'rt'),
    lead: '<rect x="2" y="2.5" width="14" height="19" rx="1" stroke-width="1"/><path d="M5 7h8M5 11h8M5 15h8" stroke-width="2" opacity=".35"/><path d="M13 11 H18" class="r"/>' + T(20.3, 14, 7.5, 'あ', 'rt'),
  },
  {
    id: 'D', name: 'D　絵だけ（○と赤字）', note: '黒い文字を描かず、赤だけの最小の絵。小さくても潰れにくい。ボタンの文字（標準／引出し線）に説明を任せる',
    std: '<circle cx="12" cy="5.5" r="1.8" class="r"/><path d="M12 7.5v6" class="r"/>' + T(12, 21.5, 9, 'あ', 'rt'),
    lead: '<circle cx="5.5" cy="19" r="1.8" class="r"/><path d="M7 17.5 L14 7.5 H16.5" class="r"/>' + T(20, 10.2, 8.5, 'あ', 'rt'),
  },
];
const posBtn = (v, label, svg, sel, wide) => `<button class="${sel ? 'sel' : ''}"><svg viewBox="0 0 24 24">${svg}</svg>${wide ? `<span><b>${label[0]}</b><small>${label[1]}</small></span>` : `<span>${label}</span>`}</button>`;
const posRow = (set, cur, wide) => `<div class="seg tools${wide ? ' wide' : ''}">${posBtn('std', wide ? ['標準', '行の下に直書き'] : '標準', set.std, cur === 'std', wide)}${posBtn('leader', wide ? ['引出し線', '余白へ引出す'] : '引出し線', set.lead, cur === 'leader', wide)}</div>`;

// ---------------------------------------------------------------- ② 項目（トル／校正／修正／挿入）。文言は ボタンの文字に任せ、絵には入れない
const ITEMS = [
  ['del', 'トル', T(12, 16, 11, '文字') + '<path d="M2 12h20" class="r"/>'],
  ['sym', '校正', T(12, 16, 11, '文字') + '<rect x="1.5" y="4.5" width="21" height="14" class="r"/>'],
  ['edit', '修正', T(12, 12.5, 10, '文字') + '<path d="M2 8.5h20" class="r"/>' + T(12, 21.5, 8.5, 'あ', 'rt')],
  ['ins', '挿入', T(5.5, 15, 10, '文') + T(18.5, 15, 10, '字') + T(12, 7, 7.5, 'あ', 'rt') + '<path d="M9.5 21.5 L12 17 L14.5 21.5" class="r"/>'],
];
const itemRow = (cur, labeled = true) => `<div class="seg tools">${ITEMS.map(([v, n, svg]) => `<button class="${cur === v ? 'sel' : ''}" title="${n}"><svg viewBox="0 0 24 24">${svg}</svg>${labeled ? `<span>${n}</span>` : ''}</button>`).join('')}</div>`;

// 示し方：挿入は 記号のみ／縦線あり（位置に合わせて絵が変わる）、それ以外は 取消線／斜線／囲い
const insMarks = (place) => {
  const base = '<text x="5.5" y="14" text-anchor="middle" font-size="9">文</text><text x="18.5" y="14" text-anchor="middle" font-size="9">字</text><path d="M9.5 21.5 L12 17 L14.5 21.5" class="r"/>';
  const lead = place === 'leader';
  return [['none', base + (lead ? '<path d="M12 17 L14 3.5 H21.5" class="r"/>' : '')], ['vline', base + (lead ? '<path d="M12 17 V9.5 L14.5 3.5 H21.5" class="r"/>' : '<path d="M12 17 V3" class="r"/>')]];
};
const markRow = (item, place, cur) => {
  const list = item === 'ins' ? insMarks(place) : [['line', PI.line], ['diag', PI.diag], ['box', PI.box]];
  return `<div class="seg tools">${list.map(([v, svg]) => `<button class="${cur === v ? 'sel' : ''}"><svg viewBox="0 0 24 24">${svg}</svg></button>`).join('')}</div>`;
};

// ---------------------------------------------------------------- 最後の階層
const symBtn = (x, on) => `<button class="sym${on ? ' active' : ''}">${x}</button>`;
const lastBody = (item, tab) => {
  if (item === 'del') return `<div class="symside"><div class="symbody"><div class="symgrid">${DEL_ITEMS.map((x, i) => symBtn(x, i === 0)).join('')}</div></div></div>`;
  if (item === 'sym') {
    const cats = [...SYMBOL_GROUPS, ['登録', ['以下同', '要確認', 'ママ']]];
    const cur = cats.find(([n]) => n === tab) || cats[0];
    return `<div class="symside"><div class="symcats">${cats.map(([n]) => `<button class="${n === cur[0] ? 'sel' : ''}">${n}</button>`).join('')}</div><div class="symbody"><div class="symgrid">${cur[1].map((x, i) => symBtn(x, i === 1)).join('')}</div></div></div>`;
  }
  return `<div class="fl"><span class="fll"></span><textarea rows="2" placeholder="テキストを入れて、PDFをクリック"></textarea><span class="flc"></span></div>`;
};
const lastLabel = { del: '削除の指示', sym: '校正の指示', edit: '修正後のテキスト', ins: '挿入するテキスト' };

// ---------------------------------------------------------------- パネル全体の状態
// 「文字認識なし」の設定行：今は位置の下にあるが、位置が先頭になると項目が未定なので、示し方の下へ移す案
const noOcrRow = (item, place, mark) => {
  if (item === 'ins' && mark === 'vline') return '<div class="prow"><span>*文字認識なしの線設定</span><span><input type="number" value="12"> pt</span></div>';
  if (item && item !== 'ins' && place === 'std') return '<div class="prow"><span>*文字認識なしの距離</span><span><input type="number" value="2"> pt</span></div>';
  return '';
};
function panel({ set = POS[0], wide = false, place, item, mark, tab, noItems }) {
  const onItem = !!place, onMark = !!item, onLast = !!mark;
  const lv = (on, label, body) => `<div class="${on ? '' : 'off'}"><div class="lbl">${label}</div>${body}</div>`;
  return `<aside class="m-aside"><section id="secProof" class="ctx">
    ${lv(true, '指示テキストの位置', posRow(set, place, wide))}
    ${lv(onItem, '指示する項目', itemRow(item))}
    ${lv(onMark, '指示箇所の示し方', markRow(item || 'sym', place, mark) + noOcrRow(item, place, mark))}
    ${lv(onLast, onLast ? lastLabel[item] : '指示の内容', onLast ? lastBody(item, tab) : '<div class="m-empty">（最後の階層まで選ぶと入れられます）</div>')}
  </section></aside>`;
}
const card = (cap, note, body, w = 260) => `<div class="m-card" style="width:${w}px"><div class="m-cap">${cap}</div>${body}<div class="m-note">${note}</div></div>`;

// ---------------------------------------------------------------- ページ
const flow = [
  ['1　起動直後', '位置だけが選べる。以降はグレー。※位置を「標準」で選択済みにする案もあり（下の確認事項）', panel({})],
  ['2　位置を選んだ', '位置を選ぶと「項目」が選べる', panel({ place: 'std' })],
  ['3　トル → 取消線', '示し方（取消線・斜線・囲い）。標準のときだけ「文字認識なしの距離」が出る', panel({ place: 'std', item: 'del', mark: 'line' })],
  ['4　校正 → 囲い', '今の「校正指示」の一覧（分類＋指示）。登録はここだけ', panel({ place: 'std', item: 'sym', mark: 'box', tab: '体裁' })],
  ['5　修正 → 取消線', '修正後のテキストを入力（今の文言修正）', panel({ place: 'std', item: 'edit', mark: 'line' })],
  ['6　挿入・標準 → 縦線あり', '示し方は 記号のみ／縦線あり。縦線のときだけ「線設定」が出る', panel({ place: 'std', item: 'ins', mark: 'vline' })],
  ['7　挿入・引出し線 → 記号のみ', '位置が引出し線のとき、示し方の絵も引出し線つきになる（今と同じ）', panel({ place: 'leader', item: 'ins', mark: 'none' })],
];
const IMPACT = [
  ['状態・流れ', 'S.pMode（挿入／校正指示）を廃止。S.pItem に ins を足して del／sym／edit／ins の4つに。', 'app.js 154–157, 241–257（proofTyping・proofReady・proofTool・syncProof）、renderPanel の校正部分、クリック処理の case \'mode\'', '大'],
  ['階層の順序', '位置→項目→示し方→中身（4階層。いまは挿入4階層・校正指示5階層）。有効／グレーの条件（onPlace・onItem・onMark・onLast）を組み替え。', 'renderPanel（2234–2260 行付近）、index.html の secProof の並び', '大'],
  ['位置のアイコン', 'モード別（insStd・insLeader・fixStd・fixLeader）を共通の2枚に。ボタンに「標準」「引出し線」の文字を付ける（pTextBtns と同じ形）。', 'PI（insStd・insLeader・fixStd・fixLeader を置換）、pBtns→pTextBtns', '中'],
  ['項目のアイコン', '文言（トル・指示・修正）を絵から外し、ボタンの文字に任せる。挿入の絵を項目用に追加。PI.ins・PI.fix（モード用）は不要に。', 'PI.del・sym・edit・ins・fix', '中'],
  ['位置の意味のずれ', '挿入の標準は「行の下に∧、その上に文字」、校正系の標準は「クリックした位置の真下に直書き」で、同じ「標準」でも配置が違う。ボタンの説明文・ヒント・READMEを共通の言い方に揃える（配置そのものは今のまま）。', 'INS_HINT・symHint・TOOL_HINT.proof、ボタンの title、README 89', '中'],
  ['「文字認識なし」設定', '今は位置の下に出る（挿入の線設定／校正系の距離）。位置が先頭になると項目が未定なので、示し方の下へ移す。', 'index.html の rowInsLineH・rowFixSymH、renderPanel の show(...) 2行', '中'],
  ['キーと登録', 'D（トル）・K（修正）・登録の1〜9キー・自由入力は armSymbol が pMode=\'fix\' を前提にしている。位置が未選択だと完成しないので、既定の位置（標準など）を持たせるか、「位置を選んでください」と出す。I は「挿入」に直接入る案（今は校正を開くだけ）。', 'armSymbol（2290 行）、キー処理（2524–2527）、README 82', '中'],
  ['名前の重なり', 'ツールバーのグループ名「校正」と、項目の「校正」が同じ。パネルの見出し・ステータス文（「校正：左パネルで…」）・分類の見出し「校正指示」の言い方を整理（項目名は 校正 のまま、グループ側を変える案もあり）。', 'GROUPS・TOOL_NAME・panelTitle・status 文言・lblPLast', '小'],
  ['スタイル欄', '見本の種類を決める条件が pMode===\'ins\'（引出し線の挿入＝callout、校正指示＝symbol）。pItem===\'ins\' に読み替え。', 'app.js 1888', '小'],
  ['入力欄の見出し', '「挿入するテキスト」「修正後のテキスト」の切り替えを pItem で判定。', 'renderPanel 2262 付近', '小'],
  ['README', '階層の説明（「5つの階層」→4つ、モード→位置が先頭、項目が4つ）、キー表、PDFに文字がある所での置き方の説明。', 'README.md 82・88–94・118–120', '中'],
  ['デザインモック', 'proofCard の状態一覧（mode を持つ）を新しい階層に作り直し。実装したら本案はモックから外す。', 'tools/mock/mock.mjs 68–104', '小'],
  ['変わらないもの', '注釈の中身・書き出し・読み込み（pdfio.js）、取消線／斜線／囲い、挿入の ∧、登録、1〜9キーの割り当て、既存PDFの読み込み。自動確認（tools/cdp-test.mjs・smoke.js）は pMode・pPlace を参照していない。', '—', '—'],
];
const ASK = [
  ['位置の既定', '起動時に位置を「標準」で選択済みにするか（クリック1回減。位置を先頭に置くと、毎回の最初の選択になる）、またはいまの未選択のままか。'],
  ['項目のボタン', 'ラベルつき（トル・校正・修正・挿入の文字を付ける）か、絵だけか。モックは文字つき。'],
  ['「校正」の重なり', '項目名を校正のままにするか。グループ名（ツールバー）を「指示」などに変えるか。'],
  ['文字認識なし設定の置き場所', '示し方の下（モックの案）か、中身の下か。'],
  ['位置アイコン', 'A〜D のどれにするか（またはE：ラベルだけの2行ボタン）。'],
];

const page = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>校正パネルの再編案：位置を第一階層へ・項目を4つに（個別モック）</title>
<style>${css}</style>
<style>
html, body { display: block !important; height: auto !important; overflow: auto !important; background: #e5e7eb; }
body { margin: 0; padding: 18px 18px 40px; font-family: "Yu Gothic UI", "Meiryo", sans-serif; color: #222; }
h1 { font-size: 18px; margin: 0 0 4px; } h2 { font-size: 15px; margin: 26px 0 4px; } .m-s { margin: 0 0 12px; font-size: 12px; color: #555; line-height: 1.6; max-width: 880px; }
.m-row { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; }
.m-card { } .m-cap { font-size: 12px; font-weight: bold; margin-bottom: 6px; min-height: 18px; }
.m-note { font-size: 11px; color: #555; margin-top: 4px; line-height: 1.5; }
aside.m-aside { width: 256px !important; height: auto !important; box-sizing: border-box; border: 1px solid #e1e4e8; display: block !important; overflow: visible !important; background: #fff; padding: 8px; }
.m-hd { font-size: 11px; color: #666; margin: 8px 0 3px; }
.m-empty { font-size: 11px; color: #999; padding: 8px 4px; border: 1px dashed #ccc; border-radius: 4px; }
/* 横並びボタン（案D用ではなく、位置アイコン案の「絵＋2行ラベル」） */
.seg.tools.wide button { flex-direction: row; justify-content: flex-start; gap: 5px; padding: 4px 4px; text-align: left; }
.seg.tools.wide span { display: flex; flex-direction: column; line-height: 1.25; } .seg.tools.wide b { font-size: 11px; } .seg.tools.wide small { font-size: 9px; opacity: .75; }
.seg.tools.wide svg { flex: none; }
/* 洗い出しの表 */
table { border-collapse: collapse; font-size: 12px; background: #fff; max-width: 1100px; } th, td { border: 1px solid #d5d9df; padding: 6px 8px; text-align: left; vertical-align: top; line-height: 1.5; }
th { background: #f2f5f9; white-space: nowrap; } td:first-child { white-space: nowrap; font-weight: bold; } td:last-child { text-align: center; white-space: nowrap; } td:nth-child(3) { font-size: 11px; color: #555; }
ol { font-size: 12px; line-height: 1.7; max-width: 880px; } ol b { color: #1d5fd1; }
</style></head><body>
<h1>校正パネルの再編案：位置を第一階層へ・項目を4つに（個別モック）</h1>
<p class="m-s">① 指示テキストの<b>位置</b>（標準／引出し線）を第一階層に移し、<b>文字つきボタン</b>にします。位置が先頭になると挿入にも校正系にも共通になるため、絵は「ある文字に対して、赤い指示がどこに書かれるか」だけを描きます（取消線や∧は描かない）。
② 項目は <b>トル／校正／修正／挿入</b> の4つにし、いまの「挿入／校正指示」のモードをなくします。階層は <b>位置 → 項目 → 示し方 → 中身</b> の4つです。パネルの部品は実際の画面と同じものです（赤い「あ」＝指示テキスト）。</p>

<h2>① 位置のアイコン案（第一階層・文字つきボタン）</h2>
<p class="m-s">各案とも「標準を選んだとき」と「引出し線を選んだとき」を並べています。</p>
<div class="m-row">${POS.map((s) => card(s.name, s.note, `<aside class="m-aside"><div class="m-hd" style="margin-top:0">指示テキストの位置（標準を選択）</div>${posRow(s, 'std')}<div class="m-hd">引出し線を選択</div>${posRow(s, 'leader')}</aside>`)).join('')}
${card('E　絵＋2行ラベル（横並び・案Aの絵）', 'ボタンを横長にして、絵の右に「標準／行の下に直書き」のように一言説明を添える。文字が多い分、絵に頼らず意味が伝わる', `<aside class="m-aside"><div class="m-hd" style="margin-top:0">標準を選択</div>${posRow(POS[0], 'std', true)}<div class="m-hd">引出し線を選択</div>${posRow(POS[0], 'leader', true)}</aside>`)}
</div>

<h2>② 項目（トル・校正・修正・挿入）</h2>
<p class="m-s">位置の次の階層。絵から文言を外し、ボタンに文字を付けています。「校正」は今の「校正指示」（体裁・文字種・書体・登録）、「修正」は今の「文言修正」です。</p>
<div class="m-row">
${card('文字つき（モックの標準）', '4つが1行に収まる', `<aside class="m-aside">${itemRow('sym')}</aside>`)}
${card('絵だけ（参考）', '今のように絵だけ。ホバーで名前（title）が出る', `<aside class="m-aside">${itemRow('sym', false)}</aside>`)}
</div>

<h2>パネルの流れ（案A・位置アイコンは差し替え可）</h2>
<p class="m-s">階層が1つ減ります（校正指示は5→4階層）。挿入と校正系で同じ位置ボタンを使います。</p>
<div class="m-row">${flow.map(([c, n, b]) => card(c, n, b)).join('')}</div>

<h2>他に変更が必要になる部分（洗い出し）</h2>
<p class="m-s">コードを調べた範囲です。規模は 大＝構造が変わる／中＝複数箇所の書き換え／小＝1〜2行。</p>
<table><tr><th>項目</th><th>内容</th><th>場所</th><th>規模</th></tr>${IMPACT.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>

<h2>決めたいこと</h2>
<ol>${ASK.map(([a, b]) => `<li><b>${a}</b>：${b}</li>`).join('')}</ol>
</body></html>`;
fs.mkdirSync(path.join(root, 'mock/pos'), { recursive: true });
fs.writeFileSync(path.join(root, 'mock/pos/index.html'), page);
console.log('mock/pos/index.html', Math.round(page.length / 1024) + 'KB');
