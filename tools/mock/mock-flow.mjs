// 校正の操作の流れ（選択→指示箇所の設置→テキスト）の案の個別モック： node tools/mock/mock-flow.mjs  →  mock/flow/index.html（git管理外）
// 全体モック（tools/mock/mock.mjs）とは別のアーティファクト。部品は使わず、このファイルだけで完結する。案が決まって実装したら削除してよい
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = path.join(root, 'mock/flow');

const MARKS = { strike: ['取消線', 'S'], ul: ['下線', 'U'], box: ['囲み', 'B'], mk: ['マーカー', 'M'] };
const glyph = (k) => `<i class="g g-${k}">文字</i>`;

// メニューの行。on=現在の示し方（✓）、hot=いま指しているところ
const mrow = (k, { on, hot } = {}) =>
  `<div class="mi${on ? ' on' : ''}${hot ? ' hot' : ''}"><span class="chk">${on ? '✓' : ''}</span>${glyph(k)}<b>${MARKS[k][0]}</b><kbd>${MARKS[k][1]}</kbd></div>`;
const trow = ({ hot, dim } = {}) =>
  `<div class="mi${hot ? ' hot' : ''}${dim ? ' dim' : ''}"><span class="chk"></span><i class="g">✎</i><b>文字を入れる</b><kbd>Enter</kbd></div>`;
const menu = (rows) => `<div class="menu">${rows.join('')}</div>`;
const markMenu = (o = {}) => menu(Object.keys(MARKS).map((k) => mrow(k, { on: o.on === k, hot: o.hot === k })));
const unifiedMenu = (o = {}) => menu([...Object.keys(MARKS).map((k) => mrow(k, { on: o.on === k, hot: o.hot === k })), '<div class="msep"></div>', trow({ hot: o.textHot })]);
const caretMenu = (hot) => menu([`<div class="mi${hot ? ' hot' : ''}"><span class="chk"></span><i class="g g-ins">∧</i><b>挿入記号</b><kbd>I</kbd></div>`]);
const bar = () =>
  `<div class="bar">${Object.keys(MARKS).map((k, i) => `<span class="bi${i === 0 ? ' hot' : ''}">${glyph(k)}<small>${MARKS[k][0]}</small></span>`).join('')}</div>`;

const note = (state, text = '') =>
  `<div class="note ${state}">${state === 'ghost' ? '指示を入力<u class="cur"></u>' : state === 'edit' ? `${text}<u class="cur"></u>` : text}</div>`;
const plus = () => `<div class="plus">＋ 文字<kbd>Enter</kbd></div>`;

// PDFの一部の絵。mode: range（文字選択）／caret（文字カーソル）
function frame({ step, cap, mode = 'range', sel = false, caret = false, mark = null, pick = false, over = '' }) {
  const cls = ['tg', mode === 'caret' ? 'c' : '', sel ? 'sel' : '', mark && mark !== 'ins' ? `m-${mark}` : '', pick ? 'pick' : ''].join(' ');
  const inner = mode === 'range'
    ? `令和6年度${over}`
    : `${caret ? '<u class="caret"></u>' : ''}${mark === 'ins' ? '<u class="insmark">∧</u>' : ''}${over}`;
  const text = mode === 'range'
    ? `調査は<span class="${cls}">${inner}</span>に実施。`
    : `書類をご提出<span class="${cls}">${inner}</span>ください。`;
  return `<figure class="fr"><div class="pdfb"><div class="sk" style="width:80%"></div><div class="sk" style="width:58%"></div><div class="ln">${text}</div></div>
<figcaption><span class="chip s${step}">${['', '① 選択', '② 設置', '③ テキスト', '作り直し', '札', '文字なし確定', '後から'][step]}</span>${cap}</figcaption></figure>`;
}
const strip = (...f) => `<div class="strip">${f.join('<span class="arrow">→</span>')}</div>`;

