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

.tt{width:14px;height:14px;vertical-align:-2px;margin-right:4px;fill:none;stroke:#fff;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.dd{top:calc(100% + 36px)!important;width:160px!important}
.dd div{padding:2px 6px!important;gap:8px!important}.dd .hot{color:#1d5fd1}
.dd svg{width:36px!important;height:25px!important;flex:none}
.sheet td{vertical-align:middle;text-align:center}.sheet svg{display:block;margin:0 auto}
.sheet .big svg{width:72px;height:50px}.sheet .small svg{width:28px;height:20px}
.sheet td.k{text-align:left}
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
const R = '#e60012';
// ---- アイコン4パターン。KS＝直書き・引出し線・テキストなし
const ICONS = {
  P1: { // 結果の絵（赤い取消線つき）
    vb: '0 0 30 22', c: 'g',
    in: `<rect x="3" y="14" width="24" height="4" rx="1" fill="#d5d9de"/><path d="M3 16h24" stroke="${R}" stroke-width="1.6"/><text x="15" y="11" text-anchor="middle" font-size="9.5" fill="${R}" font-weight="bold">あA</text>`,
    lead: `<rect x="3" y="14" width="24" height="4" rx="1" fill="#d5d9de"/><path d="M3 16h24" stroke="${R}" stroke-width="1.6"/><rect x="14" y="1.5" width="14" height="7" fill="#fff" stroke="${R}"/><path d="M15 8.5L9 14" stroke="${R}" fill="none"/>`,
    none: `<rect x="3" y="14" width="24" height="4" rx="1" fill="#d5d9de"/><path d="M3 16h24" stroke="${R}" stroke-width="1.6"/><circle cx="22" cy="7" r="4.5" fill="none" stroke="#6e7781"/><path d="M19 10l6-6" stroke="#6e7781"/>`,
  },
  P2: { // 線画（UIの色。取消線は水平線で表す）
    vb: '0 0 30 22', c: 'l',
    in: '<path d="M3 16h24"/><path d="M8 11h14M8 6.5h9"/>',
    lead: '<path d="M3 18h24"/><rect x="13" y="3" width="14" height="7" rx="1"/><path d="M14 10l-6 8"/>',
    none: '<path d="M3 16h24"/><rect x="8" y="4" width="14" height="7" rx="1" stroke-dasharray="2.5 2"/><path d="M6 14L24 2"/>',
  },
  P3: { // 「Ｔ」の変化形（出だしボタンのアイコンと同じ系統）
    vb: '0 0 30 22', c: 'l',
    in: '<path d="M8 4.5h14M15 4.5v13M12 17.5h6"/>',
    lead: '<rect x="12" y="2.5" width="16" height="11" rx="1.5"/><path d="M16 6h8M20 6v5M18.5 11h3"/><path d="M13 13.5L6 19.5"/><circle cx="5" cy="20" r="1.2"/>',
    none: '<path d="M8 4.5h14M15 4.5v13M12 17.5h6" opacity=".45"/><path d="M5 19L25 3"/>',
  },
  P4: { // ミニ版面（文字の行と、置かれる位置を縮図で示す）
    vb: '0 0 40 28', c: 'g',
    base: `<rect x=".8" y=".8" width="38.4" height="26.4" rx="2" fill="#fff" stroke="#cfd4da"/><rect x="5" y="5" width="30" height="2.6" rx="1" fill="#d5d9de"/><rect x="5" y="19" width="30" height="3.2" rx="1" fill="#d5d9de"/><path d="M8 20.6h17" stroke="${R}" stroke-width="1.8"/>`,
    in: `<rect x="8" y="14" width="13" height="2.6" rx="1" fill="${R}"/>`,
    lead: `<rect x="22" y="9.5" width="13" height="5.5" fill="#fff" stroke="${R}"/><path d="M23 15l-6 4.5" stroke="${R}" fill="none"/>`,
    none: `<path d="M26 13l8 4M34 13l-8 4" stroke="#9aa2ab" stroke-width="1.2"/>`,
  },
};
const KS = ['in', 'lead', 'none'];
const LBL = { in: '直書き', lead: '引出し線', none: 'テキストなし' };
const icon = (pat, k) => { const d = ICONS[pat]; const body = (d.base || '') + d[k]; return `<svg viewBox="${d.vb}" ${d.c === 'l' ? 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"' : ''}>${body}</svg>`; };

const TICON = '<svg class="tt" viewBox="0 0 20 20"><path d="M3 5V3.5h11V5M8.5 3.5v11M6 14.5h5M15.5 10v6M13 13h5"/></svg>';
const split = (hotMain) => `<div class="split"><span${hotMain ? ' style="background:#0f4aa8;border-radius:13px 0 0 13px"' : ''}>${TICON}テキスト</span><span>▾</span></div>`;
const dd = (pat, hot) => `<div class="dd">${KS.map((k, n) => `<div${hot === n ? ' class="hot"' : ''}>${icon(pat, k)}${k === 'in' ? '直書き<small style="color:#8c959f;margin-left:auto">既定</small>' : LBL[k]}</div>`).join('')}</div>`;
const fr = (step, cap, over = '', o = {}) => frame({ step, cap, mark: 'strike', pick: true, over, ...o });
const ctx = (pat, hot) => fr(5, `パターン${pat.slice(1)}`, split() + dd(pat, hot) + ptr);

const PATS = [
  ['P1', '結果の絵（赤）', '原稿の文字の帯と赤い取消線を描き、文字の置かれ方まで絵にする', '押す前に仕上がりが分かる。赤が校正の色として馴染む', '絵が細かく、小さいと潰れやすい。メニューの他の部分が青系だと、赤が浮く'],
  ['P2', '線画（UIの色）', '同じ内容を1色の線で描く。ホバーで青く反転する', 'UIに馴染む。取消線の位置関係も伝わる', '何の絵か、少し読み解く必要がある'],
  ['P3', 'Ｔの変化形', '出だしボタンの「Ｔ」を、そのまま変化させる。Ｔ／枠＋引出し線のＴ／斜線を引いたＴ', '出だしのアイコンと系統が揃い、意味が1つの記号で続く。小さくても崩れない', '取消線との位置関係は描かれない（ラベルで補う）'],
  ['P4', 'ミニ版面', '原稿の縮図の上に、文字の置き場所を描く', '位置の違いがいちばん明確', '大きめの表示が必要で、一覧が縦に伸びる。細部は小さいと読めない'],
];

const SECS = `
<h2 id="btn">出だしのボタン（案1：Ｔ＋ テキスト ▾）</h2>
<p class="lead">未確定の指示箇所に付く。主ボタンを押すと直書きで入力へ。▾を押すと、引出し線・テキストなしの選択肢が開く。</p>
${strip(fr(5, '出だし。主ボタンは、既存のテキストツールと同じ「Ｔ」の絵', split()), fr(5, '▾を押すと開く（下の4パターンのどれかの絵が入る）', split() + dd('P3', 1) + ptr))}

<h2 id="sheet">展開後のアイコン4パターン</h2>
<p class="lead">3つの選択肢「直書き」「引出し線」「テキストなし」の絵を、4つの作り方で描いた。上が2倍、下が実寸に近い大きさ。</p>
<table class="sheet"><tr><th>パターン</th>${KS.map((k) => `<th>${LBL[k]}</th>`).join('')}<th>特徴</th></tr>
${PATS.map(([id, name, desc]) => `<tr><td class="k" rowspan="2"><b>${id.slice(1)}　${name}</b></td>${KS.map((k) => `<td class="big">${icon(id, k)}</td>`).join('')}<td rowspan="2" style="text-align:left">${desc}</td></tr><tr>${KS.map((k) => `<td class="small">${icon(id, k)}</td>`).join('')}</tr>`).join('')}</table>

<h2 id="ctx">実際の展開の見え方（引出し線にポインタを置いた状態）</h2>
${strip(...PATS.map(([id]) => ctx(id, 1)))}
<table><tr><th></th><th>良い点</th><th>弱い点</th></tr>
${PATS.map(([id, name, , good, bad]) => `<tr><td class="k">${id.slice(1)}　${name}</td><td class="hi">${good}</td><td class="lo">${bad}</td></tr>`).join('')}</table>

<div class="card rec"><span class="tag">推奨</span><b>パターン3（Ｔの変化形）</b>
<ul><li>出だしボタンの「Ｔ」から、そのまま続く絵なので、「同じテキストの置き方の違い」だと分かる。</li><li>線画1色で小さくても崩れず、ホバーの反転も自然。</li><li>位置関係の細かい説明は、文字ラベル（直書き・引出し線・テキストなし）に任せる。</li><li>位置の違いをもっと伝えたいなら、パターン4を、初回だけ表示する説明用に使う手もある。</li></ul></div>
`;

const page = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>校正の操作の流れ案（展開後のアイコン）</title>
<meta name="claude:search" content="PDF校正ツールの操作の流れを比べる検討用ページ。未確定の指示箇所に付くテキスト用の分割ボタンを開いたときの、直書き・引出し線・テキストなしの3つの選択肢のアイコンを、4つの作り方で見比べられる。校正ツールのUXモック、アイコン案に近い。">
<style>${css}</style></head><body><div class="wrap">
<h1>校正の操作の流れ案：展開後のアイコン</h1>
<p class="lead">対象は文字認識PDFのみ。操作はマウス（タップ）だけで完結させ、キーボードは文字入力以外に使わない。</p>
<div class="card ok"><b>決まっていること</b><ul>
<li>①選択（A＝文字カーソル、B＝文字選択）→ ②右クリックで示し方（4種）→ ③未確定の指示箇所に、分割ボタンが付く</li>
<li>出だしは「Ｔ＋ テキスト ▾」。主ボタン＝直書きで入力へ、▾＝引出し線／テキストなし</li>
<li>選んだあとは、ボタンは出ない。後から位置や文字を変えるときは左パネルから</li>
<li>下線・囲み・マーカーは、最初からテキストなし（ボタンなし）</li></ul></div>
${SECS}
</div></body></html>`;

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.html'), page);
console.log('mock/flow/index.html', (page.length / 1024).toFixed(0) + 'KB');
