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

.nt-in{position:absolute;left:0;bottom:100%;margin-bottom:2px;font-size:12px;line-height:1.3;color:#e60012;white-space:nowrap;font-weight:normal;text-decoration:none;letter-spacing:0}
.nt-in.gh{color:#d98a90;border-bottom:1px dashed #e6a0a6}
.ldr{position:absolute;left:26px;bottom:100%;width:22px;height:26px;overflow:visible;pointer-events:none}
.nt-lead{position:absolute;left:44px;bottom:calc(100% + 26px);border:1px solid #e60012;background:#fff;color:#e60012;padding:1px 6px;font-size:12px;line-height:1.5;white-space:nowrap;font-weight:normal;text-decoration:none;letter-spacing:0}
.nt-lead.gh{border-style:dashed;color:#d98a90;border-color:#e6a0a6}
.xp{position:absolute;left:-6px;top:calc(100% + 8px);display:flex;background:#fff;border:1px solid #1d5fd1;border-radius:12px;padding:2px;z-index:7;box-shadow:0 3px 10px rgba(0,0,0,.18);white-space:nowrap;font-weight:normal;text-decoration:none;letter-spacing:0;color:#1f2328}
.xp.st{position:static;display:inline-flex}
.xb{width:62px;padding:3px 2px 2px;border-radius:9px;text-align:center;font-size:9.5px;line-height:1.2;color:#374151}
.xb svg{display:block;width:32px;height:23px;margin:0 auto 1px}
.xb.hot{background:#1d5fd1;color:#fff}.xb.hot svg .bar{fill:#9fb7e8}
.xb .sy{display:block;font-size:17px;line-height:23px;font-weight:bold;color:#1d5fd1}.xb.hot .sy{color:#fff}
.xb.tx{padding:6px 8px;width:auto;font-size:11px}
.rb{position:absolute;width:30px;height:30px;border-radius:50%;background:#fff;border:1px solid #1d5fd1;box-shadow:0 3px 8px rgba(0,0,0,.2);z-index:8;font-size:10px;font-weight:normal;text-decoration:none;letter-spacing:0;color:#1f2328}
.rb svg{position:absolute;left:1px;top:3px;width:26px;height:20px}
.rb.hot{background:#1d5fd1}.rb.hot svg .bar{fill:#9fb7e8}
.rb em{position:absolute;left:34px;top:6px;font-style:normal;white-space:nowrap;background:#fff;border:1px solid #d8dde3;border-radius:9px;padding:0 6px;color:#374151}
.split{position:absolute;left:0;top:calc(100% + 8px);display:flex;background:#1d5fd1;color:#fff;border-radius:13px;font-size:11px;font-weight:normal;text-decoration:none;letter-spacing:0;z-index:7;white-space:nowrap;box-shadow:0 3px 8px rgba(0,0,0,.18)}
.split span{padding:3px 9px}.split span+span{border-left:1px solid #7ea3ea;padding:3px 7px}.split.st{position:static;display:inline-flex}
.dd{position:absolute;left:0;top:calc(100% + 34px);width:150px;background:#fff;border:1px solid #cfd4da;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.2);padding:3px;z-index:8;font-size:11px;font-weight:normal;text-decoration:none;letter-spacing:0;color:#1f2328}
.dd div{display:flex;align-items:center;gap:6px;padding:3px 6px;border-radius:5px}.dd .hot{background:#dbe7fb}.dd svg{width:30px;height:21px}
.bub{display:inline-flex;align-items:center;justify-content:center;width:22px;height:20px;background:#1d5fd1;border-radius:5px;color:#fff;font-size:13px;font-weight:bold;position:relative}
.lab{display:inline-block;background:#1d5fd1;color:#fff;border-radius:11px;padding:1px 9px;font-size:11px}
.dot.st{position:static;display:inline-block}
.demo{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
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
const dot = (hot) => `<span class="dot${hot ? ' hot' : ''}">＋</span>`;
const panelFrame = (cap) => `<figure class="fr wide"><div class="pdfb"><div class="sk" style="width:45%"></div><div class="sk" style="width:32%"></div><div class="ln">調査は<span class="tg m-strike pick">令和6年度</span>に実施。</div>
<div class="mpanel"><b>指示の内容</b><div class="seg3"><span>なし</span><span class="on">直書き</span><span>引出し</span></div><div class="pbtn">位置を変える</div></div></div><figcaption><span class="chip s6">後から</span>${cap}</figcaption></figure>`;

// ---- アイコン（結果の絵）。bar=原稿の文字の帯、赤い線=取消線
const BASE = '<rect class="bar" x="3" y="14" width="24" height="4" rx="1" fill="#d5d9de"/><path d="M3 16h24" stroke="#e60012" stroke-width="1.6"/>';
const PIC = {
  in: `<svg viewBox="0 0 30 22">${BASE}<text x="15" y="11" text-anchor="middle" font-size="9.5" fill="#e60012" font-weight="bold">あA</text></svg>`,
  lead: `<svg viewBox="0 0 30 22">${BASE}<rect x="14" y="1.5" width="14" height="7" fill="#fff" stroke="#e60012"/><path d="M15 8.5L9 14" stroke="#e60012" fill="none"/></svg>`,
  none: `<svg viewBox="0 0 30 22">${BASE}<circle cx="22" cy="7" r="4.5" fill="none" stroke="#6e7781"/><path d="M19 10l6-6" stroke="#6e7781"/></svg>`,
};
const SYM = { in: 'Ａ', lead: '↗Ａ', none: '∅' };
const LBL = { in: '直書き', lead: '引出し線', none: 'テキストなし' };
const KS = ['in', 'lead', 'none'];
// 展開した札（ピル）。style: pic（結果の絵）／sym（記号）／tx（文字のみ）、hot=いま指している番号（0〜2）
const xp = (style = 'pic', hot = -1, cls = '') => `<div class="xp ${cls}">${KS.map((k, n) =>
  `<div class="xb${style === 'tx' ? ' tx' : ''}${hot === n ? ' hot' : ''}">${style === 'pic' ? PIC[k] : style === 'sym' ? `<span class="sy">${SYM[k]}</span>` : ''}${k === 'none' && style === 'tx' ? 'テキストなし' : style === 'tx' ? LBL[k] : `<span>${LBL[k]}</span>`}</div>`).join('')}</div>`;
const rad = (hot = -1) => {
  const pos = ['left:calc(50% - 15px);bottom:calc(100% + 8px)', 'left:calc(100% + 14px);bottom:calc(100% + 22px)', 'left:calc(50% - 15px);top:calc(100% + 8px)'];
  return KS.map((k, n) => `<div class="rb${hot === n ? ' hot' : ''}" style="${pos[n]}">${PIC[k]}<em${n === 0 ? ' style="left:auto;right:34px"' : ''}>${LBL[k]}</em></div>`).join('');
};
// ページ上の指示の文字
const nIn = (t = '令和7年度', gh) => gh ? `<span class="nt-in gh">指示を入力</span>` : `<span class="nt-in">${t}<u class="cur"></u></span>`;
const LEADSVG = (gh) => `<svg class="ldr" viewBox="0 0 22 26"><path d="M20 0L2 26" stroke="${gh ? '#e6a0a6' : '#e60012'}" ${gh ? 'stroke-dasharray="3 2"' : ''} fill="none"/></svg>`;
const nLead = (t = '令和7年度', gh) => `${LEADSVG(gh)}<span class="nt-lead${gh ? ' gh' : ''}">${gh ? '指示を入力' : `${t}<u class="cur"></u>`}</span>`;

const fr = (step, cap, over = '', o = {}) => frame({ step, cap, mark: 'strike', pick: true, over, ...o });
const rangeSel = frame({ step: 1, cap: '文字をドラッグして選択（B）', sel: true });
const menuFr = frame({ step: 2, cap: '右クリック → 示し方4種のメニュー', sel: true, over: markMenu({ hot: 'strike' }) });
const placed = fr(5, '設置。未確定なので、端に小さな＋が出る', dot());
const rIn = fr(3, '直書き：指示箇所のすぐ上に、枠なしで文字が入る', nIn(), { pick: false });
const rLead = fr(3, '引出し線：離れた位置の枠に、引出し線でつなぐ', nLead(), { pick: false });
const rNone = frame({ step: 6, cap: 'テキストなし：指示箇所だけ。確定で＋も消える', mark: 'strike' });

const SECS = `
<h2 id="res">選んだ結果の見え方</h2>
<p class="lead">＋を押して選ぶのは、「文字をどこに置くか」の3択。直書き（文字だけ）、引出し線（枠＋線）、テキストなし。</p>
${strip(rIn, rLead, rNone)}

<h2 id="icon">出だしのボタンと、アイコンの案</h2>
<p class="lead">出だしは小さく簡素に。展開後の3択は、アイコンの作り方で印象が変わる。</p>
<div class="card"><b>出だしのボタン（未確定の指示箇所に付く）</b>
<div class="demo" style="margin:8px 0"><span class="dot st">＋</span> 丸＋（最小）　<span class="bub">＋</span> 吹き出し風＋　<span class="lab">＋文字</span> ラベル付き（意味が分かる。やや目立つ）</div></div>
<div class="card"><b>展開後の3択のアイコン</b>
<table style="margin-top:8px"><tr><th>型</th><th>見た目</th><th>特徴</th></tr>
<tr><td class="k">結果の絵（推奨）</td><td>${xp('pic', -1, 'st')}</td><td>押す前に仕上がりが想像できる。文字ラベルも添える</td></tr>
<tr><td class="k">記号</td><td>${xp('sym', -1, 'st')}</td><td>小さく収まる。ただし「↗Ａ」「∅」は初見では意味が伝わりにくい</td></tr>
<tr><td class="k">文字のみ</td><td>${xp('tx', -1, 'st')}</td><td>確実に読める。幅を取る</td></tr></table></div>

<h2 id="pA">展開パターンA　その場でピルに展開（結果の絵＋ラベル）</h2>
<p class="lead">＋を押すと、その場で横一列の3択に広がる。選ぶと閉じて、結果が入る。いちばん素直な形。</p>
${strip(rangeSel, menuFr, placed, fr(5, '＋を押すと、その場で3択に展開', xp('pic') + ptr), fr(5, '押して選ぶ（ここでは引出し線）', xp('pic', 1) + ptr), rLead)}
<div class="pn"><div class="card ok"><b>良い点</b><ul><li>出だしは＋だけで簡素、展開は1か所で完結</li><li>どれも1つ選ぶだけ。展開→選ぶの2クリック</li></ul></div><div class="card ng"><b>弱い点</b><ul><li>押す前は、結果を絵から想像するしかない</li><li>下の行に重なる</li></ul></div></div>

<h2 id="pB">展開パターンB　Aに、ホバーの仮プレビューを足す</h2>
<p class="lead">展開した3択の上にポインタを置くと、その結果が点線で先に見える。選ぶ前に、位置と見た目を確認できる（PC向け。iPhoneにはホバーがないので、Aと同じ）。</p>
${strip(fr(5, '直書きにポインタ → 点線で仮表示', xp('pic', 0) + nIn('', true) + ptr), fr(5, '引出し線にポインタ → 点線で仮表示', xp('pic', 1) + nLead('', true) + ptr), fr(5, 'テキストなしにポインタ → 仮表示なし', xp('pic', 2) + ptr))}
<div class="pn"><div class="card ok"><b>良い点</b><ul><li>押す前に結果が分かるので、押し直しが減る</li><li>直書きと引出し線の違いを、初めての人も自然に学べる</li></ul></div><div class="card ng"><b>弱い点</b><ul><li>ポインタを動かすたびに表示が変わり、落ち着かない人もいる</li><li>仮表示が上の行の文字と重なって見えることがある</li></ul></div></div>

<h2 id="pC">展開パターンC　放射状。ボタンの位置が、文字の置き場所に対応する</h2>
<p class="lead">＋を押すと、指示箇所の周りに丸いボタンが3つ開く。上＝直書き（文字が上に入る）、右上＝引出し線（離れた枠）、下＝テキストなし。位置を覚えれば、見ずに押せる。</p>
${strip(placed, fr(5, '＋を押すと、周りに3つ開く', rad() + ptr), fr(5, '上の丸を押すと直書き', rad(0) + ptr), rIn)}
<div class="pn"><div class="card ok"><b>良い点</b><ul><li>位置と結果が対応していて、慣れると速い</li><li>ボタンが小さな丸で、ピルより横幅を取らない</li></ul></div><div class="card ng"><b>弱い点</b><ul><li>指示箇所の周りの文字を隠す（特に上と右）</li><li>端や行の間が詰まった所では、開く向きを変える処理が要る</li><li>iPhoneでは、指で隠れて見づらい</li></ul></div></div>

<h2 id="pD">展開パターンD　分割ボタン。いちばん使う1つは1クリック</h2>
<p class="lead">出だしを「＋文字 ▾」の分割ボタンにする。主ボタンを押すと、直書きですぐ入力に入る。▾を押すと、その場に引出し線・テキストなしが開く。</p>
${strip(fr(5, '出だしは分割ボタン', '<div class="split"><span>＋ 文字</span><span>▾</span></div>'), fr(5, '▾を押すと、他の選択肢', '<div class="split"><span>＋ 文字</span><span>▾</span></div><div class="dd"><div>' + PIC.in + '直書き</div><div class="hot">' + PIC.lead + '引出し線</div><div>' + PIC.none + 'テキストなし</div></div>' + ptr), fr(5, '主ボタンを押せば、直書きで入力へ', '<div class="split"><span style="background:#0f4aa8;border-radius:13px 0 0 13px">＋ 文字</span><span>▾</span></div>' + ptr), rIn)}
<div class="pn"><div class="card ok"><b>良い点</b><ul><li>直書きが大半なら、1クリックで入力に入れる</li></ul></div><div class="card ng"><b>弱い点</b><ul><li>出だしが大きめで、「簡素に」からは外れる</li><li>テキストなしにするには、▾を開く手間が要る（毎回開くことになる指示だと逆に増える）</li></ul></div></div>

<h2 id="cmp">比較</h2>
<table><tr><th></th><th>A　ピル</th><th>B　A＋仮プレビュー</th><th>C　放射状</th><th>D　分割ボタン</th></tr>
<tr><td class="k">出だしの簡素さ</td><td class="hi">＋のみ</td><td class="hi">＋のみ</td><td class="hi">＋のみ</td><td class="lo">ラベル付きで大きめ</td></tr>
<tr><td class="k">直書きまでのクリック</td><td>2（展開→選ぶ）</td><td>2</td><td>2</td><td class="hi">1</td></tr>
<tr><td class="k">テキストなしまでのクリック</td><td>2</td><td>2</td><td>2</td><td class="lo">2（▾を開く）</td></tr>
<tr><td class="k">押す前に結果が分かる</td><td>絵で想像</td><td class="hi">仮表示で確認</td><td>位置で分かる</td><td>絵で想像</td></tr>
<tr><td class="k">原稿を隠す量</td><td>小</td><td>小＋仮表示</td><td class="lo">大</td><td>小</td></tr>
<tr><td class="k">iPhone</td><td class="hi">そのまま可</td><td>Aと同じ（仮表示なし）</td><td class="lo">指で隠れる</td><td class="hi">可</td></tr></table>

<div class="card rec"><span class="tag">推奨</span><b>A（結果の絵＋ラベルのピル）を基本に、PCだけBの仮プレビューを足す</b>
<ul><li>出だしは小さな＋。押すとその場でピルに展開し、直書き／引出し線／テキストなしを選ぶ。</li><li>アイコンは「結果の絵」型に文字ラベルを添える。絵だけ・記号だけにはしない。</li><li>設置直後は最初から展開済みにして、押す手間を省く。</li><li>Cは操作が楽しいが原稿を隠すので、候補から外してよいと思う。Dは「直書きが大半」と言い切れるなら有力。</li></ul></div>
`;

const page = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>校正の操作の流れ案（選択→設置→札）</title>
<meta name="claude:search" content="PDF校正ツールの操作の流れを比べる検討用ページ。文字認識PDFで、取消線などの指示箇所に付く小さな＋ボタンを押すと、その場で直書き・引出し線・テキストなしの3択に展開する画面を、4つのパターンとアイコン案で見られる。校正ツールのUXモック、ワイヤーフレームに近い。">
<style>${css}</style></head><body><div class="wrap">
<h1>校正の操作の流れ案：札の展開パターン</h1>
<p class="lead">対象は文字認識PDFのみ。操作はマウス（タップ）だけで完結させ、キーボードは文字入力以外に使わない。</p>
<div class="card ok"><b>決まっていること</b><ul>
<li>①選択（A＝文字カーソル、B＝文字選択）→ ②右クリックで示し方（4種）→ ③未確定の指示箇所に小さな＋が付く</li>
<li>＋を押すと、その場で展開して「直書き」「引出し線」「テキストなし」から選ぶ</li>
<li>選んだあとは、札もバッジも出ない。後から位置や文字を変えるときは左パネルから</li>
<li>下線・囲み・マーカーは、最初からテキストなし（＋なし）</li></ul></div>
${SECS}
</div></body></html>`;

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.html'), page);
console.log('mock/flow/index.html', (page.length / 1024).toFixed(0) + 'KB');