const css = `
*{box-sizing:border-box}
body{margin:0;background:#eef0f3;color:#1f2328;font:14px/1.7 "Yu Gothic UI","Meiryo",system-ui,sans-serif}
.wrap{max-width:1180px;margin:0 auto;padding:28px 20px 60px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:17px;margin:34px 0 4px;padding-top:14px;border-top:2px solid #cfd4da}h3{font-size:14px;margin:18px 0 4px}
.lead{color:#57606a;margin:0 0 14px}
.card{background:#fff;border:1px solid #d8dde3;border-radius:10px;padding:14px 18px;margin:12px 0}
.card.ng{border-left:4px solid #d1242f}.card.ok{border-left:4px solid #1a7f37}.card.rec{border:2px solid #1d5fd1;background:#f4f8ff}
ul{margin:4px 0 4px 1.2em;padding:0}li{margin:2px 0}
.strip{display:flex;flex-wrap:wrap;align-items:flex-start;gap:6px;margin:10px 0}
.arrow{align-self:center;color:#8c959f;font-size:18px;margin-top:-52px}
.fr{margin:0;width:246px}
.pdfb{position:relative;height:266px;background:#fff;border:1px solid #cfd4da;border-radius:6px;padding:16px 16px 0;overflow:hidden}
.sk{height:8px;background:#e6e9ed;border-radius:4px;margin:0 0 8px}
.pdfb .ln{margin:34px 0 0;font-size:15px;line-height:1.8;white-space:nowrap;letter-spacing:.02em}
figcaption{font-size:12px;color:#444;margin-top:6px;line-height:1.55}
.chip{display:inline-block;margin-right:6px;padding:0 8px;border-radius:10px;font-weight:bold;font-size:11px;color:#fff}
.s1{background:#6e7781}.s2{background:#1d5fd1}.s3{background:#bf3989}.s4{background:#1a7f37}.s5{background:#0b7285}.s6{background:#6e7781}
.tg{position:relative}.tg.c{display:inline-block;width:0;height:22px;vertical-align:-5px}
.tg.sel{background:#b4d5ff}
.tg.pick{outline:1.5px dashed #1d5fd1;outline-offset:2px}
.m-strike{text-decoration:line-through;text-decoration-color:#e60012;text-decoration-thickness:2px}
.m-ul{text-decoration:underline;text-decoration-color:#e60012;text-decoration-thickness:2px;text-underline-offset:3px}
.m-box{outline:2px solid #e60012;outline-offset:1px;border-radius:2px}
.m-mk{background:rgba(255,230,0,.65)}
.caret{position:absolute;left:-1px;top:2px;height:21px;border-left:2px solid #1d5fd1;animation:bl 1s steps(2) infinite}
.insmark{position:absolute;left:-6px;top:16px;color:#e60012;font-weight:bold;font-size:15px;text-decoration:none}
@keyframes bl{50%{opacity:0}}
.cur{display:inline-block;width:0;height:1em;border-left:1.5px solid #1f2328;margin-left:1px;vertical-align:-2px;animation:bl 1s steps(2) infinite;text-decoration:none}
.menu,.bar,.plus,.note{font-size:12px;font-weight:normal;letter-spacing:0;text-decoration:none;line-height:1.5;color:#1f2328}
.menu{position:absolute;left:0;top:calc(100% + 6px);width:172px;background:#fff;border:1px solid #cfd4da;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.2);padding:4px;z-index:5}
.tg.c .menu{left:-96px}
.mi{display:flex;align-items:center;gap:6px;padding:3px 6px;border-radius:5px}
.mi.hot{background:#1d5fd1;color:#fff}.mi.hot kbd{color:#dbe7fb}.mi.dim{color:#9aa2ab}
.mi b{flex:1;font-weight:normal}.chk{width:12px;color:#1d5fd1;font-weight:bold}.mi.hot .chk{color:#fff}
kbd{display:none}
.msep{height:1px;background:#e1e4e8;margin:3px 2px}
.g{font-style:normal;display:inline-block;min-width:34px;text-align:center;font-size:11px;color:#1f2328}
.mi.hot .g{color:#fff}
.g-strike{text-decoration:line-through;text-decoration-color:#e60012;text-decoration-thickness:2px}
.g-ul{text-decoration:underline;text-decoration-color:#e60012;text-decoration-thickness:2px}
.g-box{outline:1.5px solid #e60012;outline-offset:1px;min-width:0;padding:0 2px;margin:0 6px}
.g-mk{background:#ffe600;color:#1f2328!important}
.g-ins{color:#e60012!important;font-weight:bold;font-size:13px}
.bar{position:absolute;left:-44px;top:calc(100% + 6px);display:flex;gap:2px;background:#fff;border:1px solid #cfd4da;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.2);padding:3px;z-index:5;white-space:nowrap}
.bi{display:flex;flex-direction:column;align-items:center;padding:3px 5px;border-radius:5px}.bi.hot{background:#dbe7fb}
.bi .g{min-width:0;font-size:12px}.bi small{font-size:9px;color:#57606a}
.plus{position:absolute;left:0;top:calc(100% + 8px);background:#1d5fd1;color:#fff;border-radius:13px;padding:2px 10px;white-space:nowrap;z-index:5}
.plus kbd{color:#dbe7fb}
.note{position:absolute;left:-2px;bottom:calc(100% + 9px);white-space:nowrap;color:#e60012;border:1px solid #e60012;background:#fff;padding:1px 7px;font-size:13px;border-radius:2px;z-index:4}
.note::after{content:"";position:absolute;left:14px;top:100%;height:8px;border-left:1px solid #e60012}
.note.ghost{border-style:dashed;color:#d98a90;border-color:#e60012}
.tg.c .note{left:-8px}

.ptr{position:absolute;width:15px;height:19px;left:26px;top:12px;z-index:9;pointer-events:none}
.fuda{position:absolute;left:0;top:calc(100% + 8px);display:flex;background:#fff;border:1px solid #1d5fd1;border-radius:14px;overflow:hidden;white-space:nowrap;font-size:11px;font-weight:normal;text-decoration:none;letter-spacing:0;z-index:5;box-shadow:0 3px 10px rgba(0,0,0,.15)}
.fb{padding:3px 10px;color:#1d5fd1}.fb+.fb{border-left:1px solid #b6c9ee;color:#57606a}.fb.hot{background:#1d5fd1;color:#fff}.fb+.fb.hot{background:#57606a;color:#fff}
.note.gb{left:-24px;border-style:dashed;color:#b86a70;padding:0;display:flex;overflow:hidden;cursor:default}
.note.gb span{padding:1px 7px}.note.gb .no{border-left:1px dashed #e6a0a6;color:#57606a;font-size:11px;display:flex;align-items:center}
.note.gb .hotn{background:#e60012;color:#fff}.note.gb .no.hotn{background:#57606a;color:#fff}
.dot{position:absolute;right:-11px;top:-13px;width:17px;height:17px;border-radius:50%;background:#1d5fd1;color:#fff;font-size:12px;line-height:17px;text-align:center;font-weight:bold;text-decoration:none;z-index:6}
.dot.hot{box-shadow:0 0 0 3px #b6c9ee}
.fr.wide{width:340px}
.mpanel{position:absolute;right:8px;top:12px;bottom:12px;width:112px;background:#f6f8fa;border:1px solid #d8dde3;border-radius:6px;padding:8px;font-size:11px}
.seg3{display:flex;margin:6px 0;border:1px solid #cfd4da;border-radius:5px;overflow:hidden}.seg3 span{flex:1;text-align:center;padding:2px 0;font-size:10px;background:#fff}.seg3 .on{background:#1d5fd1;color:#fff}
.pbtn{background:#fff;border:1px solid #1d5fd1;color:#1d5fd1;border-radius:5px;text-align:center;padding:3px;margin-top:6px}
table{border-collapse:collapse;width:100%;background:#fff;font-size:13px}
th,td{border:1px solid #d8dde3;padding:6px 9px;text-align:left;vertical-align:top}
th{background:#f3f5f7;font-size:12px}td.k{background:#fafbfc;font-weight:bold;white-space:nowrap}
td.hi{background:#eaf6ec}td.lo{background:#fdeeee}
.tag{display:inline-block;border:1px solid #1d5fd1;color:#1d5fd1;border-radius:4px;font-size:11px;padding:0 6px;margin-right:6px}
.pn{display:flex;gap:18px;flex-wrap:wrap}.pn>div{flex:1;min-width:300px}
`;

