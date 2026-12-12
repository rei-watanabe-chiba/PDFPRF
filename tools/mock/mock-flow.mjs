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
<figcaption><span class="chip s${step}">${['', '① 選択', '② 設置', '③ テキスト', '作り直し'][step]}</span>${cap}</figcaption></figure>`;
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
.s1{background:#6e7781}.s2{background:#1d5fd1}.s3{background:#bf3989}.s4{background:#1a7f37}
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
kbd{font:10px/1 monospace;color:#8c959f;margin-left:6px}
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

const rangeSel = frame({ step: 1, cap: '文字をドラッグして選択（B）', sel: true });

const SECS = sec('p1', '案1　③はメニューにしない：「＋文字」の小さな札を出す',
  '②は示し方だけの短いメニュー。③は、設置した指示箇所を選ぶと、すぐ下に「＋文字」の札が出る。クリック・Enter・ダブルクリックのどれでも入力に入る。メニューは出さないので、②との見た目の違いが気にならない。',
  strip(rangeSel,
    frame({ step: 2, cap: '右クリック → 示し方だけのメニュー', sel: true, over: markMenu({ hot: 'strike' }) }),
    frame({ step: 3, cap: '設置した指示箇所を選ぶと「＋文字」の札', mark: 'strike', pick: true, over: plus() }),
    frame({ step: 3, cap: 'そのまま入力', mark: 'strike', over: note('edit', '令和7年度') })),
  ['②は4項目で短く、混在しない', '③が「メニュー」ではなく「札」なので、②と別物でも違和感が出にくい', '右クリックが1回で済む（ドラッグ後は右クリック → 選ぶ → Enter の3操作）'],
  ['文字が要らない指示でも札が出続ける（選択を外せば消える）', '札の存在に気づかないと、Enterを知らないまま右クリックを探す', 'ドラッグ後の操作は3回で、案3・案4より多い']) +

  sec('p2', '案2　同じメニューが居続ける：②と③と作り直しを1つのメニューにする',
    '②のメニューを選んでも閉じない。選んだ示し方にその場で✓が付き、画面に仮設置される。続けて同じメニューの下段「文字を入れる」を押すと入力に入る。設置後に指示箇所を右クリックしたときも同じメニューが出て、現在の示し方に✓が付く。「別のメニューが出る」違和感がなく、作る・直す・文字を足すが1つの部品になる。',
    strip(rangeSel,
      frame({ step: 2, cap: '右クリック → 示し方4種＋区切り線の下に「文字を入れる」（常に同じ形）', sel: true, over: unifiedMenu({ hot: 'strike' }) }),
      frame({ step: 2, cap: '取消線を選ぶ → その場で仮設置。メニューは閉じず、✓が付く。他の種類に切り替えて見比べられる', sel: true, mark: 'strike', over: unifiedMenu({ on: 'strike', textHot: true }) }),
      frame({ step: 3, cap: '「文字を入れる」（Enter）→ 入力', mark: 'strike', over: note('edit', '令和7年度') }),
      frame({ step: 4, cap: '後から：指示箇所を右クリック → 同じメニュー。「下線」を選ぶと作り替わる', mark: 'strike', pick: true, over: unifiedMenu({ on: 'strike', hot: 'ul' }) })),
    ['作る・直す・文字を足す、が同じメニューで、覚えることが1つ', '試しに種類を切り替えて見比べられる（仮設置）', '長押しメニューにするだけでiPhoneにも持ち込める'],
    ['メニューが開いたままなので、画面を少し隠す', '文字が要らないときはEscで閉じる一手間', '「項目は混在させない」という指摘に対しては、区切り線で分けるだけ。見た目の分離にとどまる']) +

  sec('p3', '案3　③は入力枠が自動で開く（メニューは出さない）',
    '②は示し方だけのメニュー。取消線と挿入記号は、設置と同時に入力枠が開く（点線の仮の枠）。下線・囲み・マーカーは文字なしで確定し、必要なときだけ Enter／ダブルクリックで入力枠を開く。③にメニューが出ないので、②と見た目が似た別メニューになる問題が起きない。',
    strip(rangeSel,
      frame({ step: 2, cap: '右クリック → 示し方だけのメニュー', sel: true, over: markMenu({ hot: 'strike' }) }),
      frame({ step: 3, cap: '取消線を選ぶと、設置と同時に入力枠が開く', mark: 'strike', over: note('ghost') }),
      frame({ step: 3, cap: 'そのまま入力して確定', mark: 'strike', over: note('edit', '令和7年度') }),
      frame({ step: 2, cap: '下線・囲み・マーカーは枠なしで確定', mark: 'ul', pick: true })),
    ['ドラッグ後の操作は2回（右クリック → 選ぶ）で入力に入る', '現状の「引いたら自動でテキスト」の気持ちよさを保てる', '②が4項目のまま、混在もしない'],
    ['枠を自動で開く種類を決める必要がある（取消線・挿入記号だけ、など）', '文字なしで終えたいときは、空のままEscか外をクリック', '下線などに後から文字を足す入口が別に要る（Enter／ダブルクリック）']) +

  sec('p4', '案4　右クリックをやめ、選択を離したらその場に小さなバーが出る',
    '案3の②を、右クリックメニューから、選択直後に出る浮きバーに置き換える。ドラッグ後はバーの1クリックで示し方が決まり、そのまま入力枠が開く。右クリックでも同じバーが出る。',
    strip(frame({ step: 1, cap: '文字をドラッグして選択。離すとバーが出る', sel: true, over: bar() }),
      frame({ step: 3, cap: 'バーで取消線を押すと、設置＋入力枠', mark: 'strike', over: note('ghost') }),
      frame({ step: 3, cap: 'そのまま入力して確定', mark: 'strike', over: note('edit', '令和7年度') })),
    ['ドラッグ後は1クリックで入力に入る。最少', '右クリックを知らなくても見つけやすい', 'iPhoneの選択ポップオーバーとほぼ同じ形で作れる'],
    ['コピーなど、校正以外の目的で文字を選んだときもバーが出て邪魔になる（設定でオフにできる形が必要）', '「選択後は右クリック」という決めた流れからは外れる', 'バーの位置が、選択の端やページ端で見切れないよう調整が要る']);

const page = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>校正の操作の流れ案（選択→設置→テキスト）</title>
<meta name="claude:search" content="PDF校正ツールの操作の流れを比べる検討用ページ。文字認識PDFで、文字を選択し、取消線や下線などの指示箇所を設置し、指示のテキストを入れるまでの手順を、4つの案の画面イメージと比較表で見られる。校正ツールのUXモック、ワイヤーフレームに近い。">
<style>${css}</style></head><body><div class="wrap">
<h1>校正の操作の流れ案：選択 → 指示箇所の設置 → テキスト</h1>
<p class="lead">対象は文字認識PDFのみ。3段階（①選択 ②設置 ③テキスト）は決定済みで、②と③の「つなぎ方」を比べます。</p>

<div class="card ng"><b>いまの課題</b>
<ul><li>②のメニューに「テキスト付き」の組み合わせ項目まで入れると、項目が混在して長くなる</li>
<li>③で、設置した指示箇所を選ぶたびに②とは別のメニューが自動で出ると、見た目も動きも別物で違和感がある</li>
<li>右クリック → 選ぶ → 右クリック → 選ぶ、で操作回数が多い</li></ul></div>

<h2 id="common">共通のルール（①と②の前提）</h2>
<p class="lead">案によらず、①の状態で②の選択肢を絞る。A（文字カーソル）は挿入記号だけ、B（文字選択）は挿入記号以外の4種類。</p>
<div class="strip">
${frame({ step: 1, cap: 'A：文字の間をクリック → 縦線のカーソル', mode: 'caret', caret: true })}<span class="arrow">→</span>
${frame({ step: 2, cap: 'A：右クリック → 項目は「挿入記号」の1つだけ', mode: 'caret', caret: true, over: caretMenu(true) })}<span class="arrow">→</span>
${frame({ step: 3, cap: 'A：設置と同時に入力枠。項目が1つなので、メニューを省いて右クリックで即設置でもよい', mode: 'caret', caret: true, mark: 'ins', over: note('ghost') })}
</div>
<div class="strip">
${rangeSel}<span class="arrow">→</span>
${frame({ step: 2, cap: 'B：右クリック → 示し方の4種類だけ（挿入記号は出ない）', sel: true, over: markMenu({ hot: 'strike' }) })}
</div>

${SECS}

<h2 id="cmp">比較</h2>
<table><tr><th></th><th>（参考）いまの流れ</th><th>案1<br>札</th><th>案2<br>同じメニュー</th><th>案3<br>自動入力枠</th><th>案4<br>選択直後のバー</th></tr>
<tr><td class="k">②のメニュー項目</td><td>4＋文字付きの組み合わせ</td><td class="hi">4</td><td>4＋文字（区切り）</td><td class="hi">4</td><td class="hi">4</td></tr>
<tr><td class="k">ドラッグ後〜入力開始の操作<br>（文字付き）</td><td class="lo">4</td><td>3</td><td>3</td><td class="hi">2</td><td class="hi">1</td></tr>
<tr><td class="k">③と②の見た目の統一</td><td class="lo">別のメニュー</td><td class="hi">③はメニューでない</td><td class="hi">同じメニュー</td><td class="hi">③はメニューでない</td><td class="hi">③はメニューでない</td></tr>
<tr><td class="k">作り直しの入口</td><td>メニュー</td><td>②のメニューを再度開く</td><td class="hi">同じメニュー（✓付き）</td><td>②のメニューを再度開く</td><td>バーを再度出す</td></tr>
<tr><td class="k">文字なしで終えるとき</td><td>2操作</td><td>2操作</td><td>2操作＋Esc</td><td>下線等は2操作／取消線はEsc</td><td>バー1クリック（下線等）／取消線はEsc</td></tr>
<tr><td class="k">iPhoneへの持ち込み</td><td>―</td><td>長押し＋札</td><td>長押しメニュー</td><td class="hi">そのまま可</td><td class="hi">そのまま可</td></tr>
<tr><td class="k">いちばん弱い点</td><td>操作数・混在</td><td>Enterに気づきにくい</td><td>メニューが居座る</td><td>自動で出る枠の閉じ方</td><td>選択のたびにバーが出る</td></tr></table>

<div class="card rec"><span class="tag">推奨</span><b>案3を土台に、直す側だけ案2の考え方を借りる</b>
<ul><li><b>作る</b>：①選択 → 右クリック → 示し方4種（案3）。取消線と挿入記号は設置と同時に入力枠が開く。</li>
<li><b>文字を足す・直す</b>：設置済みの指示箇所を右クリックすると、同じ4項目のメニューに現在の示し方の✓が付いて出る（案2）。文字が未入力のときだけ、末尾に「文字を入れる」を足す。Enter／ダブルクリックでも入力に入る。</li>
<li><b>案4のバー</b>：初期はオフの設定として後から足せる。コピー用の選択とぶつかるため、最初から標準にはしない。</li>
<li><b>実装の見通し</b>：すでにある「指示の作り替え」（instrLevels）と、platform のフック（右クリック／長押し）の組み合わせで足りる見込み。③の入力枠の自動表示は、種類ごとの設定表（TYPE_INFO）に1項目足す形が合う。</li></ul></div>
</div></body></html>`;

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.html'), page);
console.log('mock/flow/index.html', (page.length / 1024).toFixed(0) + 'KB');