const sec = (id, title, idea, strips, pros, cons) => `
<h2 id="${id}">${title}</h2><p class="lead">${idea}</p>
${strips}
<div class="pn"><div class="card ok"><b>良い点</b><ul>${pros.map((x) => `<li>${x}</li>`).join('')}</ul></div><div class="card ng"><b>弱い点</b><ul>${cons.map((x) => `<li>${x}</li>`).join('')}</ul></div></div>`;


const ptr = '<svg class="ptr" viewBox="0 0 16 20"><path d="M2 1l11 10-5 1 3 6-2 1-3-6-4 4z" fill="#111" stroke="#fff" stroke-width="1"/></svg>';
const fudaA = (hot) => `<div class="fuda"><span class="fb${hot === 1 ? ' hot' : ''}">＋ 文字を入れる</span><span class="fb${hot === 2 ? ' hot' : ''}">文字なし</span></div>`;
const fudaB = (hot) => `<div class="note ghost gb"><span class="${hot === 1 ? 'hotn' : ''}">指示を入力…</span><span class="no${hot === 2 ? ' hotn' : ''}">文字なし</span></div>`;
const dot = (hot) => `<span class="dot${hot ? ' hot' : ''}">＋</span>`;
const panelFrame = (cap) => `<figure class="fr wide"><div class="pdfb"><div class="sk" style="width:45%"></div><div class="sk" style="width:32%"></div><div class="ln">調査は<span class="tg m-strike pick">令和6年度</span>に実施。</div>
<div class="mpanel"><b>指示の内容</b><div class="seg3"><span class="on">なし</span><span>標準</span><span>引出し</span></div><div class="pbtn">＋ 文字を入れる</div></div></div><figcaption><span class="chip s6">後から</span>${cap}</figcaption></figure>`;

const rangeSel = frame({ step: 1, cap: '文字をドラッグして選択（B）', sel: true });
const menuFr = frame({ step: 2, cap: '右クリック → 示し方4種だけのメニュー', sel: true, over: markMenu({ hot: 'strike' }) });
const placed = (over, cap, step = 5, extra = {}) => frame({ step, cap, mark: 'strike', pick: true, over, ...extra });
const typing = frame({ step: 3, cap: '入力枠が開き、そのまま入力', mark: 'strike', over: note('edit', '令和7年度') });
const done = (cap) => frame({ step: 6, cap, mark: 'strike' });

const SECS = `
<h2 id="entry">入口：選択から設置まで</h2>
<p class="lead">設置までは、これまでの案から2通り。どちらも設置直後は指示箇所が「選択された状態」になり、札が出る。</p>
${strip(rangeSel, menuFr, placed(fudaA(), '設置。指示箇所が選択状態で、札が出る'))}
${strip(frame({ step: 1, cap: '文字をドラッグして離すと、その場にバーが出る（設定でオン／オフ）', sel: true, over: bar() }), placed(fudaA(), '示し方を押すと設置。同じく札が出る'))}
<p class="lead">推奨は上段（右クリックメニュー）。下段のバーは、コピー目的の選択でも出るため、初期はオフの設定として足せる。</p>

<h2 id="pA">札パターンA　二択の札</h2>
<p class="lead">札に「＋文字を入れる」と「文字なし」の2つのボタンを並べる。いちばん素直で、押すだけで済む。</p>
${strip(placed(fudaA(), '札。選択中は出たまま。選択を外してもホバーで出る'), placed(fudaA(1) + ptr, '「＋文字を入れる」を押す'), typing)}
${strip(placed(fudaA(2) + ptr, '「文字なし」を押す'), done('確定。札は出ない（ホバーしても出ない）'), panelFrame('文字を足したくなったら、指示箇所を選び、左パネルの「文字を入れる」'))}
<div class="pn"><div class="card ok"><b>良い点</b><ul><li>ボタンに文字が書いてあり、迷わない</li><li>キーボードが不要</li></ul></div><div class="card ng"><b>弱い点</b><ul><li>入力枠とは別の見た目なので、押すと見た目がガラッと変わる</li><li>下の行の文字に重なる</li></ul></div></div>

<h2 id="pB">札パターンB　入力枠そのものを札にする</h2>
<p class="lead">札を、最終的に指示の文字が入る位置・見た目の「仮の枠」にする（点線）。枠を押せば入力に入り、枠の右端の「文字なし」で確定する。</p>
${strip(placed(fudaB(), '仮の枠（点線）が最終の位置に出る'), placed(fudaB(1) + ptr, '枠を押す'), typing)}
${strip(placed(fudaB(2) + ptr, '右端の「文字なし」を押す'), done('確定。枠は消える'), panelFrame('後から足すときは左パネル'))}
<div class="pn"><div class="card ok"><b>良い点</b><ul><li>札と入力枠が同じ場所・同じ形で、動きがつながる</li><li>どこに文字が入るかが先に見える</li></ul></div><div class="card ng"><b>弱い点</b><ul><li>枠が大きく、上の行に被りやすい（原稿が詰まっていると読めない）</li><li>通り道でホバーするたびに大きな枠が出る</li></ul></div></div>

<h2 id="pC">札パターンC　小さな＋バッジ。ホバー／選択で二択に展開</h2>
<p class="lead">未確定の指示箇所の端に、小さな「＋」を常に出しておく。ホバーまたは選択すると、Aの二択に展開する。文字なし確定でバッジも消える。</p>
${strip(frame({ step: 5, cap: '未確定の目印：端に小さな＋（常時）', mark: 'strike', over: dot() }), frame({ step: 5, cap: 'ホバー／選択でバッジが展開', mark: 'strike', pick: true, over: dot(true) + fudaA(1) + ptr }), typing)}
${strip(frame({ step: 5, cap: '「文字なし」を押す', mark: 'strike', pick: true, over: dot(true) + fudaA(2) + ptr }), done('確定。バッジも消える'), panelFrame('後から足すときは左パネル'))}
<div class="pn"><div class="card ok"><b>良い点</b><ul><li>普段は小さな＋だけで、原稿を邪魔しない</li><li>入れ忘れが、ひと目で見つかる（＋が残っている指示箇所）</li><li>iPhoneでは＋をタップするだけで展開できる</li></ul></div><div class="card ng"><b>弱い点</b><ul><li>展開に1手間かかる（ただし、設置直後は選択状態なので最初から展開済み）</li><li>＋は小さいので、当たり判定は見た目より大きくする必要がある</li></ul></div></div>

<h2 id="cmp">比較</h2>
<table><tr><th></th><th>A　二択の札</th><th>B　入力枠を札に</th><th>C　＋バッジ→展開</th></tr>
<tr><td class="k">普段の邪魔</td><td>ホバー時だけ</td><td class="lo">ホバー時に大きな枠</td><td class="hi">小さな＋のみ</td></tr>
<tr><td class="k">入力への連続性</td><td>別の見た目</td><td class="hi">そのまま入力枠になる</td><td>展開後はAと同じ</td></tr>
<tr><td class="k">ボタンの分かりやすさ</td><td class="hi">文字つきの2ボタン</td><td>枠＋小さな「文字なし」</td><td class="hi">展開後は文字つきの2ボタン</td></tr>
<tr><td class="k">密集した原稿</td><td>下の行に重なる</td><td class="lo">上の行に被りやすい</td><td class="hi">目立たない</td></tr>
<tr><td class="k">入れ忘れの見つけやすさ</td><td>ホバーしないと分からない</td><td>同左</td><td class="hi">＋が残っていれば未確定</td></tr>
<tr><td class="k">iPhone（ホバーなし）</td><td>選択で表示</td><td>選択で表示</td><td class="hi">＋をタップ</td></tr></table>

<div class="card rec"><span class="tag">推奨</span><b>パターンC（展開後はA）</b>
<ul><li>未確定の指示箇所には、小さな＋バッジが常に付く。文字なし確定か、文字入力で消える。</li><li>設置直後は選択状態なので、最初から二択に展開済み。押すだけで進める。</li><li>文字なし確定のあとは、札もバッジも出さない。文字を足すときは左パネルの「文字を入れる」。</li><li>キーボードは使わない。入力枠の中の文字入力だけが、キーボードを使う操作になる。</li></ul></div>
`;

const page = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>校正の操作の流れ案（選択→設置→テキスト）</title>
<meta name="claude:search" content="PDF校正ツールの操作の流れを比べる検討用ページ。文字認識PDFで、文字を選択し、取消線などの指示箇所を設置し、小さな札（ボタン）で文字を入れるか文字なしにするかを決める手順を、3つのパターンの画面イメージと比較表で見られる。校正ツールのUXモック、ワイヤーフレームに近い。">
<style>${css}</style></head><body><div class="wrap">
<h1>校正の操作の流れ案：選択 → 設置 → 札</h1>
<p class="lead">対象は文字認識PDFのみ。操作はマウス（タップ）だけで完結させ、キーボードは文字入力以外に使わない。</p>
<div class="card ok"><b>決まっていること</b><ul>
<li>①選択：A＝文字カーソル（挿入記号のみ）、B＝文字選択（取消線・下線・囲み・マーカー）</li>
<li>②設置：右クリックで、示し方だけの短いメニュー</li>
<li>③テキスト：未確定の取消線・挿入記号に「札」を出す。札で「文字を入れる」か「文字なし」を決める</li>
<li>文字なし確定のあとは、札を出さない。後から文字を足すときは左パネルから</li>
<li>下線・囲み・マーカーは、最初から文字なし（札なし）</li></ul></div>
${SECS}
</div></body></html>`;

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.html'), page);
console.log('mock/flow/index.html', (page.length / 1024).toFixed(0) + 'KB');
