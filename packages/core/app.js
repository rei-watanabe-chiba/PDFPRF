// pdf.js は古いブラウザにも対応した legacy 版を同梱して使う（ネット接続不要）
import * as pdfjsLib from '../../node_modules/pdfjs-dist/legacy/build/pdf.mjs';
import {
  importPdf, exportPdf, layoutText, fitText, calloutJoint, calloutDotR, arrowHead, caretPoints, strikeLine, markShapes, textWidth, FIX_MARKS, TEXT_TYPES, MARK_TYPES, INSTR_TYPES, TYPE_INFO, SUBJ, fillOf, dashArray, strokeW, padOf, LINE_H, DEFAULT_LAYER, DEFAULT_COLOR,
} from './pdfio.js';

// ---------------------------------------------------------------- pdf.js の準備
// 単一HTML版（build.mjs で作成）では、ワーカーと日本語用の CMap・標準フォントをHTMLに埋め込んである。
// 開発時（npm run dev のサーバーで /pc/ ・/iphone/ を開く）は node_modules から読み込む。
const PDFJS = '../node_modules/pdfjs-dist/';
const EMB = globalThis.PROOF_EMBED || null;
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
class EmbeddedCMapReaderFactory {
  async fetch({ name }) {
    const d = EMB.cmaps[name];
    if (!d) throw new Error('CMap がありません: ' + name);
    return { cMapData: b64(d), isCompressed: true };
  }
}
class EmbeddedStandardFontDataFactory {
  async fetch({ filename }) {
    const d = EMB.fonts[filename];
    if (!d) throw new Error('標準フォントがありません: ' + filename);
    return b64(d);
  }
}
// ワーカー：Blob から作る。作れない・動かない環境では画面側のスレッドで処理する（遅くなるが動く）
function setupWorker() {
  if (!EMB) { pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'legacy/build/pdf.worker.mjs'; return Promise.resolve(); }
  const fallback = (why) => {
    console.warn('pdf.js ワーカーを使えないため、画面側で処理します', why || '');
    if (!globalThis.pdfjsWorker) (0, eval)(globalThis.PROOF_WORKER_SRC);
    pdfjsLib.GlobalWorkerOptions.workerPort = null;
  };
  return new Promise((resolve) => {
    let w;
    try {
      w = new Worker(URL.createObjectURL(new Blob([globalThis.PROOF_WORKER_SRC], { type: 'text/javascript' })));
    } catch (err) { fallback(err); resolve(); return; }
    // 起動したワーカーは最初に "ready" を送ってくる。来なければ使わない
    let settled = false;
    const done = (ok, why) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (ok) pdfjsLib.GlobalWorkerOptions.workerPort = w;
      else { w.terminate(); fallback(why); }
      resolve();
    };
    const timer = setTimeout(() => done(false, 'timeout'), 8000);
    w.addEventListener('message', () => done(true), { once: true });
    w.addEventListener('error', (e) => done(false, e.message), { once: true });
  });
}
const workerReady = setupWorker();
const docParams = (bytes) => (EMB
  ? { data: bytes.slice(), CMapReaderFactory: EmbeddedCMapReaderFactory, StandardFontDataFactory: EmbeddedStandardFontDataFactory, useWorkerFetch: false, isEvalSupported: false }
  : { data: bytes.slice(), cMapUrl: PDFJS + 'cmaps/', cMapPacked: true, standardFontDataUrl: PDFJS + 'standard_fonts/' });

// ---------------------------------------------------------------- 定義
// 縦型ツールバーのグループ（右下に▸のあるボタンは長押しで候補を切り替え）。[ツール, 名前]
// 「テキスト」は左パネルの切り替えで実際のツールが変わる（S.textForm）
// 「指示」は左パネルで 示し方（線・斜線・四角・下線・なし）・入れ方・項目（トル・修正・校正記号）を選ぶ。「線引き」ツールは左パネルで 線引き を選ぶ（S.lineKind）。「挿入」は標準・引出し線（S.insMode）
// ツールバーの並びはドラッグで変えられる（S.toolOrder）
const GROUPS = [
  { id: 'sel', name: '選択', icon: 'select', short: '選択', tool: () => 'select' },
  { id: 'pan', name: '手のひら', icon: 'pan', short: '手のひら', tool: () => 'pan' },
  { id: 'proof', name: '校正', icon: 'symbol', short: '校正', tool: () => proofTool() },
  { id: 'anno', name: '注記', icon: 'annot', short: '注記', tool: () => annoTool() },
];
// 実際のツール → グループ。「proof」は校正の途中（まだ最後の項目まで選んでいない）で、PDFをクリックしても何も入らない
const GROUP_OF = {
  select: 'sel', direct: 'sel', pan: 'pan', proof: 'proof', insert: 'proof', symbol: 'proof',
  freetext: 'anno', callout: 'anno', line: 'anno', rect: 'anno', ellipse: 'anno', arrow: 'anno', ink: 'anno', highlight: 'anno', underline: 'anno', strike: 'anno', note: 'anno', caret: 'anno',
};
// 注記ツールの種類（左パネルで切り替え）：テキスト・図形・マーカー・線引き・付箋
const ANNO_OF = { freetext: 'text', callout: 'text', line: 'shape', rect: 'shape', ellipse: 'shape', arrow: 'shape', ink: 'shape', highlight: 'marker', underline: 'line', strike: 'line', note: 'note', caret: 'note' };
const annoTool = () => ({ text: S.textForm, shape: S.shapeKind, marker: 'highlight', line: S.lineKind, note: 'note' })[S.annoKind] || S.textForm;
const TOOL_NAME = {
  select: '選択', direct: '選択', pan: '手のひら', proof: '校正', freetext: 'テキスト', callout: 'テキスト（引出し線）', line: '直線', rect: '矩形', ellipse: '楕円', arrow: '矢印', ink: '手書き',
  insert: '挿入',
  symbol: '校正指示', highlight: 'マーカー', underline: '線引き', strike: '線引き', note: '付箋', caret: '挿入',
};
// アイコン（20×20 の線画）
const ICONS = {
  select: '<path d="M5 3l11 7-5 1.3L8.2 16z"/>',
  direct: '<path d="M7 6l9 5-4.2 1.1L9.4 17z"/><rect x="3" y="3" width="3.4" height="3.4" rx=".6"/>',
  pan: '<path d="M7 11V5.5a1.3 1.3 0 012.6 0V10M9.6 9.5V4.3a1.3 1.3 0 012.6 0V10M12.2 9.6V5.3a1.3 1.3 0 012.6 0v6.2c0 3.3-2 5.5-5 5.5-2.2 0-3.5-1-4.7-3l-1.8-3a1.2 1.2 0 012-1.3L7 11.4"/>',
  text: '<path d="M4 5V3.5h12V5M10 3.5v13M7.5 16.5h5"/>',
  line: '<path d="M4 16L16 4"/>',
  rect: '<rect x="3.5" y="5" width="13" height="10" rx="1"/>',
  ellipse: '<ellipse cx="10" cy="10" rx="7" ry="5.5"/>',
  arrow: '<path d="M4 16L16 4M9 4h7v7"/>',
  ink: '<path d="M3 14c2-5 4-7 5-5s-1 6 1 6 3-7 5-7 1 5 3 4"/>',
  symbol: '<circle cx="4.5" cy="15.5" r="1.3" style="fill:currentColor;stroke:none"/><path d="M5.5 14.5L10 10"/><rect x="9" y="3" width="9" height="7" rx="1.2"/><path d="M11.5 6.5h4"/>',
  fix: '<text x="9.5" y="17" text-anchor="middle" font-size="9">文字</text><line x1="1" y1="13.5" x2="18" y2="13.5" class="r"/><path d="M10 10.5 L16 4.5" class="r"/><rect x="15.5" y="2.5" width="7" height="4" rx=".8" class="r"/>',
  insert: '<path d="M5 17.5l5-6.5 5 6.5"/><rect x="6" y="2.5" width="8" height="5" rx="1"/>',
  highlight: '<path d="M12.5 3.5l4 4-6.5 6.5H6v-4z"/><path d="M3 17h14" stroke-width="2.6" opacity=".55"/>',
  strike: '<path d="M14 5.5c-.8-1.3-2.2-2-4-2-2.3 0-4 1.2-4 3 0 3.8 8 2.3 8 6.3 0 1.9-1.8 3.2-4.2 3.2-2 0-3.5-.8-4.3-2.3M3 10h14"/>',
  underline: '<path d="M8 3.5h4M10 3.5v10M8 13.5h4" stroke-width="1.5"/><path d="M2.5 9.5h4M13.5 9.5h4" stroke-width="1.9"/><path d="M2.5 17.5h15" stroke-width="1.9"/>',
  group: '<rect x="3" y="3" width="9" height="9" rx="1"/><rect x="8" y="8" width="9" height="9" rx="1"/>',
  annot: '<path d="M3.5 16.5l1-3.6L13 4.4l2.6 2.6-8.5 8.5z"/><path d="M11.4 6l2.6 2.6M3 18.5h14" />',
  note: '<path d="M4 4h12v9l-3.5 3.5H4z"/><path d="M16 13h-3.5v3.5M7 8h6M7 11h4"/>',
  open: '<path d="M3 6V4.5h5l1.5 2H17V16H3zM3 8.5h14"/>',
  export: '<path d="M11 3H5v14h10V7zM11 3v4h4M10 9v6M7.5 12.5L10 15l2.5-2.5"/>',
  undo: '<path d="M7 5L3.5 8.5 7 12M3.5 8.5H12a4.5 4.5 0 010 9H9"/>',
  redo: '<path d="M13 5l3.5 3.5L13 12M16.5 8.5H8a4.5 4.5 0 000 9h3"/>',
};
const TB_LABEL = { '#btnOpen': '開く', '#btnExport': '書き出し', '#btnUndo': '戻す', '#btnRedo': 'やり直し' };
// 注釈の種類 → アイコン（右パネルの一覧用）。ツールバーのツールと同じ絵柄にそろえる（グループ・下線は専用）
const TYPE_ICON = Object.fromEntries(Object.entries(TYPE_INFO).map(([t, i]) => [t, i.icon]));
const icon = (k) => `<svg viewBox="0 0 20 20">${ICONS[k] || ''}</svg>`;
// なぞって指示のツールは引出し指示のスタイルを使う
const TRACE_TOOLS = ['insert'];
// 校正記号パレット（汎用）
// 「修正（入力）」：指示の文字を入力欄（またはPDF上）で入れる項目。S.symbolText がこの値のとき
const SYM_INPUT = '\u0001';
const symInput = () => S.symbolText === SYM_INPUT;
const noText = () => S.pPlace === 'none';
const plainMark = (m = S.pMark) => m === 'under' || m === 'hl'; // 下線・マーカー：指示の文字は付けない（テキスト「なし」だけ） // テキスト「なし」：印だけを置き、指示の文字は入れない
// 校正の「削除」の項目
const DEL_ITEMS = ['トル', 'トルツメ', 'トル全角アキ', 'トル半角アキ'];
// 校正の「指示」の分類（左に縦タブ、右に2列の一覧）
const SYMBOL_GROUPS = [
  ['体裁', ['全角アキ', '半角アキ', 'ベタ', 'ツメ', '改行', '追込', '１字下げ', '１字ツメ']],
  ['文字種', ['大文字', '小文字', '全角', '半角', '上ツキ', '下ツキ']],
  ['書体', ['ゴシック', '明朝', '太字', 'イタリック']],
];
const loadMySymbols = () => { try { return JSON.parse(localStorage.getItem('proof.mySymbols') || '[]'); } catch { return []; } };
function loadUi() {
  let u = {};
  try { u = JSON.parse(localStorage.getItem('proof.ui') || '{}'); } catch { /* 既定値 */ }
  return {
    textForm: u.textForm || 'callout',
    annoKind: ['text', 'shape', 'marker', 'line', 'note'].includes(u.annoKind) ? u.annoKind : 'text', // 注記ツールの種類
    shapeKind: ['line', 'rect', 'ellipse', 'arrow', 'ink'].includes(u.shapeKind) ? u.shapeKind : 'rect',
    symTab: '体裁', // 指示の内容で表示中のグループ：体裁（削除を含む）／文字種／書体／my（登録）
    // 校正の選択（起動のたびに初期値から。保存しない）。pPlace: std／leader（初期値 std）、pMark: 指示箇所の表示 line／diag／box／none（挿入記号）／vline（挿入記号＋縦線）、
    // pItem: 内容の種類 text（文字入力）／del／sym、pSym: 削除・指示の定型の文字
    pPlace: 'std', pMark: null, pItem: 'text', pSym: null,
    insUp: false, // 挿入記号の位置：false＝下付き（横書きは∧・縦書きは列の左）、true＝上付き（∨・縦書きは列の右）
    symLeader: false, symMark: 'line', insLine: true, insLineH: u.insLen >= 2 && u.insLen <= 80 ? +u.insLen : null, // 縦線の長さ(pt)。null＝自動（文字認識ありは文字の高さ、なしは手動で既定 INS_LEN）
   
    insMode: ['std', 'leader'].includes(u.insMode) ? u.insMode : u.insLeader ? 'leader' : 'std',
    lineKind: u.lineKind === 'strike' ? 'strike' : 'underline', // 下線ツールで引く線：下線／取消線
    // 指示の文字の上端までの距離(pt)。null＝自動（文字認識ありは行間に合わせて自動、なしは既定値 FIX_C）
    fixC: u.fixC >= 0 && u.fixC <= 40 ? +u.fixC : null, // 挿入以外の直書き：印の枠の中央ラインから（認識なしの枠は1文字分の高さで囲む想定）
    toolOrder: Array.isArray(u.toolOrder) ? u.toolOrder : [],
    rightTab: u.rightTab === 'pages' ? 'pages' : 'layer',
    recentTexts: Array.isArray(u.recentTexts) ? u.recentTexts.filter((x) => typeof x === 'string').slice(0, 6) : [],
  };
}
const saveUi = () => localStorage.setItem('proof.ui', JSON.stringify({ textForm: S.textForm, annoKind: S.annoKind, shapeKind: S.shapeKind, insLen: S.insLineH, lineKind: S.lineKind, fixC: S.fixC, toolOrder: S.toolOrder, rightTab: S.rightTab, recentTexts: S.recentTexts }));
const saveMySymbols = () => localStorage.setItem('proof.mySymbols', JSON.stringify(S.mySymbols));
// ---- 線・塗りの既定値（ツールごと。変更すると localStorage に保存され、次回以降も使われる）
const STYLE_DEFAULTS = Object.fromEntries(Object.entries(TYPE_INFO).map(([t, i]) => [t, i.style]));
// 種類ごとに設定できる項目
const CAN = {
  width: (t) => TYPE_INFO[t]?.width !== false,
  dash: (t) => !!TYPE_INFO[t]?.dash,
  // 囲み（線・背景）：テキスト系だけ。オンで 線＋白背景、オフで 線なし＋背景なし（引出し指示は引出し線と枠が同じ線なので背景だけ）
  box: (t) => TEXT_TYPES.includes(t),
  fontSize: (t) => TEXT_TYPES.includes(t),
  font: (t) => TEXT_TYPES.includes(t),
};
// 囲みの状態：none（囲みなし）／line（線）／bg（線＋白背景）。引出し指示は引出し線があるので none にならない
const boxMode = (type, st) => (type !== 'callout' && !(strokeW(st) > 0) ? 'none' : fillOf(st) ? 'bg' : 'line');
const SIZES = [10, 7, 5], WIDTHS = [0.5, 1, 2.5]; // 文字サイズ（大・中・小）と線幅
const nearest = (list, v) => list.reduce((b, x) => (Math.abs(x - v) < Math.abs(b - v) ? x : b), list[0]);
function loadStyles() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('proof.styles') || '{}'); } catch { /* 壊れていたら既定値 */ }
  const out = {};
  for (const t in STYLE_DEFAULTS) out[t] = { ...STYLE_DEFAULTS[t], ...(saved[t] || {}) };
  return out;
}
const saveStyles = () => localStorage.setItem('proof.styles', JSON.stringify(S.styles));

const SCREEN_FONT = '"Yu Gothic", "YuGothic", "Meiryo", sans-serif';
const SCREEN_FONTS = { gothic: SCREEN_FONT, mincho: '"Yu Mincho", "YuMincho", "MS Mincho", "Hiragino Mincho ProN", serif' };
const screenFont = (a) => SCREEN_FONTS[a.font] || SCREEN_FONT;
// 色パレット（2行×8：15色＋末尾の「＋」で自由な色）
const PALETTE = ['#e60012', '#f39800', '#ffe600', '#8fc31f', '#009944', '#00a0e9', '#0068b7', '#1d2088',
  '#920783', '#e85298', '#000000', '#595959', '#a0a0a0', '#ffffff', '#a0522d'];
const loadRecent = () => { try { return JSON.parse(localStorage.getItem('proof.recentColors') || '[]'); } catch { return []; } };
function pushRecent(c) {
  c = c.toLowerCase();
  if (PALETTE.includes(c)) return;
  S.recentColors = [c, ...S.recentColors.filter((x) => x !== c)].slice(0, 8);
  localStorage.setItem('proof.recentColors', JSON.stringify(S.recentColors));
}
const SVGNS = 'http://www.w3.org/2000/svg';

const S = {
  fileName: '', baseBytes: null, pdf: null, pages: [], annots: [], layers: [], activeLayer: null,
  tool: 'select', selected: null, single: false, picks: new Set(), openGroups: new Set(), zoom: 1, undo: [], redo: [], drag: null, editor: null, saved: '',
  fields: new Map(), // 編集したフォームフィールドの値（フィールド名 → { kind, value }）
  styles: loadStyles(), lastDrawTool: 'callout', space: false, altLatch: false, altDown: false,
  symbolText: 'トル', mySymbols: loadMySymbols(),
  textSel: null, // PDFの文字の選択 { page, i0, i1 }
  nextText: { freetext: '', callout: '', replace: '', insert: '' }, // 「次に置く文字」（先に入力してから置く）
  ...loadUi(),
  recentColors: loadRecent(),
};
const $ = (s) => document.querySelector(s);
// 端末別の処理（apps/pc・apps/iphone の platform.js）。startApp() で受け取る。未指定のフックは何もしない（PC の動き）
let platform = { showGroup: () => true, reorder: true };
const uid = () => 'proof-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const byId = (id) => S.annots.find((a) => a.id === id);
const layerOf = (a) => S.layers.find((l) => l.id === a.layer);
// 「次に置く文字」：テキスト・引出し線・修正・挿入で、先に左パネルへ入れておいた文字（空ならPDF上で入力）
const nextText = (tool) => (S.nextText[tool] || '').trim();
// 「次に置く文字」の欄が受け持つ種類（なければ null）：指示ツールでは「修正（入力）」のとき（キーは 'replace'）
// 校正ツールでは、内容が「文字入力」のときだけ（先に打った文字は、示し方が変わっても残るよう 'replace' と 'insert' に同じ文字を入れる）
const nextKey = () => (GROUP_OF[S.tool] === 'proof' ? (S.pItem === 'text' ? (isCaretMark() ? 'insert' : 'replace') : null) : S.tool in S.nextText ? S.tool : null);
const FIX_C = 7, FIX_I = 2, INS_LEN = 12; // 認識なしの既定：印の中央ラインから7pt／記号を置いた位置のそばの文字は2pt下／縦線12pt
const isCaretMark = (m = S.pMark) => m === 'none' || m === 'vline'; // 指示箇所の表示が挿入記号か
const insText = () => (S.pItem === 'text' ? nextText('insert') : S.pSym || ''); // 挿入記号に添える文字
// 指示の示し方（S.symMark）→ 印の種類・形。「なし」は印なし
const symKind = () => ({ line: { type: 'strike' }, diag: { type: 'strike', mark: 'diag' }, box: { type: 'strike', mark: 'box' }, under: { type: 'underline' }, hl: { type: 'highlight' } })[S.symMark] || null;
// いま置く指示の文字（「修正（入力）」のときは入力欄の文字。空なら置いたあとにPDF上で入力）
// 校正ツール：3つの階層（位置→指示箇所の表示→内容）を最後まで選ぶと、PDFに入れられる
function proofReady() {
  if (!S.pPlace || !S.pMark) return false;
  return S.pItem === 'text' || !!S.pSym;
}
const proofTool = () => (!proofReady() ? 'proof' : isCaretMark() ? 'insert' : 'symbol');
// 選んだ内容を、描画側が見ている値（S.symLeader など）へ写す
function syncProof() {
  S.symLeader = S.pPlace === 'leader';
  S.insMode = S.pPlace === 'leader' ? 'leader' : 'std';
  S.insLine = S.pMark === 'vline';
  if (S.pMark && !isCaretMark()) { S.symMark = S.pMark; S.symbolText = S.pItem === 'text' ? SYM_INPUT : S.pSym || ''; }
}
const symTextNow = () => (symInput() ? nextText('replace') : S.symbolText);
function pushRecentText(t) {
  t = (t || '').trim().replace(/\s+/g, ' ');
  if (!t || t.length > 30) return;
  S.recentTexts = [t, ...S.recentTexts.filter((x) => x !== t)].slice(0, 6);
  saveUi();
}
const author = () => (localStorage.getItem('proof.author') || '').trim();

function status(msg, ms = 2500) {
  const el = $('#status'); el.textContent = msg; el.classList.add('show');
  clearTimeout(status.t); status.t = setTimeout(() => el.classList.remove('show'), ms);
}

// ---------------------------------------------------------------- 未書き出しの確認
// 開いた時点・書き出した時点の内容と比べる。画面内だけで使う項目（選び直し用の記憶など）は比べない
const MEMO_KEYS = ['prev', 'pending', 'userText', 'range', 'caretAt', 'modified'];
const snapshot = () => JSON.stringify([S.annots, S.layers, [...S.fields]], (k, v) => (MEMO_KEYS.includes(k) ? undefined : v));
const hasUnsaved = () => !!S.baseBytes && S.saved !== snapshot();

// ---------------------------------------------------------------- 履歴
function pushUndo() {
  S.undo.push(JSON.stringify({ a: S.annots, l: S.layers }));
  if (S.undo.length > 200) S.undo.shift();
  S.redo = [];
}
function restore(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify({ a: S.annots, l: S.layers }));
  const st = JSON.parse(from.pop());
  S.annots = st.a; S.layers = st.l;
  if (!S.layers.some((l) => l.id === S.activeLayer)) S.activeLayer = S.layers[0]?.id;
  if (S.selected && !byId(S.selected)) S.selected = null;
  S.picks.clear();
  refreshAll();
}

// ---------------------------------------------------------------- 座標変換
const toScreen = (p, pt) => p.viewport.convertToViewportPoint(pt[0], pt[1]);
const toPdf = (p, pt) => p.viewport.convertToPdfPoint(pt[0], pt[1]);
function scrRect(p, r) {
  const a = toScreen(p, [r[0], r[1]]), b = toScreen(p, [r[2], r[3]]);
  return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) };
}
function pdfRect(p, s0, s1) {
  const a = toPdf(p, s0), b = toPdf(p, s1);
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
}
function localPt(e, p) { const r = p.svg.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

// ---------------------------------------------------------------- 開く
async function openBytes(bytes, name) {
  commitEditor();
  if (hasUnsaved() && !confirm('未書き出しの変更があります。破棄して開きますか？')) return;
  status('読み込み中…', 60000);
  await workerReady;
  let res;
  try { res = await importPdf(bytes, { readText: (pages) => readFillSignText(bytes, pages) }); } catch (err) {
    console.error(err);
    status(/encrypt/i.test(err.message) ? '暗号化（パスワード保護）されたPDFは扱えません' : 'PDFを読み込めませんでした: ' + err.message, 6000);
    return;
  }
  S.fileName = name.replace(/\.pdf$/i, '');
  S.baseBytes = res.baseBytes;
  S.annots = res.annots;
  relinkGroups();
  S.layers = res.layers.length ? res.layers : [];
  // 基本は1レイヤー（必要ならレイヤー一覧の＋で追加）
  if (!S.layers.length) S.layers.push({ id: 'Lp1', name: DEFAULT_LAYER, color: DEFAULT_COLOR, visible: true });
  S.activeLayer = S.layers[0].id;
  S.undo = []; S.redo = []; S.selected = null; S.fields = new Map();
  // 前のPDFの選択や操作中の状態は持ち越さない
  S.textSel = null; S.clicked = null; S.hover = null; S.drag = null; S.single = false;
  S.picks.clear(); S.openGroups.clear(); S.collapsed?.clear(); S.collapsedPages?.clear();
  S.saved = snapshot();
  cancelThumbs();
  await S.pdf?.destroy();
  S.pdf = await pdfjsLib.getDocument(docParams(S.baseBytes)).promise;
  $('#dropHint').hidden = true;
  $('#btnExport').disabled = false;
  document.title = `${S.fileName} - PDF校正ツール`;
  $('#docName').textContent = $('#docName').title = name;
  $('#docPages').textContent = `${S.pdf.numPages}ページ`;
  $('#btnFit').disabled = false;
  await buildPages();
  buildThumbs();
  refreshAll();
  S.saved = snapshot(); // 開いた直後の内容を「変更なし」の基準にする
  platform.onOpened?.(api);
  const nfs = res.fillSign?.boxes.length || 0;
  const msg = [];
  if (res.annots.length - nfs) msg.push(`既存の注釈 ${res.annots.length - nfs}件`);
  if (nfs) msg.push(`「入力と署名」の文字 ${nfs}件`);
  status(`${S.pdf.numPages}ページ読み込みました` + (msg.length ? `（${msg.join('・')}を編集できる注釈として取り込み）` : '') +
    (res.fillSign?.skippedPages ? `　※チェックマーク・署名などを含む「入力と署名」は ${res.fillSign.skippedPages}ページ分そのまま残しています` : ''), 6000);
}

// 読み込んだグループのうち、取消線＋引出し線・∧＋挿入文字の組は、編集用の結び付き（link）を戻す
function relinkGroups() {
  const by = new Map();
  for (const a of S.annots) if (a.gid) (by.get(a.gid) || by.set(a.gid, []).get(a.gid)).push(a);
  for (const m of by.values()) {
    if (m.length < 2) continue;
    const base = m.find((x) => x.type === 'strike' || x.type === 'caret');
    const txt = m.find((x) => x !== base && (x.type === 'callout' || x.type === 'freetext'));
    if (base && txt) { base.link = txt.id; txt.link = base.id; }
  }
}

// 「入力と署名」の文字を pdf.js で読み取る（日本語フォントの解読を pdf.js に任せる）
// ページ内容の /ADBE_FillSign マーク内にある文字を、位置付きで返す
async function readFillSignText(bytes, pages) {
  const doc = await pdfjsLib.getDocument(docParams(bytes)).promise;
  const out = [];
  try {
    for (const pi of pages) {
      const page = await doc.getPage(pi + 1);
      const tc = await page.getTextContent({ includeMarkedContent: true });
      let depth = 0;
      for (const it of tc.items) {
        if (it.type === 'beginMarkedContent' || it.type === 'beginMarkedContentProps') { if (depth || it.tag === 'ADBE_FillSign') depth++; continue; }
        if (it.type === 'endMarkedContent') { if (depth) depth--; continue; }
        if (depth && typeof it.str === 'string' && it.str) out.push({ page: pi, str: it.str, x: it.transform[4], y: it.transform[5] });
      }
    }
  } finally { await doc.destroy(); }
  return out;
}

let observer;
async function buildPages() {
  const host = $('#pages');
  host.innerHTML = '';
  observer?.disconnect();
  observer = new IntersectionObserver((ents) => ents.forEach((e) => e.isIntersecting && renderCanvas(+e.target.dataset.i)), { root: $('#viewer'), rootMargin: '600px' });
  S.pages = [];
  for (let i = 0; i < S.pdf.numPages; i++) {
    const page = await S.pdf.getPage(i + 1);
    const viewport = page.getViewport({ scale: S.zoom * 96 / 72 });
    const el = document.createElement('div');
    el.className = 'page'; el.dataset.i = i;
    el.style.width = viewport.width + 'px'; el.style.height = viewport.height + 'px';
    el.innerHTML = `<span class="pageno">${i + 1}</span>`;
    const canvas = document.createElement('canvas');
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.classList.add('overlay');
    el.append(canvas, svg);
    host.append(el);
    const p = { i, page, viewport, el, canvas, svg, rendered: false };
    S.pages.push(p);
    svg.addEventListener('pointerdown', (e) => onDown(e, p));
    svg.addEventListener('dblclick', (e) => onDbl(e, p));
    svg.addEventListener('pointermove', (e) => onHover(e, p));
    svg.addEventListener('pointerleave', () => { setHover(null); showGap(p, null); tbdLater(); });
    svg.addEventListener('contextmenu', (e) => onContext(e, p));
    observer.observe(el);
    p.chars = null;
    page.getTextContent().then((tc) => { p.chars = buildChars(tc); }).catch(() => { p.chars = []; });
  }
  await Promise.all(S.pages.map(buildFields));
}

// ---------------------------------------------------------------- フォームフィールド（Acrobatで入力した文字など）
// キャンバスにはフィールドを描かず（ENABLE_FORMS）、HTMLの入力欄として重ねて編集可能にする
async function buildFields(p) {
  let anns = [];
  try { anns = await p.page.getAnnotations(); } catch { return; }
  const list = anns.filter((f) => f.subtype === 'Widget' && f.fieldName && !(f.annotationFlags & 2) &&
    (f.fieldType === 'Tx' || f.fieldType === 'Ch' || (f.fieldType === 'Btn' && (f.checkBox || f.radioButton))));
  p.fieldEls = [];
  if (!list.length) return;
  const layer = document.createElement('div');
  layer.className = 'formlayer';
  p.el.append(layer);
  for (const f of list) {
    const name = f.fieldName;
    const saved = S.fields.get(name)?.value;
    let el, kind;
    if (f.fieldType === 'Tx') {
      kind = 'text';
      el = document.createElement(f.multiLine ? 'textarea' : 'input');
      if (!f.multiLine) el.type = 'text';
      el.value = saved ?? (Array.isArray(f.fieldValue) ? f.fieldValue.join('') : f.fieldValue ?? '');
      if (f.maxLen) el.maxLength = f.maxLen;
      el.style.textAlign = ['left', 'center', 'right'][f.textAlignment || 0];
    } else if (f.fieldType === 'Ch') {
      kind = 'choice';
      el = document.createElement('select');
      el.multiple = !!f.multiSelect;
      for (const o of f.options || []) el.append(new Option(o.displayValue ?? o.exportValue, o.exportValue));
      const v = saved ?? f.fieldValue;
      const vals = Array.isArray(v) ? v : [v];
      [...el.options].forEach((o) => { o.selected = vals.includes(o.value); });
    } else {
      kind = f.checkBox ? 'checkbox' : 'radio';
      el = document.createElement('input');
      el.type = kind;
      el.name = 'fld-' + name;
      const on = f.checkBox ? f.exportValue : f.buttonValue;
      el.dataset.on = on;
      const v = saved !== undefined ? saved : f.fieldValue;
      el.checked = v != null && v !== 'Off' && v === on;
    }
    el.dataset.field = name;
    el.title = name;
    if (f.readOnly) el.disabled = true;
    el.addEventListener(kind === 'text' ? 'input' : 'change', () => onFieldEdit(kind, name, el));
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    layer.append(el);
    p.fieldEls.push({ f, el, kind });
  }
  layoutFields(p);
}

function fieldValueOf(kind, el) {
  if (kind === 'text') return el.value;
  if (kind === 'choice') return el.multiple ? [...el.selectedOptions].map((o) => o.value) : el.value;
  if (kind === 'checkbox') return el.checked ? el.dataset.on : 'Off';
  return el.checked ? el.dataset.on : null; // radio: 選んだボタンの値
}

function onFieldEdit(kind, name, src) {
  const value = fieldValueOf(kind, src);
  if (kind === 'radio' && value === null) return;
  S.fields.set(name, { kind, value });
  // 同じ名前のフィールド（別ページ・別ウィジェット）にも反映
  for (const p of S.pages) for (const { el } of p.fieldEls || []) {
    if (el === src || el.dataset.field !== name) continue;
    if (kind === 'text') el.value = value;
    else if (kind === 'checkbox' || kind === 'radio') el.checked = value === el.dataset.on;
    else [...el.options].forEach((o) => { o.selected = [].concat(value).includes(o.value); });
  }
}

function layoutFields(p) {
  const sc = p.viewport.scale;
  for (const { f, el, kind } of p.fieldEls || []) {
    const r = scrRect(p, f.rect);
    Object.assign(el.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
    if (kind === 'text' || kind === 'choice') {
      const fs = f.defaultAppearanceData?.fontSize;
      el.style.fontSize = (fs ? fs * sc : Math.max(8, Math.min(r.h * 0.7, 12 * sc))) + 'px';
      const c = f.defaultAppearanceData?.fontColor;
      if (c) el.style.color = `rgb(${c[0]},${c[1]},${c[2]})`;
    }
  }
}

// ---------------------------------------------------------------- PDFの文字の選択
// pdf.js のテキスト情報から、1文字ずつの枠（PDF座標）を作る。文字幅は項目の幅を文字数で等分した近似
function buildChars(tc) {
  const out = [];
  for (const it of tc.items) {
    const chs = [...(it.str || '')];
    if (!chs.length) { if (it.hasEOL && out.length) out[out.length - 1].eol = true; continue; }
    const [a, b, c, d, e, f] = it.transform;
    const fs = Math.hypot(c, d) || Math.hypot(a, b) || 10;
    const len = Math.hypot(a, b) || 1;
    const u = [a / len, b / len], v = [-u[1], u[0]]; // 文字の進む向き・上向き
    const w = it.width || fs * chs.length * 0.5;
    const h = it.height || fs;
    chs.forEach((ch, k) => {
      const s0 = (w * k) / chs.length, s1 = (w * (k + 1)) / chs.length;
      const pts = [[s0, -0.22 * h], [s1, -0.22 * h], [s1, 0.88 * h], [s0, 0.88 * h]].map(([x, y]) => [e + u[0] * x + v[0] * y, f + u[1] * x + v[1] * y]);
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
      // v：縦書き（文字の進む向きが縦）
      out.push({ ch, x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys), eol: false, v: Math.abs(u[1]) > Math.abs(u[0]), one: chs.length === 1 });
    });
    if (it.hasEOL) out[out.length - 1].eol = true;
  }
  markVertical(out);
  return out;
}
// 縦書きの列：1文字ずつ横向きの項目として書かれた縦書きPDF（Word・InDesign・ブラウザ印刷など）では、文字の向きだけでは縦書きと分からない。
// 1文字ずつの項目が、同じ x で下へ並んでいれば縦書きとして v を付ける
function markVertical(out) {
  for (let i = 0; i + 1 < out.length; i++) {
    const a = out[i], b = out[i + 1];
    if ((a.v && b.v) || !a.one || !b.one) continue;
    const dx = Math.abs((a.x1 + a.x2) / 2 - (b.x1 + b.x2) / 2), dy = (a.y1 + a.y2) / 2 - (b.y1 + b.y2) / 2, ha = a.y2 - a.y1;
    if (dx < Math.min(a.x2 - a.x1, b.x2 - b.x1) * 0.3 && dy > ha * 0.5 && dy < ha * 2.2) a.v = b.v = true;
  }
}
// 挿入・校正指示の位置合わせ：点の近く（画面16px以内）の文字の境目。
// 横書き：文字の左右の近い方の端。返り値は PDF座標 { x：境目, y1：行の下端, y2：行の上端 }
// 縦書き（v）：文字の上下の近い方の端。記号は列の左（下付き）か右（up＝上付き）の端に付く。返り値は { v:true, x：記号の先端の x, y1=y2：境目, x1, x2：列の左右端 }
// 文字がなければ null（クリック位置のまま）
function gapAt(p, pt, up = S.insUp) {
  const ci = nearestChar(p, pt, 16);
  if (ci < 0) return null;
  const c = p.chars[ci];
  const [x, y] = toPdf(p, pt);
  if (c.v) {
    const yy = y > (c.y1 + c.y2) / 2 ? c.y2 : c.y1;
    return { v: true, x: up ? c.x2 : c.x1, y1: yy, y2: yy, x1: c.x1, x2: c.x2 };
  }
  return { x: x < (c.x1 + c.x2) / 2 ? c.x1 : c.x2, y1: c.y1, y2: c.y2 };
}
// 境目 gap に置く挿入記号の先端（横書きの上付きは行の上端、それ以外は下端）
const gapPt = (gap, up) => [gap.x, !gap.v && up ? gap.y2 : gap.y1];
// 挿入・校正指示ツールで、文字の上にマウスがあるとき、置かれる位置（文字の境目）を赤い線で示す（横書きは縦線、縦書きは横線）
function showGap(p, gap) {
  let ln = p.svg.querySelector('line.gaphint');
  p.svg.classList.toggle('ongap', !!gap);
  if (!gap) { ln?.remove(); return; }
  if (!ln) ln = el('line', { class: 'gaphint' }, p.svg);
  const g = gap.v
    ? (() => { const [x1, y] = toScreen(p, [gap.x1, gap.y1]), [x2] = toScreen(p, [gap.x2, gap.y1]); return { x1, x2, y1: y, y2: y }; })()
    : (() => { const [x, y1] = toScreen(p, [gap.x, gap.y1]), [, y2] = toScreen(p, [gap.x, gap.y2]); return { x1: x, x2: x, y1, y2 }; })();
  Object.entries(g).forEach(([k, v]) => ln.setAttribute(k, v));
}
// 画面上の点に最も近い文字（縦のずれを重く見る）。tol（画面px）より遠ければ -1
function nearestChar(p, pt, tol = Infinity) {
  if (!p.chars?.length) return -1;
  const [x, y] = toPdf(p, pt), sc = p.viewport.scale;
  let best = -1, bd = Infinity;
  p.chars.forEach((c, i) => {
    const dx = x < c.x1 ? c.x1 - x : x > c.x2 ? x - c.x2 : 0;
    const dy = y < c.y1 ? c.y1 - y : y > c.y2 ? y - c.y2 : 0;
    const dd = Math.hypot(dx, dy * 3);
    if (dd < bd) { bd = dd; best = i; }
  });
  return bd * sc <= tol ? best : -1;
}
// 画面上で tol px 以内に文字があるか（行の選び分けのような縦方向の重み付けはしない。行と行のすき間は「文字の近く」）
function charNear(p, pt, tol) {
  const [x, y] = toPdf(p, pt), t = tol / p.viewport.scale;
  return !!p.chars?.some((c) => Math.hypot(Math.max(c.x1 - x, 0, x - c.x2), Math.max(c.y1 - y, 0, y - c.y2)) <= t);
}
// 選択範囲を行ごとの枠（PDF座標 [x1,y1,x2,y2]）にまとめる
function selLines(p, sel) {
  const i0 = Math.min(sel.i0, sel.i1), i1 = Math.max(sel.i0, sel.i1);
  const lines = [];
  let cur = null, prev = null;
  for (let i = i0; i <= i1; i++) {
    const c = p.chars[i];
    const h = c.y2 - c.y1, cy = (c.y1 + c.y2) / 2;
    // 縦書きは列（同じ x で下へ進む）、横書きは行。向きが変わるところでも切る
    const newLine = !cur || !!c.v !== cur.v || (c.v
      ? Math.abs((c.x1 + c.x2) / 2 - (prev.x1 + prev.x2) / 2) > (c.x2 - c.x1) * 0.5 || cy > (prev.y1 + prev.y2) / 2 + h * 0.3
      : Math.abs(cy - (prev.y1 + prev.y2) / 2) > h * 0.5 || c.x1 < prev.x1 - h * 0.3);
    if (newLine) { cur = { r: [c.x1, c.y1, c.x2, c.y2], text: '', v: !!c.v }; lines.push(cur); }
    else cur.r = [Math.min(cur.r[0], c.x1), Math.min(cur.r[1], c.y1), Math.max(cur.r[2], c.x2), Math.max(cur.r[3], c.y2)];
    cur.text += c.ch;
    prev = c;
  }
  // 空白だけの行は除く
  return lines.filter((l) => l.text.trim());
}
const selText = (p, sel) => selLines(p, sel).map((l) => l.text).join('\n');
function copySelection() {
  const sel = S.textSel;
  if (!sel) return false;
  const t = selText(S.pages[sel.page], sel);
  navigator.clipboard?.writeText(t).then(() => status('コピーしました'), () => status('コピーできませんでした'));
  return true;
}
const unionRect = (rs) => [Math.min(...rs.map((r) => r[0])), Math.min(...rs.map((r) => r[1])), Math.max(...rs.map((r) => r[2])), Math.max(...rs.map((r) => r[3]))];

// 選択した文字にマーカー・取消線を付ける。trace があれば引出し指示も付ける
function markSelection(type, p, sel, trace) {
  const lines = selLines(p, sel);
  if (!lines.length) return null;
  const quads = lines.map((l) => l.r);
  const sym = trace === 'sym'; // 指示：示し方の印を付け、指示（S.symbolText）を入れる
  const mk = type === 'strike' && trace ? symKind()?.mark || null : null; // 取消線ツール（trace なし）は横線のみ
  const vert = (type === 'strike' || type === 'underline') && lines.every((l) => l.v); // 縦書き：列に沿った縦線にする
  const a = newAnnot(type, p, { rect: unionRect(quads), ...(quads.length > 1 ? { quads } : {}), ...(mk ? { mark: mk } : {}), ...(vert ? { vert: true } : {}) });
  if ((type === 'strike' || sym) && trace && trace !== 'none' && !noText()) {
    const r = scrRect(p, quads[0]);
    const anchor = vert ? [r.x + r.w, r.y + r.h / 2] : [r.x + r.w / 2, r.y]; // 縦書きは列の右辺の中央を指す
    const ask = trace === 'replace' || (sym && symInput()); // 文字を入力欄（または置いたあとPDF上）で入れる
    const pre = ask ? nextText('replace') : '';
    const c = addFixNote(p, a, anchor, sym && !ask ? S.symbolText : trace === 'del' ? 'トル' : pre);
    select(c.id, false);
    refreshAll();
    if (pre) pushRecentText(pre);
    if (ask && !pre) openEditor(c, true);
    return a;
  }
  if (trace && noText()) a.noText = true;
  select(a.id, false);
  refreshAll();
  return a;
}

async function renderCanvas(i) {
  const p = S.pages[i];
  if (!p || p.rendered) return;
  p.rendered = true;
  p.task?.cancel();
  // 高倍率でもキャンバスが巨大になりすぎないよう解像度を抑える
  let dpr = window.devicePixelRatio || 1;
  const MAXPX = 24e6;
  if (p.viewport.width * p.viewport.height * dpr * dpr > MAXPX) dpr = Math.sqrt(MAXPX / (p.viewport.width * p.viewport.height));
  const c = document.createElement('canvas');
  c.width = Math.floor(p.viewport.width * dpr);
  c.height = Math.floor(p.viewport.height * dpr);
  const task = p.page.render({ canvasContext: c.getContext('2d'), viewport: p.viewport, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null, annotationMode: pdfjsLib.AnnotationMode.ENABLE_FORMS });
  p.task = task;
  try { await task.promise; } catch { return; } // 拡大縮小で中断された
  if (p.task !== task) return;
  p.canvas.replaceWith(c); // 描き終わってから差し替え（拡大中は古い画像を引き伸ばして表示）
  p.canvas = c;
}

// ---------------------------------------------------------------- 拡大縮小（PDF表示部分のみ）
const ZOOM_MIN = 0.25, ZOOM_MAX = 5;
function setZoom(z, ev) {
  z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));
  if (z === S.zoom) return;
  S.zoom = z; // 入力中の文字は確定も取り消しもしない（下で枠を置き直す）
  updateZoomUI();
  if (!S.pdf) return;
  const v = $('#viewer'), vr = v.getBoundingClientRect();
  const cx = ev ? ev.clientX : vr.left + v.clientWidth / 2, cy = ev ? ev.clientY : vr.top + v.clientHeight / 2;
  // マウス位置（またはビュー中央）にあるページ上の点が、拡大後も同じ位置に来るようにする
  let anchor = null;
  for (const p of S.pages) {
    const r = p.el.getBoundingClientRect();
    if (cy >= r.top - 8 && cy <= r.bottom + 8) { anchor = { p, fx: (cx - r.left) / r.width, fy: (cy - r.top) / r.height }; break; }
  }
  for (const p of S.pages) {
    p.viewport = p.page.getViewport({ scale: z * 96 / 72 });
    p.el.style.width = p.viewport.width + 'px';
    p.el.style.height = p.viewport.height + 'px';
    p.rendered = false;
    layoutFields(p);
  }
  drawAll();
  keepEditor();
  if (anchor) {
    const r = anchor.p.el.getBoundingClientRect();
    v.scrollLeft += r.left + anchor.fx * r.width - cx;
    v.scrollTop += r.top + anchor.fy * r.height - cy;
  }
  clearTimeout(setZoom.t);
  setZoom.t = setTimeout(renderVisible, 150);
}
// 入力中の枠を、いまの倍率の位置・大きさに置き直す（拡大縮小のあと）。入力欄のフォーカスはそのまま
function keepEditor() {
  const ed = S.editor;
  if (!ed || !byId(ed.id)) return;
  if (TEXT_TYPES.includes(ed.a.type)) placeEditor(S.pages[ed.a.page], ed.a, ed.ta, ed.ta.value);
}
// Ctrl + / Ctrl - / Ctrl 0 はブラウザではなくPDFの倍率を変える（入力欄の中でも効く。入力は続ける）
function zoomKey(e) {
  if (!(e.ctrlKey || e.metaKey) || !['+', '=', ';', '-', '0'].includes(e.key)) return false;
  e.preventDefault();
  setZoom(e.key === '-' ? S.zoom / 1.2 : e.key === '0' ? 1 : S.zoom * 1.2);
  return true;
}
// 入力中の Space：押して離しただけなら空白を入れ、押したままドラッグしたら手のひら（入力中の文字は確定・取り消ししない）。
// 日本語入力（IME）の変換中の Space は、変換に使うのでそのまま渡す（変換中かは compositionstart/end で自分で数える）。
// IME オンで変換中でない Space は keyCode 229 で届き、IME が空白を入れるのを止められない。
// そこで押す前の内容を控えておき、ドラッグが始まったらその内容に戻す（押しただけなら IME が入れた空白のまま）
let composing = false;
document.addEventListener('compositionstart', () => { composing = true; }, true);
document.addEventListener('compositionend', () => { composing = false; }, true);
function textSpaceKey(e) {
  if (e.code !== 'Space' || e.isComposing || composing || e.ctrlKey || e.metaKey || e.altKey) return false;
  const ime = e.keyCode === 229;
  if (!ime) e.preventDefault(); // 空白は、離したときに入れる（IME 経由は止められないので、そのまま）
  if (S.spacePend?.ime && S.spacePend.panned) setTimeout(() => undoImeSpace(S.spacePend), 0); // 押しっぱなしの繰り返しで IME が入れる空白
  if (!e.repeat && !S.spacePend) {
    const el = e.target;
    S.spacePend = { el, panned: false, ime, snap: ime ? { v: el.value, a: el.selectionStart, b: el.selectionEnd } : null };
  }
  S.space = true;
  $('#viewer').classList.add('pan');
  return true;
}
// ドラッグが始まった：IME が入れた空白を取り消して、押す前の内容に戻す
function undoImeSpace(sp) {
  if (!sp.ime || !sp.snap || !sp.el.isConnected || sp.el.value === sp.snap.v) return;
  sp.el.value = sp.snap.v;
  sp.el.setSelectionRange(sp.snap.a, sp.snap.b);
  sp.el.dispatchEvent(new Event('input', { bubbles: true }));
}
function spaceUp() { // Space を離した：ドラッグしていなければ、入力欄に空白を1つ入れる
  const sp = S.spacePend;
  S.spacePend = null;
  if (sp?.panned) undoImeSpace(sp);
  if (!sp || sp.panned || sp.ime || !sp.el.isConnected) return;
  sp.el.setRangeText(' ', sp.el.selectionStart, sp.el.selectionEnd, 'end');
  sp.el.dispatchEvent(new Event('input', { bubbles: true }));
}
function renderVisible() {
  const vr = $('#viewer').getBoundingClientRect();
  for (const p of S.pages) {
    const r = p.el.getBoundingClientRect();
    if (r.bottom > vr.top - 600 && r.top < vr.bottom + 600) renderCanvas(p.i);
  }
}
// 表示中のページ1枚が、いまの画面に全部入る倍率にする（上に重なるモード表示の分は避ける）
function fitPage() {
  const v = $('#viewer'), y = v.scrollTop + v.clientHeight * 0.3;
  const p = S.pages.find((q) => q.el.offsetTop + q.el.offsetHeight > y) || S.pages.at(-1);
  if (!p) return;
  const base = p.page.getViewport({ scale: 96 / 72 });
  const css = getComputedStyle($('#pages')), top = parseFloat(css.paddingTop), side = parseFloat(css.paddingLeft);
  // 横長でスクロールバーが出ている状態でも、消えたあとの大きさで合わせる
  const w = v.offsetWidth - side * 2, h = v.offsetHeight - top - parseFloat(css.paddingBottom);
  setZoom(Math.floor(Math.min(w / base.width, h / base.height) * 100) / 100);
  v.scrollTop = p.el.offsetTop - top;
  v.scrollLeft = p.el.offsetLeft - (v.clientWidth - p.el.offsetWidth) / 2;
}
function updateZoomUI() {
  const sel = $('#zoomSelect');
  const v = String(S.zoom);
  let opt = [...sel.options].find((o) => o.value === v);
  if (!opt) {
    opt = sel.querySelector('option[data-custom]') || sel.appendChild(Object.assign(document.createElement('option'), { hidden: true }));
    opt.dataset.custom = '1'; opt.value = v;
  }
  opt.textContent = Math.round(S.zoom * 100) + '%';
  sel.value = v;
}

// ---------------------------------------------------------------- 描画（SVGオーバーレイ）
function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent?.append(e);
  return e;
}

function drawPage(p) {
  const svg = p.svg;
  svg.textContent = '';
  svg.classList.toggle('drawing', drawLook());
  svg.classList.toggle('marking', drawLook() && MARK_TYPES.includes(S.tool));
  p.el.classList.toggle('drawing', drawLook());
  const sc = p.viewport.scale;
  const selA = byId(S.selected), selG = selA && !S.single ? selA.gid : null; // 選択中のグループ
  for (const a of S.annots) {
    if (a.page !== p.i || !layerOf(a)?.visible) continue;
    const g = el('g', { class: 'annot', 'data-id': a.id, opacity: a.opacity ?? 1 }, svg);
    const sw = Math.max(1, (a.width ?? 1) * sc);
    const da = dashArray(a);
    const stroke = { stroke: a.color, 'stroke-width': sw, fill: 'none', 'stroke-linecap': a.dash === 'dotted' ? 'butt' : 'round', 'stroke-linejoin': 'round', ...(da ? { 'stroke-dasharray': da.map((v) => v * sc).join(' ') } : {}) };
    const fc = fillOf(a);
    const hit = (d) => el('path', { d, stroke: 'transparent', 'stroke-width': Math.max(10, sw + 8), fill: 'none' }, g);
    const path = (pts) => pts.map((q, k) => (k ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ');
    switch (a.type) {
      case 'rect': case 'ellipse': case 'highlight': case 'strike': case 'underline': {
        const r = scrRect(p, a.rect);
        const sk = strokeW(a) > 0 ? stroke : { ...stroke, stroke: 'none' };
        if (a.type === 'rect') el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, ...sk, fill: fc || 'rgba(0,0,0,0)', 'pointer-events': 'all' }, g);
        else if (a.type === 'ellipse') el('ellipse', { cx: r.x + r.w / 2, cy: r.y + r.h / 2, rx: r.w / 2, ry: r.h / 2, ...sk, fill: fc || 'rgba(0,0,0,0)', 'pointer-events': 'all' }, g);
        else {
          // 文字の選択から作ったものは行ごとの枠（quads）を持つ
          for (const q of a.quads || [a.rect]) {
            const rq = scrRect(p, q);
            if (a.type === 'highlight') el('rect', { x: rq.x, y: rq.y, width: rq.w, height: rq.h, fill: a.color, class: 'hl', 'fill-opacity': 0.4 }, g);
            else {
              el('rect', { x: rq.x, y: rq.y, width: rq.w, height: rq.h, fill: 'transparent' }, g);
              for (const sh of markShapes({ ...a, rect: q })) el('path', { d: path(sh.map((pt) => toScreen(p, pt))), ...stroke }, g);
            }
          }
        }
        break;
      }
      case 'line': case 'arrow': {
        const pts = a.points.map((q) => toScreen(p, q));
        el('path', { d: path(pts), ...stroke }, g);
        if (a.type === 'arrow') el('path', { d: path(arrowHead(a.points[0], a.points[1], a.width ?? 1).map((q) => toScreen(p, q))), ...stroke, 'stroke-dasharray': 'none', 'stroke-linecap': 'round' }, g);
        hit(path(pts));
        break;
      }
      case 'ink':
        for (const s of a.strokes) {
          const d = path(s.map((q) => toScreen(p, q)));
          el('path', { d, ...stroke }, g); hit(d);
        }
        break;
      case 'caret': {
        const [x, y] = a.pt, s = 5, k = a.down ? -1 : 1; // down：行の上に付ける∨（挿入の「上」）
        const d = path(caretPoints(a).map((q) => toScreen(p, q)));
        el('path', { d, ...stroke }, g); hit(d);
        const [tx, ty] = toScreen(p, [x + s + 2, y - k * s * 1.4]);
        // 挿入指示（文字枠と結び付いた∧）は文字を描かない：文字は枠の1か所だけ（Acrobat でも∧の文字はポップアップのみ）
        if (a.text && !(a.link && byId(a.link))) el('text', { x: tx, y: ty, 'font-size': 9 * sc, fill: a.color, 'font-family': SCREEN_FONT, opacity: 0.75 }, g).textContent = a.text.split('\n')[0];
        break;
      }
      case 'note': {
        const r = scrRect(p, [a.pt[0], a.pt[1] - 18, a.pt[0] + 18, a.pt[1]]);
        el('rect', { x: r.x + 1, y: r.y, width: r.w - 2, height: r.h * 0.78, rx: 2, fill: a.color, stroke: '#333', 'stroke-width': 0.6 }, g);
        el('path', { d: `M${r.x + r.w * 0.22} ${r.y + r.h * 0.78} l${-r.w * 0.06} ${r.h * 0.22} l${r.w * 0.3} ${-r.h * 0.22}z`, fill: a.color }, g);
        for (const k of [0.28, 0.5]) el('line', { x1: r.x + r.w * 0.22, x2: r.x + r.w * 0.78, y1: r.y + r.h * k, y2: r.y + r.h * k, stroke: '#fff', 'stroke-width': 1.2 }, g);
        break;
      }
      case 'freetext': case 'symbol': case 'callout': {
        if (a.type === 'callout') {
          const j = calloutJoint(a.rect, a.anchor), lw = Math.max(a.width ?? 1, 0.75);
          const d = path([toScreen(p, j), toScreen(p, a.anchor)]);
          el('path', { d, ...stroke, 'stroke-width': Math.max(1, lw * sc) }, g); hit(d);
          const [ax, ay] = toScreen(p, a.anchor);
          el('circle', { cx: ax, cy: ay, r: calloutDotR(lw) * sc, fill: a.color, stroke: 'none' }, g); // 先端は丸（矢印は校正記号と紛れる）
        }
        const r = scrRect(p, a.rect), bw = strokeW(a) * sc;
        const editing = S.editor?.id === a.id && !S.editor.standby;
        el('rect', { visibility: editing ? 'hidden' : 'visible', x: r.x + bw / 2, y: r.y + bw / 2, width: Math.max(0, r.w - bw), height: Math.max(0, r.h - bw), fill: fc || 'rgba(0,0,0,0)', stroke: bw > 0 ? a.color : 'none', 'stroke-width': bw, ...(da && bw > 0 ? { 'stroke-dasharray': da.map((v) => v * sc).join(' ') } : {}), 'pointer-events': 'all' }, g);
        if (!editing) {
          const t = el('text', { 'font-size': a.fontSize * sc, fill: a.color, 'font-family': screenFont(a), 'pointer-events': 'none' }, g);
          for (const ln of layoutText(a)) {
            el('tspan', { x: r.x + ln.x * sc, y: r.y + ln.yTop * sc }, t).textContent = ln.s;
          }
        }
        break;
      }
    }
    // 部分選択：引出し線の先端は、選ばなくても直接つかめるように印を出す
    if ((S.tool === 'direct' || (selG && a.gid === selG)) && a.type === 'callout' && S.selected !== a.id) {
      const q = toScreen(p, a.anchor);
      el('rect', { class: 'handle h-anchor', x: q[0] - 4.5, y: q[1] - 4.5, width: 9, height: 9, 'data-handle': 'anchor', 'data-id': a.id }, svg);
    }
    if (S.selected === a.id) { if (!(S.editor?.id === a.id && !S.editor.standby && TEXT_TYPES.includes(a.type))) drawSelection(p, a, svg); }
    else if ((selG && a.gid === selG) || S.picks.has(a.id)) {
      const bb = svg.querySelector(`[data-id="${a.id}"]`)?.getBBox();
      if (bb) el('rect', { class: S.picks.has(a.id) ? 'pickbox' : 'grpbox', x: bb.x - 3, y: bb.y - 3, width: bb.width + 6, height: bb.height + 6 }, svg);
    }
  }
  const hv = S.hover?.page === p.i && S.hover.id !== S.selected ? svg.querySelector(`[data-id="${S.hover.id}"]`) : null;
  if (hv) { const bb = hv.getBBox(); el('rect', { class: 'hoverbox', x: bb.x - 3, y: bb.y - 3, width: bb.width + 6, height: bb.height + 6 }, svg); }
  svg.classList.toggle('hovering', S.hover?.page === p.i);
  if (S.textSel?.page === p.i && p.chars?.length) {
    for (const l of selLines(p, S.textSel)) { const r = scrRect(p, l.r); el('rect', { class: 'tsel', x: r.x, y: r.y, width: r.w, height: r.h }, svg); }
  }
}

// 変形用の枠（画面座標）。矩形系は rect、手書きは全点の外接矩形
function shapeBox(p, a) {
  if (a.type === 'ink') {
    const pts = a.strokes.flat().map((q) => toScreen(p, q));
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    const x = Math.min(...xs), y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  return a.rect ? scrRect(p, a.rect) : null;
}
const BOX_HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
function handlesFor(a) {
  if (a.type === 'line' || a.type === 'arrow' || a.type === 'note' || a.type === 'caret' || a.type === 'symbol') return [];
  if (TEXT_TYPES.includes(a.type)) return ['w', 'e']; // 高さは文章量で自動
  return BOX_HANDLES;
}

function drawSelection(p, a, svg) {
  const bb = svg.querySelector(`[data-id="${a.id}"]`)?.getBBox();
  if (bb) el('rect', { class: 'selbox', x: bb.x - 3, y: bb.y - 3, width: bb.width + 6, height: bb.height + 6 }, svg);
  const handle = (pt, name) => el('rect', { class: 'handle h-' + name, x: pt[0] - 4.5, y: pt[1] - 4.5, width: 9, height: 9, 'data-handle': name, 'data-id': a.id }, svg);
  if (a.type === 'line' || a.type === 'arrow') a.points.forEach((q, k) => handle(toScreen(p, q), 'p' + k));
  const b = shapeBox(p, a);
  if (b) {
    const pos = { nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5] };
    for (const h of handlesFor(a)) handle([b.x + b.w * pos[h][0], b.y + b.h * pos[h][1]], h);
  }
  if (a.type === 'callout') handle(toScreen(p, a.anchor), 'anchor');
}

// 枠ハンドルのドラッグ：元の形を新しい枠へ拡大縮小する（画面座標で計算）
function resizeBox(d, pt) {
  const { p, a, orig: o, box: ob } = d, h = d.mode;
  let x1 = ob.x, y1 = ob.y, x2 = ob.x + ob.w, y2 = ob.y + ob.h;
  const min = 6;
  if (h.includes('w')) x1 = Math.min(pt[0], x2 - min);
  if (h.includes('e')) x2 = Math.max(pt[0], x1 + min);
  if (h.includes('n')) y1 = Math.min(pt[1], y2 - min);
  if (h.includes('s')) y2 = Math.max(pt[1], y1 + min);
  const map = (q) => [
    x1 + (ob.w ? (q[0] - ob.x) / ob.w : 0.5) * (x2 - x1),
    y1 + (ob.h ? (q[1] - ob.y) / ob.h : 0.5) * (y2 - y1),
  ];
  const mapR = (rr) => { const r = scrRect(p, rr); return pdfRect(p, map([r.x, r.y]), map([r.x + r.w, r.y + r.h])); };
  if (o.rect) a.rect = mapR(o.rect);
  if (o.quads) a.quads = o.quads.map(mapR);
  if (o.strokes) a.strokes = o.strokes.map((st) => st.map((q) => toPdf(p, map(toScreen(p, q)))));
  if (TEXT_TYPES.includes(a.type)) fitText(a);
}

function drawAll() { S.pages.forEach(drawPage); }

// ---------------------------------------------------------------- ポインタ操作
function newAnnot(type, p, extra, opts = {}) {
  const ly = S.layers.find((l) => l.id === S.activeLayer) || S.layers[0];
  if (!ly.visible) { ly.visible = true; renderList(); }
  const now = Date.now();
  const a = {
    id: type === 'symbol' ? 'proof-sym-' + uid().slice(6) : uid(), type, page: p.i, layer: ly.id,
    width: 1, dash: 'solid', fill: null, ...S.styles[type],
    author: author(), text: '', created: now, modified: now, rot: p.viewport.rotation, ...extra,
  };
  if (TEXT_TYPES.includes(type) && a.align == null) a.align = type === 'symbol' ? 1 : 0;
  if (!opts.noUndo) pushUndo(); // 複合操作の2つ目以降は同じ「元に戻す」1回分にまとめる
  S.annots.push(a);
  return a;
}

// クリック位置を中心に校正記号を置く
// 直書きは、赤字修正の直書きと同じく真下（行間）に置く：文字の境目があれば行の下端のすぐ下に、なければクリック位置から左パネルの高さ（S.fixH）だけ下に、中心を境目（クリック位置）にそろえる
// 置いた指示（クリックだけ）を確定：「修正（入力）」で文字が空なら、PDF上で入力できるようにする
function finishPlaced(a) {
  select(a.id, false); refreshAll();
  if (symInput() && !a.text) openEditor(a, true);
  else if (symInput()) pushRecentText(a.text);
}
function placeSymbol(p, pt, txt, gap = null) {
    if (S.symLeader) { // 「クリックで：引出し線」：クリック位置を指す引出し線付きで、右上に置く
    const sc = p.viewport.scale;
    const c = newAnnot('callout', p, {
      anchor: toPdf(p, pt), text: txt, autoW: true, align: 1, fontSize: proofFs(p, toPdf(p, pt)),
      rect: pdfRect(p, [pt[0] + 20 * sc, pt[1] - 45 * sc], [pt[0] + 60 * sc, pt[1] - 25 * sc]),
    });
    fitText(c);
    return c;
  }
  const fs = proofFs(p, gap ? [gap.x, (gap.y1 + gap.y2) / 2] : toPdf(p, pt));
  const a = newAnnot('symbol', p, { text: txt, fontSize: fs, rect: pdfRect(p, pt, [pt[0] + 40, pt[1] + 20]) });
  fitText(a);
  const r = scrRect(p, a.rect);
  const sc = p.viewport.scale;
  // 枠ではなく文字の上端で合わせる（行間の中央、読めなければクリック位置から FIX_I 下）
  const x = gap ? toScreen(p, [gap.x, gap.y1])[0] : pt[0];
  // 基準は記号の先端（文字の境目なら行の下端、読めなければクリック位置）。距離が空（自動）で文字が読めるときだけ行間に合わせる
  const refY = gap ? toScreen(p, [gap.x, gap.y1])[1] : pt[1];
  const top = (!gap ? refY + FIX_I * sc : toScreen(p, [gap.x, inlineGlyphTop(p, gap.y1, gap.x - r.w / sc / 2, gap.x + r.w / sc / 2, fs)])[1]) - padOf(a) * sc;
  shiftScreen(p, a, x - (r.x + r.w / 2), top - r.y);
  const nr = avoidOverlap(p, a.rect, new Set([a.id])); // 重なるときは右へずらす
  if (nr[0] !== a.rect[0]) moveAnnot(a, JSON.parse(JSON.stringify(a)), nr[0] - a.rect[0], 0);
  return a;
}

// 挿入の縦線：∧の先端から文字の上端まで。別の線注釈にして、∧と同じグループに入れる（Acrobat でも標準の線として編集できる）
// 文字の境目では文字の高さ、読み取れない位置（gap なし）では左パネルの高さ（S.insLineH）。縦線「なし」なら付けない
// 挿入記号を作る（gap があれば、その境目。縦書きなら vert、上付きなら down）
const newCaret = (p, d) => newAnnot('caret', p, { pt: toPdf(p, d.start), ...(d.gap?.v ? { vert: true } : {}), ...(S.insUp ? { down: true } : {}) });
function addInsertLine(p, caret, gap) {
  if (!S.insLine) return null;
  const [x, y] = caret.pt;
  // 縦線：記号の先端から文字の反対側まで。縦書きは横線、上付きは下へ
  const end = caret.vert ? [caret.down ? gap.x1 : gap.x2, y] : [x, gap ? (caret.down ? gap.y1 : gap.y2) : y + (caret.down ? -1 : 1) * (S.insLineH ?? INS_LEN)];
  const l = newAnnot('line', p, { points: [[x, y], end], color: caret.color, width: 1, dash: 'solid', opacity: 1 }, { noUndo: true });
  l.gid = caret.id;
  caret.gid = caret.id;
  return l;
}
const insertLineOf = (caret) => (caret.gid ? S.annots.find((x) => x.type === 'line' && x.gid === caret.gid) : null);

// なぞって指示：対象（取消線・∧）に結び付いた引出し指示を、アンカーの右上（はみ出すなら左・下）に作る
function addTraceCallout(p, target, anchor, text) {
  const sc = p.viewport.scale;
  const w = (text ? 40 : 130) * sc, h = 20 * sc;
  let x = anchor[0] + 20 * sc, y = anchor[1] - 25 * sc - h;
  if (x + w > p.viewport.width - 2) x = Math.max(2, anchor[0] - 20 * sc - w);
  if (y < 2) y = anchor[1] + 25 * sc;
  const c = newAnnot('callout', p, {
    anchor: toPdf(p, anchor), rect: pdfRect(p, [x, y], [x + w, y + h]), text, link: target.id, fontSize: proofFs(p, toPdf(p, anchor)),
    ...(text ? { autoW: true, align: 1 } : {}),
  }, { noUndo: true });
  target.link = c.id;
  target.gid = c.gid = target.id; // 取消線（や∧）と引出し線をグループにする
  fitText(c);
  return c;
}

// 挿入指示（横置き）：∧の右隣に、線・塗りのない文字枠を左そろえで置く（文字の上端は∧の先端にそろえる）
function addInsertBeside(p, caret, text) {
  const sc = p.viewport.scale, at = toScreen(p, caret.pt);
  const fs = proofFs(p, caret.pt);
  // ∧の右隣（文字の上端を∧の先端＝行の下端にそろえ、上の行に重ならないようにする）。上の∨なら行の上端に文字の下端をそろえる。基準の端を固定して伸びる（anchorL／anchorR）
  const pad = padOf({ stroke: false });
  const w = (textWidth(text || ' ', fs) + 2 * pad + 4) * sc, h = fs * 1.4 * sc;
  // 横書き：記号の右隣。縦書き：記号の外側の隣（下付き＝列の左側なら記号の左、上付き＝右側なら記号の右）で、高さの中央を記号にそろえる
  const right = !caret.vert || caret.down;
  const x0 = caret.vert ? (right ? at[0] + (9 - pad) * sc : at[0] - (9 - pad - 4) * sc - w) : at[0] + (5 + 2 - pad) * sc;
  // 文字の上端は記号の先端にそろえる（距離の設定はない）
  const y0 = caret.vert ? at[1] - h / 2 : at[1] + (caret.down ? -(fs + pad) : -pad) * sc;
  const t = newAnnot('freetext', p, {
    rect: pdfRect(p, [x0, y0], [x0 + w, y0 + h]),
    text, link: caret.id, autoW: true, ...(right ? { anchorL: true } : { anchorR: true }), align: 0, stroke: false, width: 0, fill: null, fontSize: fs,
  }, { noUndo: true });
  caret.link = t.id;
  caret.gid = t.gid = caret.id;
  fitText(t);
  return t;
}
// 直書きの指示の枠 r（PDF座標）が、同じページの∧・テキスト・指示と重なるときは右へずらし、右端からはみ出すときは左へ寄せる
function avoidOverlap(p, r, self) {
  const box = (x) => (x.type === 'caret' ? [x.pt[0] - 6, x.pt[1] - 9, x.pt[0] + 6, x.pt[1]] : TEXT_TYPES.includes(x.type) ? x.rect : null);
  for (let k = 0; k < 6; k++) {
    const hit = S.annots.find((x) => x.page === p.i && !self.has(x.id) && box(x) && box(x)[0] < r[2] && box(x)[2] > r[0] && box(x)[1] < r[3] && box(x)[3] > r[1]);
    if (!hit) break;
    const dx = box(hit)[2] + 2 - r[0];
    r = [r[0] + dx, r[1], r[2] + dx, r[3]];
  }
  const pw = p.page.view?.[2] ?? Infinity;
  if (r[2] > pw - 2) { const dx = r[2] - (pw - 2); r = [r[0] - dx, r[1], r[2] - dx, r[3]]; }
  return r;
}
// 校正の文字の大きさ：PDFの文字が読めれば、その文字（点 pt の近く）より少し小さく（8割・0.5pt刻み）。読めなければ 7pt
function proofFs(p, pt) {
  const ci = p.chars?.length ? nearestChar(p, toScreen(p, pt), 24) : -1;
  if (ci < 0) return 7;
  const c = p.chars[ci];
  const h = (c.v ? c.x2 - c.x1 : c.y2 - c.y1) / 1.1; // 文字の枠（buildChars）は文字の大きさの 1.1倍
  return Math.max(4, Math.round(h * 0.8 * 2) / 2);
}
// 直書きの文字の上端（PDF座標）：行の下端 lineY の真下。すぐ下に行があれば、行間の中央に文字（大きさ fs）がくるように
function inlineGlyphTop(p, lineY, x1, x2, fs) {
  let below = -Infinity;
  for (const c of p.chars || []) if (!c.v && c.y2 <= lineY && c.x2 > x1 && c.x1 < x2) below = Math.max(below, c.y2);
  const g = lineY - below;
  return g > fs + 2 ? lineY - 1 : lineY - (g - fs) / 2;
}
// 赤字の指示を「直書き」（引出し線なし）で置く：印の真下に、線・塗りのない文字枠を中央そろえで。
// 位置は枠ではなく文字そのもので合わせる：PDFの文字が読めれば行間（すぐ下に行があれば行間の中央）、
// 読めなければ（または距離を入れたときは）印の枠の中央ラインから距離（S.fixC）だけ下に文字の上端。行間が狭くても引出し線には切り替えない。
// 挿入の∧や他のテキストと重なるときは、右へずらす
function addInlineFix(p, mark, text) {
  const q = mark.quads?.[0] || mark.rect;
  const cx = (q[0] + q[2]) / 2, cy = (q[1] + q[3]) / 2;
  if (mark.vert) return addVertFix(p, mark, text, q);
  const read = p.chars?.length && nearestChar(p, toScreen(p, [cx, cy]), 24) >= 0;
  const fs = proofFs(p, [cx, cy]);
  const w = Math.max(30, textWidth(text || '', fs) + 8), h = fs * 1.4;
  // 基準は印の枠の中央ライン。距離が空（自動）で文字が読めるときだけ行間に合わせ、それ以外は 中央 − 距離 に文字の上端を置く
  let gt = read && S.fixC == null ? inlineGlyphTop(p, q[1], cx - w / 2, cx + w / 2, fs) : cy - (S.fixC ?? FIX_C);
  if (read && S.fixC == null) gt = cy - Math.round(cy - gt); // 自動の距離も整数ptに丸める（選んだあとの欄で 5・6・7 と前後に調整できるように）
  const pad = padOf({ stroke: false });
  let r = [cx - w / 2, gt + pad - h, cx + w / 2, gt + pad];
  r = avoidOverlap(p, r, new Set([mark.id]));
  const t = newAnnot('freetext', p, { rect: r, text, link: mark.id, autoW: true, align: 1, stroke: false, width: 0, fill: null, fontSize: fs }, { noUndo: true });
  mark.link = t.id;
  mark.gid = t.gid = mark.id;
  fitText(t);
  return t;
}
// 縦書きの直書き：列の右隣に、横書きで左そろえに置く（Acrobat の文字枠は縦書きにできない）。
// 印の列の中心の高さに文字の中心をそろえる。他の注釈と重なるときは右へずらす
function addVertFix(p, mark, text, q) {
  const cy = (q[1] + q[3]) / 2;
  const fs = proofFs(p, [(q[0] + q[2]) / 2, cy]);
  const pad = padOf({ stroke: false });
  const w = textWidth(text || ' ', fs) + 2 * pad + 4, h = fs * 1.4;
  let r = [q[2] + 2 - pad, cy - h / 2, q[2] + 2 - pad + w, cy + h / 2];
  r = avoidOverlap(p, r, new Set([mark.id]));
  const t = newAnnot('freetext', p, { rect: r, text, link: mark.id, autoW: true, anchorL: true, align: 0, stroke: false, width: 0, fill: null, fontSize: fs }, { noUndo: true });
  mark.link = t.id;
  mark.gid = t.gid = mark.id;
  fitText(t);
  return t;
}
// 赤字の指示（引出し線／直書き）を、印（取消線など）に付ける
const symPlace = () => (S.symLeader ? 'leader' : 'inline'); // 校正指示の入れ方
function addFixNote(p, mark, anchor, text) {
  return symPlace() === 'inline' ? addInlineFix(p, mark, text) : addTraceCallout(p, mark, anchor, text);
}
// 挿入指示の文字を「横に置く」⇔「引出し線」で切り替える
function convertInsert(a) {
  const caret = a.link && byId(a.link), p = S.pages[a.page];
  if (!caret || caret.type !== 'caret' || !p) return;
  pushUndo();
  S.annots.splice(S.annots.indexOf(a), 1);
  const n = a.type === 'callout' ? addInsertBeside(p, caret, a.text) : addTraceCallout(p, caret, toScreen(p, caret.pt), a.text);
  n.layer = a.layer;
  select(n.id, false);
  refreshAll();
}

// ---------------------------------------------------------------- 指示の作り替え・Alt操作
// 校正の指示＝印（取消線 または ∧）＋指示の文字（印と link で結ぶ）。a がその一部なら { t: 印, n: 文字 }
function instrOf(a) {
  if (!a) return null;
  const linked = a.link ? byId(a.link) : null;
  const isMark = (x) => INSTR_TYPES.includes(x?.type);
  if (isMark(a)) return { t: a, n: linked };
  if (isMark(linked)) return { t: linked, n: a };
  const c = a.type === 'line' && a.gid ? byId(a.gid) : null; // 挿入の縦線
  return c?.type === 'caret' ? { t: c, n: c.link ? byId(c.link) : null } : null;
}
function dropInstr({ t, n }) {
  const gone = [t, n, t.type === 'caret' ? insertLineOf(t) : null].filter(Boolean);
  S.annots = S.annots.filter((x) => !gone.includes(x));
  fixGroup(t.gid);
}
const isSymText = (x) => SYMBOL_GROUPS.some(([, l]) => l.includes(x)) || S.mySymbols.includes(x);
// いまの指示が、左パネルのどの選び方にあたるか
function instrLevels({ t, n }) {
  const caret = t.type === 'caret';
  const item = !n ? (caret ? 'text' : S.pItem === 'text' ? 'del' : S.pItem) : DEL_ITEMS.includes(n.text) ? 'del' : isSymText(n.text) ? 'sym' : 'text';
  return {
    pPlace: n ? (n.type === 'callout' ? 'leader' : 'std') : t.noText ? 'none' : S.pPlace,
    pItem: item,
    pMark: caret ? (insertLineOf(t) ? 'vline' : 'none') : t.type === 'underline' ? 'under' : t.type === 'highlight' ? 'hl' : t.mark || 'line',
    pSym: item !== 'text' && n ? n.text : null,
    insUp: caret ? !!t.down : S.insUp,
  };
}
// 定型の文字が載っている分類
const tabOf = (item, sym) => (item === 'del' ? '体裁' : item !== 'sym' ? S.symTab : SYMBOL_GROUPS.find(([, l]) => l.includes(sym))?.[0] || (sym ? 'my' : S.symTab));
// クリックして選んだ指示の内容を、左パネルの選び方に写す
function adoptInstr(a) {
  const inst = instrOf(a);
  if (!inst) return;
  Object.assign(S, instrLevels(inst));
  S.symTab = tabOf(S.pItem, S.pSym);
  syncProof();
  if (GROUP_OF[S.tool] === 'proof') { S.tool = proofTool(); renderToolbar(); }
}
// 左パネルで選び方を変えた：指示を選んでいればその指示を作り替え、なければ校正ツールを構える
function applyProof() {
  const inst = instrOf(byId(S.selected));
  if (!inst) return setTool('proof');
  S.pPlace ||= 'std';
  S.pMark ||= 'line';
  if (S.pItem === 'del' && !DEL_ITEMS.includes(S.pSym)) S.pSym = 'トル';
  syncProof();
  convertInstr(inst);
  if (GROUP_OF[S.tool] === 'proof') S.tool = proofTool();
  renderToolbar();
  refreshAll();
}
// 文字の境目 pt（PDF座標）の直後の1文字の枠。行末で後ろがなければ直前の1文字
function charBeside(p, c0) {
  const [x, y] = c0.pt;
  const near = (after) => {
    let best = null, bd = 3;
    for (const c of p.chars || []) {
      if (!!c.v !== !!c0.vert) continue; // 空白も1文字（スペースの削除）
      const d = c.v
        ? Math.abs((after ? c.y2 : c.y1) - y) + Math.min(Math.abs(c.x1 - x), Math.abs(c.x2 - x))
        : Math.abs((after ? c.x1 : c.x2) - x) + Math.min(Math.abs(c.y1 - y), Math.abs(c.y2 - y));
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  };
  const c = near(true) || near(false);
  return c ? [[c.x1, c.y1, c.x2, c.y2]] : null;
}
// 範囲（行ごとの枠）の先頭に置く挿入記号の境目
function headGap(q, vert) {
  return vert ? { v: true, x: S.insUp ? q[2] : q[0], y1: q[3], y2: q[3], x1: q[0], x2: q[2] } : { x: q[0], y1: q[1], y2: q[3] };
}
function convertInstr(inst) {
  const { t, n } = inst, old = instrLevels(inst), item = S.pItem, ins = isCaretMark(), typing = item === 'text';
  const same = old.pItem === item && old.pPlace === S.pPlace && old.pMark === S.pMark
    && (!ins || old.insUp === S.insUp) && (typing || old.pSym === S.pSym) && (n || item === 'sym' && !S.pSym);
  if (same) return;
  let typed = null, cursor = null; // 入力中の文字とカーソル位置は引き継ぐ（確定はせずに閉じる）
  if (S.editor && (S.editor.id === n?.id || S.editor.id === t.id)) { typed = S.editor.ta.value.trim(); cursor = [S.editor.ta.selectionStart, S.editor.ta.selectionEnd]; S.editor.ta.remove(); S.editor = null; }
  else commitEditor();
  const p = S.pages[t.page];
  const keeps = old.pItem === 'text'; // 自分で入れた文字（指示の定型文は引き継がない）
  const userText = keeps ? typed ?? n?.text ?? t.text ?? '' : t.userText || '';
  const quads = t.type !== 'caret' ? t.quads || [t.rect] : null; // 取消線・下線・マーカーは、付いている文字の枠（行ごと）
  // 挿入記号は、直前の範囲を覚えている（記号が範囲の先頭から動いていないときだけ使う）
  const atHead = (r) => r && Math.abs(r[0][t.vert ? 3 : 0] - t.pt[t.vert ? 1 : 0]) < 2;
  const range = quads || (atHead(t.range) ? t.range : null);
  let gap = null, target = null;
  if (ins) {
    // 挿入記号から作った取消線は、元の記号の位置を覚えている
    const at = quads && t.caretAt && t.caretAt[0] > t.rect[0] - 2 && t.caretAt[0] < t.rect[2] + 2 && t.caretAt[1] > t.rect[1] - 2 && t.caretAt[1] < t.rect[3] + 2 ? t.caretAt : null;
    gap = quads && !at ? headGap(quads[0], t.vert) : gapAt(p, toScreen(p, at || t.pt), at ? S.insUp : !!t.down);
  } else {
    target = range || charBeside(p, t);
    if (!target) return status('文字が読み取れない位置のため、挿入記号は作り替えられません');
  }
  pushUndo();
  // 直前の状態（手で動かした位置・幅を含む）を、作り替えた先の印に覚えさせる（PDFを開いている間だけ・1つ前まで）
  const list = [t, n, t.type === 'caret' ? insertLineOf(t) : null].filter(Boolean);
  const snap = JSON.parse(JSON.stringify({ lv: old, list: list.map(({ prev, ...x }) => x) }));
  const m = t.prev, want = typing ? userText : S.pSym || '';
  const back = m && m.lv.pItem === item && m.lv.pPlace === S.pPlace && m.lv.pMark === S.pMark && (!ins || m.lv.insUp === S.insUp)
    && (m.list.some((x) => x.id !== m.list[0].id && x.type !== 'line') || item === 'sym' && !want);
  dropInstr({ t, n });
  const before = new Set(S.annots);
  let mark, note = null;
  if (back) {
    const old2 = JSON.parse(JSON.stringify(m.list));
    S.annots.push(...old2);
    mark = old2[0];
    note = old2.find((x) => x !== mark && x.type !== 'line') || null;
    if (note) { note.text = want; fitText(note); }
    if (mark.type === 'caret') mark.text = want;
  } else if (ins) {
    const pt = gap ? gapPt(gap, S.insUp) : t.pt;
    mark = newAnnot('caret', p, { pt, ...(gap?.v || t.vert ? { vert: true } : {}), ...(S.insUp ? { down: true } : {}), ...(range ? { range } : {}) }, { noUndo: true });
    addInsertLine(p, mark, gap);
    note = noText() ? null : S.insMode === 'leader' ? addTraceCallout(p, mark, toScreen(p, pt), want) : addInsertBeside(p, mark, want);
    mark.text = noText() ? '' : want;
  } else {
    const vert = t.type === 'strike' ? !!t.vert : !!t.vert;
    mark = newAnnot(symKind()?.type || 'strike', p, { rect: unionRect(target), ...(target.length > 1 ? { quads: target } : {}), ...(symKind()?.mark ? { mark: symKind().mark } : {}), ...(vert ? { vert: true } : {}) }, { noUndo: true });
    if ((typing || want) && !noText()) {
      const r = scrRect(p, target[0]);
      note = addFixNote(p, mark, vert ? [r.x + r.w, r.y + r.h / 2] : [r.x + r.w / 2, r.y], want);
    }
  }
  // 同じ形の指示どうしなら、手で調整した文字の位置・幅・大きさを引き継ぐ
  if (!back && n && note && n.type === note.type && t.type === mark.type && (!ins || old.insUp === S.insUp)) {
    for (const k of ['rect', 'anchor', 'fontSize', 'autoW', 'anchorL', 'anchorR', 'align']) if (n[k] !== undefined) note[k] = Array.isArray(n[k]) ? n[k].slice() : n[k];
    fitText(note);
  }
  mark.prev = snap;
  mark.pending = !note && !noText();
  mark.noText = noText() || undefined;
  mark.userText = userText;
  if (t.type === 'caret' && mark.type === 'strike') mark.caretAt = t.pt;
  for (const x of S.annots) if (!before.has(x)) { x.layer = t.layer; x.color = t.color; }
  const sel = note || mark;
  select(sel.id, false);
  S.clicked = sel.id;
  refreshAll();
  if (note && typing && !noText()) {
    openEditor(note, false);
    S.editor.ta.setSelectionRange(...(cursor || [userText.length, userText.length]));
  }
}
// Alt＋クリック：文字の境目に挿入記号を置いて、校正ツールへ。体裁の指示（アキ・改行など）を選んでいればその文字、ほかは文字入力
function altInsert(p, pt) {
  if (!S.pPlace || noText()) S.pPlace = 'std'; // 「なし」は挿入では使えない
  if (!isCaretMark()) S.pMark = 'none';
  if (!(S.pItem === 'sym' && SYMBOL_GROUPS[0][1].includes(S.pSym))) { S.pItem = 'text'; S.pSym = null; }
  syncProof();
  const gap = gapAt(p, pt);
  if (!gap) return;
  const d = { start: toScreen(p, gapPt(gap, S.insUp)), gap };
  const caret = newCaret(p, d);
  addInsertLine(p, caret, gap);
  const pre = S.pSym || '';
  const t = S.insMode === 'leader' ? addTraceCallout(p, caret, d.start, pre) : addInsertBeside(p, caret, pre);
  caret.text = pre;
  toProofTool(t.id);
  if (!pre) openEditor(t, true);
}
// Alt＋ドラッグ：なぞった文字に取消線と「トル」を入れて、校正ツールへ
function altDelete(p, sel) {
  S.pPlace ||= 'std';
  if (!S.pMark || isCaretMark()) S.pMark = 'line';
  S.pItem = 'del'; S.symTab = '体裁';
  if (!DEL_ITEMS.includes(S.pSym)) S.pSym = 'トル';
  syncProof();
  if (markSelection('strike', p, sel, 'del')) toProofTool(S.selected);
}
function toProofTool(id) {
  S.tool = proofTool();
  S.textSel = null;
  select(id, false);
  S.clicked = id;
  renderToolbar();
  refreshAll();
}

// ---------------------------------------------------------------- 右クリックの指示（選択 → 設置 → テキスト）
// ①PDFの文字を選択（B）か、文字の上を右クリック（A：その位置が挿入の位置）→ ②右クリックで示し方を選んで設置 → ③未確定の指示箇所に「テキスト」ボタン。
// 未確定（a.tbd）＝印だけでまだ文字の扱いを決めていない状態。メモリ上だけの目印で、書き出しでは「テキストなし」と同じ（PDFには何も足さない）
const PLACE_KINDS = {
  strike: { type: 'strike', label: '取消線', glyph: 'text-decoration:line-through;text-decoration-color:#e60012;text-decoration-thickness:2px' },
  ul: { type: 'underline', label: '下線', glyph: 'text-decoration:underline;text-decoration-color:#e60012;text-decoration-thickness:2px' },
  box: { type: 'strike', mark: 'box', label: '囲み', glyph: 'outline:1.5px solid #e60012;outline-offset:1px' },
  hl: { type: 'highlight', label: 'マーカー', glyph: 'background:#ffe600' },
};
const ICO_NOTE = {
  in: '<svg viewBox="0 0 30 22"><rect x="3" y="3.5" width="24" height="4.5" rx="1" fill="#cfd4da"/><text x="15" y="19.5" text-anchor="middle" font-size="10.5" fill="#e60012" font-weight="bold">あ</text></svg>',
  lead: '<svg viewBox="0 0 30 22"><rect x="14" y="3" width="13" height="8" fill="#fff" stroke="#e60012"/><path d="M14 7H8v11" stroke="#e60012" fill="none"/><circle cx="8" cy="18.5" r="1.4" fill="#e60012"/></svg>',
  none: '<svg viewBox="0 0 30 22"><circle cx="15" cy="11" r="7" fill="none" stroke="#8c959f" stroke-width="1.8"/><path d="M10 16L20 6" stroke="#8c959f" stroke-width="1.8"/></svg>',
};
const NOTE_LABEL = { in: '直書き', lead: '引出し線', none: 'テキストなし' };
const isPhone = () => document.body.classList.contains('phone');

// ---- 右クリックのメニュー
let ctxEl = null;
function closeCtx() {
  if (!ctxEl) return;
  ctxEl.remove(); ctxEl = null;
  document.removeEventListener('pointerdown', ctxAway, true);
  document.removeEventListener('keydown', ctxKey, true);
  window.removeEventListener('blur', closeCtx);
}
const ctxAway = (e) => { if (!ctxEl?.contains(e.target)) closeCtx(); };
const ctxKey = (e) => { if (e.key === 'Escape') closeCtx(); };
function openCtx(e, items) {
  closeCtx();
  ctxEl = document.createElement('div');
  ctxEl.id = 'ctxMenu';
  ctxEl.innerHTML = items.map(([k, html]) => `<button type="button" data-k="${k}">${html}</button>`).join('');
  document.body.append(ctxEl);
  const w = ctxEl.offsetWidth, h = ctxEl.offsetHeight;
  ctxEl.style.left = Math.max(2, Math.min(e.clientX, innerWidth - w - 4)) + 'px';
  ctxEl.style.top = Math.max(2, Math.min(e.clientY, innerHeight - h - 4)) + 'px';
  document.addEventListener('pointerdown', ctxAway, true);
  document.addEventListener('keydown', ctxKey, true);
  window.addEventListener('blur', closeCtx);
  return ctxEl;
}
function onContext(e, p) {
  if (isPhone() || S.tool === 'pan' || S.drag) return;
  e.preventDefault();
  if (S.editor && !S.editor.standby) return;
  const pt = localPt(e, p);
  // 文字を選択している：選択の中なら示し方のメニュー。外なら選択をやめる（その位置は下の「A」として扱う）
  const sel = S.textSel;
  if (sel?.page === p.i && p.chars?.length) {
    const inside = selLines(p, sel).some((l) => { const r = scrRect(p, l.r); return pt[0] >= r.x - 6 && pt[0] <= r.x + r.w + 6 && pt[1] >= r.y - 6 && pt[1] <= r.y + r.h + 6; });
    if (inside) {
      const m = openCtx(e, Object.entries(PLACE_KINDS).map(([k, v]) => [k, `<i class="cg" style="${v.glyph}">文字</i>${v.label}`]));
      m.onclick = (ev) => { const k = ev.target.closest('button')?.dataset.k; if (!k) return; closeCtx(); placeMark(k, p, sel); };
      return;
    }
    S.textSel = null; drawAll(); renderProps();
  }
  if (hitAnnot(p, pt)) return; // 注釈の上（注釈のメニューは別の改修）
  const gap = charNear(p, pt, 16) ? gapAt(p, pt) : null;
  if (!gap) return;
  const m = openCtx(e, [['caret', `<i class="cg" style="color:#e60012;font-weight:bold">∧</i>挿入記号`]]);
  m.onclick = (ev) => { if (!ev.target.closest('button')) return; closeCtx(); placeCaret(p, gap); };
}
// ②設置：選択した文字に示し方の印を付ける（未確定）
function placeMark(kind, p, sel) {
  const lines = selLines(p, sel);
  if (!lines.length) return;
  const k = PLACE_KINDS[kind], quads = lines.map((l) => l.r);
  const vert = (k.type === 'strike' || k.type === 'underline') && lines.every((l) => l.v);
  const a = newAnnot(k.type, p, { rect: unionRect(quads), ...(quads.length > 1 ? { quads } : {}), ...(k.mark ? { mark: k.mark } : {}), ...(vert ? { vert: true } : {}) });
  a.tbd = true;
  S.textSel = null;
  select(a.id, false);
  refreshAll();
}
// 挿入記号：文字の境目に置いて、そのまま文字入力へ（挿入は文字が必須。空で閉じると記号ごと取り消し）
function placeCaret(p, gap) {
  const d = { start: toScreen(p, gapPt(gap, S.insUp)), gap };
  const caret = newCaret(p, d);
  addInsertLine(p, caret, gap);
  const t = addInsertBeside(p, caret, '');
  caret.text = '';
  select(t.id, false);
  S.clicked = t.id;
  refreshAll();
  openEditor(t, true);
}
// ③未確定の指示箇所に文字の扱いを決める。in＝直書き、lead＝引出し線、none＝テキストなし
function addNoteTo(id, kind) {
  const a = byId(id);
  if (!a || a.link || !INSTR_TYPES.includes(a.type) || a.type === 'caret') return;
  const p = S.pages[a.page];
  pushUndo();
  if (kind === 'none') { a.tbd = false; a.noText = true; a.modified = Date.now(); refreshAll(); return; }
  const r = scrRect(p, (a.quads || [a.rect])[0]);
  const note = kind === 'in' ? addInlineFix(p, a, '') : addTraceCallout(p, a, a.vert ? [r.x + r.w, r.y + r.h / 2] : [r.x + r.w / 2, r.y], '');
  note.layer = a.layer; note.color = a.color;
  a.tbd = false; delete a.noText; a.modified = Date.now();
  select(note.id, false);
  S.clicked = note.id;
  refreshAll();
  openEditor(note, true, { tbd: true });
}

// ---- 「テキスト」ボタン：未確定の指示箇所の真下。ホバーしている間だけ出す（ドラッグ中・入力中は出さない）
let tbdEl = null, tbdTimer = 0;
function tbdAt(p, pt) {
  for (let i = S.annots.length - 1; i >= 0; i--) {
    const a = S.annots[i];
    if (!a.tbd || a.page !== p.i || !S.layers.find((l) => l.id === a.layer)?.visible) continue;
    for (const q of a.quads || [a.rect]) {
      const r = scrRect(p, q);
      if (pt[0] >= r.x - 4 && pt[0] <= r.x + r.w + 4 && pt[1] >= r.y - 4 && pt[1] <= r.y + r.h + 4) return a;
    }
  }
  return null;
}
function tbdHover(p, pt) {
  if (isPhone()) return;
  const a = tbdAt(p, pt);
  if (!a) return tbdLater();
  clearTimeout(tbdTimer);
  if (tbdEl?.dataset.id === a.id && !tbdEl.hidden) return;
  showTbd(a, p);
}
function tbdLater() { clearTimeout(tbdTimer); tbdTimer = setTimeout(hideTbd, 250); }
function hideTbd() {
  clearTimeout(tbdTimer);
  if (tbdEl) { tbdEl.hidden = true; tbdEl.classList.remove('open'); }
}
function showTbd(a, p) {
  if (!tbdEl) {
    tbdEl = document.createElement('div');
    tbdEl.id = 'tbdBtn';
    tbdEl.innerHTML = `<div class="bar"><button type="button" class="main" data-k="in" title="直書きでテキストを入れる"><svg class="tt" viewBox="0 0 20 20"><path d="M3 5V3.5h11V5M8.5 3.5v11M6 14.5h5M15.5 10v6M13 13h5"/></svg>テキスト</button><button type="button" class="more" data-k="more" title="引出し線・テキストなし">▾</button></div>
      <div class="menu">${['in', 'lead', 'none'].map((k) => `<button type="button" data-k="${k}">${ICO_NOTE[k]}${NOTE_LABEL[k]}</button>`).join('')}</div>`;
    document.body.append(tbdEl);
    tbdEl.addEventListener('pointerenter', () => clearTimeout(tbdTimer));
    tbdEl.addEventListener('pointerleave', tbdLater);
    tbdEl.addEventListener('pointerdown', (e) => e.preventDefault()); // 入力欄などのフォーカスを動かさない
    tbdEl.addEventListener('click', (e) => {
      const k = e.target.closest('button')?.dataset.k;
      if (!k) return;
      if (k === 'more') return tbdEl.classList.toggle('open');
      const id = tbdEl.dataset.id;
      hideTbd();
      addNoteTo(id, k);
    });
  }
  const r = scrRect(p, (a.quads || [a.rect])[0]), box = p.svg.getBoundingClientRect();
  tbdEl.dataset.id = a.id;
  tbdEl.hidden = false;
  tbdEl.classList.remove('open');
  tbdEl.style.left = box.left + r.x + r.w / 2 + 'px'; // 指示箇所の真下（中央）
  tbdEl.style.top = box.top + r.y + r.h + 3 + 'px';
}
document.addEventListener('pointerdown', (e) => { if (tbdEl && !tbdEl.contains(e.target)) hideTbd(); }, true);
document.addEventListener('scroll', hideTbd, true);

// ---------------------------------------------------------------- 当たり判定
// 画面上のpxで判定するので、拡大するほどPDF上の判定範囲は狭くなり、隣に描きやすくなる
let HIT_TOL = 6; // 画面のpx。タッチでは指の太さを見込んで広げる（platform.init から setHitTol で切り替え）
// 文字に沿って付くマーク注釈の種類（取消線系の赤字ツールは strike）
const markType = (t) => (t === 'highlight' || t === 'underline' ? t : 'strike');
function segDist(q, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(q[0] - (a[0] + t * dx), q[1] - (a[1] + t * dy));
}
function rectDist(q, r) { // 枠の外なら外側までの距離、内側なら0
  const dx = Math.max(r.x - q[0], 0, q[0] - (r.x + r.w)), dy = Math.max(r.y - q[1], 0, q[1] - (r.y + r.h));
  return Math.hypot(dx, dy);
}
// 種類ごとの「注釈からの距離」（画面px）。線状のものは線から、塗り・文字の枠は内側を0とする
function annotDist(p, a, q) {
  const sc = p.viewport.scale, hw = Math.max(1, (a.width ?? 1) * sc) / 2;
  const polyDist = (pts) => { let d = Infinity; for (let i = 1; i < pts.length; i++) d = Math.min(d, segDist(q, pts[i - 1], pts[i])); return pts.length === 1 ? Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]) : d; };
  switch (a.type) {
    case 'line': case 'arrow': return polyDist(a.points.map((x) => toScreen(p, x))) - hw;
    case 'ink': return Math.min(...a.strokes.map((s) => polyDist(s.map((x) => toScreen(p, x))))) - hw;
    case 'highlight': case 'strike': case 'underline': return Math.min(...(a.quads || [a.rect]).map((x) => rectDist(q, scrRect(p, x))));
    case 'caret': { const ps = caretPoints(a); return rectDist(q, scrRect(p, [Math.min(...ps.map((v) => v[0])), Math.min(...ps.map((v) => v[1])), Math.max(...ps.map((v) => v[0])), Math.max(...ps.map((v) => v[1]))])); }
    case 'note': return rectDist(q, scrRect(p, [a.pt[0], a.pt[1] - 18, a.pt[0] + 18, a.pt[1]]));
    case 'rect': case 'ellipse': {
      const r = scrRect(p, a.rect);
      const filled = !!fillOf(a);
      if (a.type === 'rect') {
        const out = rectDist(q, r);
        if (out > 0 || filled) return out - (out > 0 ? hw : 0);
        return Math.min(q[0] - r.x, r.x + r.w - q[0], q[1] - r.y, r.y + r.h - q[1]) - hw; // 塗りなし：枠線の近くだけ
      }
      const rx = r.w / 2, ry = r.h / 2, cx = r.x + rx, cy = r.y + ry;
      const k = Math.hypot((q[0] - cx) / (rx || 1), (q[1] - cy) / (ry || 1)); // 1 が楕円の線上
      if (filled && k <= 1) return 0;
      return Math.abs(k - 1) * Math.min(rx, ry) - hw;
    }
    case 'freetext': case 'symbol': case 'callout': {
      let d = rectDist(q, scrRect(p, a.rect));
      if (a.type === 'callout') d = Math.min(d, segDist(q, toScreen(p, calloutJoint(a.rect, a.anchor)), toScreen(p, a.anchor)));
      return d;
    }
  }
  return Infinity;
}
// 点 q（画面座標）の近くにある注釈。重なっていれば上（後から描いたもの）・近いものを優先
function hitAnnot(p, q) {
  let best = null, bd = HIT_TOL + 0.001;
  for (let i = S.annots.length - 1; i >= 0; i--) {
    const a = S.annots[i];
    if (a.page !== p.i || !layerOf(a)?.visible) continue;
    const d = Math.max(0, annotDist(p, a, q));
    if (d < bd - 0.5) { bd = d; best = a; }
  }
  return best;
}

// Alt 操作：Alt を押している間（または「Alt固定」が入っているとき）だけ、選んだツールで描く。ふだんは選択（文字の選択・注釈の選択）。
// 固定が入っているときに Alt を押すと、その間だけ選択に戻る。Ctrl／Shift だけを押しているときは複数選択を優先し、Alt との同時押しは何もしない
const hasMod = (e) => e.ctrlKey || e.shiftKey || e.metaKey;
const isDraw = (e) => (!!e.altKey !== S.altLatch) && !(!e.altKey && hasMod(e));
// 選択ツール・校正の途中は、Alt で「PDFの文字に挿入・削除の指示」を入れる
const isAltSel = (t) => isSelTool(t) || t === 'proof';
// 画面の見た目（十字カーソルなど）。キーの状態だけで決める
const drawLook = () => S.altDown !== S.altLatch && !isSelTool(S.tool) && S.tool !== 'pan';
const MODES = {
  sel: { name: '選択ツール', tip: '' },
  proof: { name: '校正ツール', tip: '<kbd>Alt</kbd>＋クリックで挿入記号／<kbd>Alt</kbd>＋ドラッグで校正指示' },
  anno: { name: '注記ツール', tip: '<kbd>Alt</kbd>を押しながらクリック・ドラッグで書き込む' },
};
function syncMode() {
  const on = drawLook(), mk = on && MARK_TYPES.includes(S.tool);
  for (const p of S.pages) {
    if (!p?.svg) continue;
    p.svg.classList.toggle('drawing', on); p.el.classList.toggle('drawing', on); p.svg.classList.toggle('marking', mk);
  }
  const b = $('#btnAlt');
  if (b) {
    b.classList.toggle('on', S.altLatch); b.classList.toggle('held', S.altDown && !S.altLatch);
    b.disabled = S.tool === 'pan';
    b.setAttribute('aria-pressed', S.altLatch ? 'true' : 'false');
    // ボタンはいま選んでいるツールを示し、校正・注記では右に Alt の使い方を出す
    const m = MODES[S.tool === 'pan' || isSelTool(S.tool) ? 'sel' : S.tool === 'proof' || ['symbol', 'insert'].includes(S.tool) ? 'proof' : 'anno'];
    $('#btnAltText').textContent = m.name;
    platform.syncMode?.(m, api);
    const chip = $('#altChip');
    if (chip.dataset.mode !== m.name) { chip.dataset.mode = m.name; chip.innerHTML = m.tip; chip.hidden = !m.tip; }
  }
}
function setAltDown(on) { if (S.altDown !== on) { S.altDown = on; setHover(null); syncMode(); } }
function setAltLatch(on) { S.altLatch = on; setHover(null); syncMode(); }
// マウスを重ねた時点で、クリックすると選択される注釈を枠で示す（カーソルも移動用に変わる）
function onHover(e, p) {
  if (S.drag || e.buttons) return;
  if (S.altDown !== e.altKey) setAltDown(e.altKey);
  if ((S.editor && !S.editor.standby) || S.tool === 'pan' || S.space || e.target.closest('[data-handle]')) { setHover(null); showGap(p, null); p.svg.classList.remove('ontext'); hideTbd(); return; }
  const draw = isDraw(e), altSel = isAltSel(S.tool);
  const pt = localPt(e, p);
  tbdHover(p, pt);
  const a = draw ? null : hitAnnot(p, pt);
  const onText = (!draw || altSel) && !a && nearestChar(p, pt, 3) >= 0; // 文字の上では文字入力のカーソル
  setHover(a ? { page: p.i, id: a.id } : null);
  showGap(p, draw && (S.tool === 'insert' || S.tool === 'symbol' || (altSel && onText)) ? gapAt(p, pt) : null);
  p.svg.classList.toggle('ontext', onText);
}
function setHover(h) {
  const old = S.hover;
  if (old?.id === h?.id && old?.page === h?.page) return;
  S.hover = h;
  for (const i of new Set([old?.page, h?.page])) if (i != null && S.pages[i]) drawPage(S.pages[i]);
}

// いま選択中のグループ（または、その中の1つ）の一員か。そうなら選択ツールのままで部分選択の動きになる
function inSelGroup(a) {
  const cur = byId(S.selected);
  return !!(a.gid && cur && cur.gid === a.gid);
}
function onDown(e, p) {
  if (e.button !== 0) return;
  e.preventDefault(); // 既定のフォーカス移動で編集中のテキスト欄が閉じないように
  if (e.altKey && hasMod(e)) return; // Alt と Ctrl／Shift の同時押しは何もしない（Windows の Alt＋Shift は入力言語の切り替え）
  if (S.altDown !== e.altKey) setAltDown(e.altKey);
  // 入力中に外側をクリックしたら、入力を終えるだけ（未入力なら取り消し、入力済みなら確定）。新しくは作らない
  const waiting = S.editor?.standby ? S.editor.id : null;
  if (waiting) commitEditor();
  if (S.editor) {
    const next = instrOf(hitAnnot(p, localPt(e, p))), cur = instrOf(byId(S.editor.id));
    const other = next && next.t !== cur?.t ? hitAnnot(p, localPt(e, p)) : null;
    commitEditor(); setHover(null);
    if (!other || !S.annots.includes(other)) return; // 別の指示を押したときは、そのまま選ぶ
  }
  // 左パネルなどの入力欄にフォーカスが残っていると Delete などがそちらに行くので、PDF上を押したら外す
  const act = document.activeElement;
  if (act?.matches?.('input, textarea, select, button')) act.blur();
  const pt = localPt(e, p);
  const pdfPt = toPdf(p, pt);
  // Alt なし（固定なし）：どのツールでも選択。Alt あり：選んだツールで描く
  const draw = isDraw(e);
  const tool = draw || isSelTool(S.tool) ? S.tool : 'select';
  const hEl = e.target.closest('[data-handle]');
  const hadSel = !!S.textSel;
  if (S.textSel) { S.textSel = null; drawAll(); }
  // 選択ツール・校正の途中：Alt＋クリック／ドラッグで、PDFの文字に挿入・削除の指示を入れる
  if (draw && !hEl && isAltSel(tool)) {
    const ci = nearestChar(p, pt, 3);
    if (ci >= 0) { startTextSel(e, p, pt, ci, null, null); S.drag.alt = true; return; }
  }
  // 既存の注釈の近く（画面で6px以内）なら選択。Alt を押していれば必ず新しく描く
  const hitA = !hEl && !draw ? hitAnnot(p, pt) : null;
  const hit = hitA ? { dataset: { id: hitA.id } } : null;
  // 校正の途中：Alt＋クリック／ドラッグ（上の処理）だけが効く
  if (tool === 'proof' && !hEl && !hit) { status('校正：Alt＋クリックで挿入記号、Alt＋ドラッグで校正指示。左パネルで指示箇所の表示と内容を選ぶと、その指示を入れられます'); return; }
  const symM = tool === 'symbol' && !!S.symbolText && S.symMark !== 'none'; // 指示に示し方（線・斜線・四角・下線）があるとき
  const markTool = symM ? symKind().type : { highlight: 'highlight', underline: 'underline', strike: 'strike' }[tool];
  // マーカー・取消線・赤字・トル：Alt＋ドラッグで、PDFの文字の近くなら文字をなぞって付ける（文字のない所は範囲指定）
  if (markTool && !hEl && !hit) {
    const ci = nearestChar(p, pt, 16);
    if (ci >= 0) { startTextSel(e, p, pt, ci, markTool, symM ? 'sym' : null); S.drag.range = { tool, symM }; return; }
  }
  if (isSelTool(tool) || hEl || hit) {
    const aEl = hEl || hit;
    if (!aEl) {
      // 注釈のない所：PDFの文字の上ならドラッグで文字を選択
      const ci = nearestChar(p, pt, 3);
      if (ci >= 0 && isSelTool(tool)) return startTextSel(e, p, pt, ci, null, null);
      if (S.selected || hadSel) select(null);
      return;
    }
    const a = byId(aEl.dataset.id);
    // Ctrl／Shift＋クリック：複数選択（グループ化の対象に加える・外す）
    if (!hEl && (e.ctrlKey || e.shiftKey || e.metaKey)) return togglePick(a.id);
    // ダブルクリック：押した時点で注釈を描き直すため、ブラウザの dblclick が来ないことがある。ここで自前で判定する
    const now = Date.now(), ld = S.lastDown;
    S.lastDown = { id: a.id, t: now, x: e.clientX, y: e.clientY };
    if (!hEl && ld && ld.id === a.id && now - ld.t < 450 && Math.hypot(e.clientX - ld.x, e.clientY - ld.y) < 6 && canEditText(a)) {
      S.lastDown = null;
      clickSelect(a.id, true, tool === 'direct' || inSelGroup(a));
      openEditor(a, false);
      return;
    }
    const direct = (tool === 'direct' || inSelGroup(a)) && canSingle(a); // 選択したグループの中の指示箇所・文字をつかんだときは、その1つだけを選ぶ（部分選択）
    clickSelect(a.id, true, direct);
    S.drag = { mode: hEl ? hEl.dataset.handle : 'move', p, start: pt, a, orig: JSON.parse(JSON.stringify(a)), box: shapeBox(p, a), moved: false, direct, again: waiting === a.id };
    if (direct && S.drag.mode === 'move') {
      // 引出し線の箱は箱だけ（先端は固定）。取消線・∧は文字にスナップし、結び付いた引出し線の先端と挿入文字は付いてくる
      if (a.type === 'callout') S.drag.boxOnly = true;
      else if ((a.type === 'strike' || a.type === 'caret') && a.gid) {
        S.drag.group = membersOf(a).filter((m) => m !== a && m.page === a.page).map((m) => [m, JSON.parse(JSON.stringify(m))]);
      }
    } else if (S.drag.mode === 'move' && a.gid) {
      if (a.type === 'callout') S.drag.boxOnly = true;
      else S.drag.group = membersOf(a).filter((m) => m !== a && m.page === a.page).map((m) => [m, JSON.parse(JSON.stringify(m))]);
    }
  } else if (tool === 'note' || tool === 'caret') {
    const a = newAnnot(tool, p, { pt: pdfPt });
    select(a.id); openEditor(a, true);
    return;
  } else if (tool === 'insert') {
    // 標準：クリック（ドラッグしても同じ）で∧＋行の上に文字（線なし）
    // 引出し線：クリックでも引出し線の先に文字。ドラッグで文字の位置を指定（判定は onMove / onUp）
    // PDFの文字の近くなら、文字の境目（行の下端）に合わせる
    const gap = gapAt(p, pt);
    const start = gap ? toScreen(p, gapPt(gap, S.insUp)) : pt;
    // 文字の上から始めたときは、文字をなぞれば校正指示にする（onMove）。ci はなぞり始めの文字
    S.drag = { mode: 'insdown', p, start, a: null, gap, from: pt, ci: nearestChar(p, pt, 3) };
    try { p.svg.setPointerCapture(e.pointerId); } catch { /* 合成イベント */ }
    return;
  } else if (symM) {
    // 示し方あり：文字のない所でも、ドラッグした範囲に下線・四角を付けて指示を入れる
    const k = symKind();
    const a = newAnnot(k.type, p, { rect: pdfRect(p, pt, pt), ...(k.mark ? { mark: k.mark } : {}) });
    S.drag = { mode: 'create', p, start: pt, a, creating: true, trace: 'sym' };
  } else if (tool === 'symbol') {
    // クリックなら記号を置く。ドラッグしたら引出し線付きにする（判定は onMove / onUp）
    if (!S.symbolText) return;
    // PDFの文字の近くなら、文字の境目（行の高さの中央）を指す
    const gap = gapAt(p, pt);
    S.drag = { mode: 'symdown', p, start: gap ? toScreen(p, [gap.x, (gap.y1 + gap.y2) / 2]) : pt, a: null, gap };
    try { p.svg.setPointerCapture(e.pointerId); } catch { /* 合成イベント */ }
    return;
  } else if (tool === 'strike') {
    const a = newAnnot('strike', p, { rect: pdfRect(p, pt, pt) });
    S.drag = { mode: 'create', p, start: pt, a, creating: true, trace: null };
  } else if (tool === 'ink') {
    const a = newAnnot('ink', p, { strokes: [[pdfPt]] });
    S.drag = { mode: 'ink', p, start: pt, a };
  } else if (tool === 'line' || tool === 'arrow') {
    const a = newAnnot(tool, p, { points: [pdfPt, pdfPt.slice()] });
    S.drag = { mode: 'p1', p, start: pt, a, creating: true };
  } else if (tool === 'callout') {
    const sc = p.viewport.scale;
    const a = newAnnot('callout', p, { anchor: pdfPt, rect: pdfRect(p, pt, [pt[0] + 130 * sc, pt[1] + 20 * sc]) });
    S.drag = { mode: 'calloutbox', p, start: pt, a, creating: true };
  } else {
    const a = newAnnot(tool, p, { rect: pdfRect(p, pt, pt) });
    S.drag = { mode: 'create', p, start: pt, a, creating: true };
  }
  select(S.drag?.a.id ?? null, false, !!S.drag?.direct);
  try { p.svg.setPointerCapture(e.pointerId); } catch { /* 指を離す瞬間のタップなど */ }
  drawPage(p);
}

function startTextSel(e, p, pt, ci, apply, trace) {
  S.selected = null;
  S.textSel = { page: p.i, i0: ci, i1: ci };
  S.drag = { mode: 'textsel', p, start: pt, apply, trace };
  try { p.svg.setPointerCapture(e.pointerId); } catch { /* 合成イベント */ }
  drawAll(); renderProps(); renderPanel();
}

function onMove(e) {
  const d = S.drag;
  if (!d) return;
  const pt = localPt(e, d.p), p = d.p;
  if (d.mode === 'textsel') {
    // マーカー系：最初の1文字のまま、文字のない所へドラッグしたら、その範囲を指定する
    if (d.range && S.textSel.i0 === S.textSel.i1 && Math.hypot(pt[0] - d.start[0], pt[1] - d.start[1]) > 6 && !charNear(p, pt, 16)) {
      const { tool, symM } = d.range, k = symM ? symKind() : null;
      S.textSel = null;
      const a = newAnnot(k ? k.type : tool, p, { rect: pdfRect(p, d.start, d.start), ...(k?.mark ? { mark: k.mark } : {}) });
      S.drag = { mode: 'create', p, start: d.start, a, creating: true, trace: symM ? 'sym' : null };
      select(a.id, false);
      return onMove(e);
    }
    if (d.alt && Math.hypot(pt[0] - d.start[0], pt[1] - d.start[1]) > 4) d.moved = true;
    const ci = nearestChar(p, pt);
    if (ci >= 0 && ci !== S.textSel.i1) { S.textSel.i1 = ci; d.moved = true; drawPage(p); }
    return;
  }
  const dist = Math.hypot(pt[0] - d.start[0], pt[1] - d.start[1]);
  if (dist > 3) d.moved = true;
  if (d.mode === 'insdown') {
    // 挿入の状態でも、文字をなぞったら校正指示（削除）。文字から離れた所へのドラッグは、これまでどおり挿入
    if (d.ci >= 0 && charNear(p, pt, 16)) {
      const ci = nearestChar(p, pt);
      if (ci !== d.ci && Math.hypot(pt[0] - d.from[0], pt[1] - d.from[1]) > 4) {
        S.textSel = { page: p.i, i0: d.ci, i1: ci };
        S.selected = null;
        S.drag = { mode: 'textsel', p, start: d.from, alt: true, moved: true };
        drawAll();
      }
      return;
    }
    if (dist <= 6 || S.insMode !== 'leader') return; // 標準はドラッグしても引出し線にしない
    const caret = newCaret(p, d);
    addInsertLine(p, caret, d.gap);
    const pre = insText();
    d.a = addTraceCallout(p, caret, d.start, pre);
    if (pre) { caret.text = pre; caret.modified = Date.now(); if (S.pItem === 'text') pushRecentText(pre); }
    Object.assign(d, { mode: 'calloutbox', creating: true });
    select(d.a.id, false);
  }
  if (d.mode === 'symdown') {
    if (dist <= 6) return;
    // 記号をドラッグ：始点を指す引出し線付きの記号にする
    const sc = p.viewport.scale;
    d.a = newAnnot('callout', p, {
      anchor: toPdf(p, d.start), text: symTextNow(), autoW: true, align: 1, fontSize: proofFs(p, toPdf(p, d.start)),
      rect: pdfRect(p, pt, [pt[0] + 40 * sc, pt[1] + 20 * sc]),
    });
    fitText(d.a);
    Object.assign(d, { mode: 'calloutbox', creating: true, symbol: true });
    select(d.a.id, false);
  }
  const a = d.a;
  const cur = toPdf(p, pt);
  switch (d.mode) {
    case 'move': {
      if (!d.moved) return;
      const s0 = toPdf(p, d.start);
      // 前の位置でそろえた結果を持ち越さないよう、毎回ドラッグ前の状態から動かす
      replaceProps(a, d.orig);
      for (const [m, o] of d.group || []) replaceProps(m, o);
      moveAnnot(a, d.orig, cur[0] - s0[0], cur[1] - s0[1], d.boxOnly);
      if (d.direct) {
        snapToText(p, a, d.orig);
        // 付いてくるもの：引出し線の先端（箱は固定）、横置きの挿入文字は丸ごと
        const o = d.orig, dx = a.type === 'caret' ? a.pt[0] - o.pt[0] : a.rect[0] - o.rect[0], dy = a.type === 'caret' ? a.pt[1] - o.pt[1] : a.rect[1] - o.rect[1];
        for (const [m, mo] of d.group || []) {
          if (m.type === 'callout') m.anchor = [mo.anchor[0] + dx, mo.anchor[1] + dy];
          else moveAnnot(m, mo, dx, dy);
        }
      } else {
        for (const [m, o] of d.group || []) moveAnnot(m, o, cur[0] - s0[0], cur[1] - s0[1]);
        if (MARK_TYPES.includes(a.type) && !a.gid) snapMarkRect(p, a); // 単独のマーカー・取消線は文字にスナップ
      }
      break;
    }
    case 'create': a.rect = pdfRect(p, d.start, pt); break;
    case 'ink': a.strokes[a.strokes.length - 1].push(cur); break;
    case 'p0': case 'p1': a.points[+d.mode[1]] = cur; break;
    case 'anchor': a.anchor = d.direct ? snapAnchor(p, a, pt, cur) : cur; break;
    case 'calloutbox': {
      // 画面上で、アンカーより左へドラッグしたら枠の右端を、右なら左端をポインタに合わせる
      const r = scrRect(p, a.rect);
      const x0 = pt[0] < d.start[0] - 10 ? pt[0] - r.w : pt[0];
      a.rect = pdfRect(p, [x0, pt[1] - r.h], [x0 + r.w, pt[1]]);
      break;
    }
    default:
      if (BOX_HANDLES.includes(d.mode) && d.box) {
        if (!d.creating && d.orig) replaceProps(a, d.orig);
        resizeBox(d, pt);
        if (MARK_TYPES.includes(a.type) && !d.creating) snapMarkRect(p, a); // 大きさを変えたときも文字にそろえる
      }
  }
  drawPage(p);
}

function onUp() {
  const d = S.drag;
  if (!d) return;
  S.drag = null;
  const a = d.a, p = d.p;
  if (d.mode === 'textsel') {
    const sel = S.textSel;
    if (d.alt) { S.textSel = null; return d.moved ? altDelete(p, sel) : altInsert(p, d.start); }
    // 示し方ありの指示でも、文字のクリックは挿入記号（校正ツールの Alt＋クリックはいつも挿入記号）
    if (d.trace === 'sym' && !d.moved) { S.textSel = null; return altInsert(p, d.start); }
    if (!sel || !d.moved) { S.textSel = null; drawPage(p); renderProps(); return; }
    if (d.apply) { S.textSel = null; markSelection(d.apply, p, sel, d.trace); return; }
    renderProps(); // 選択中の文字の操作をパネルに出す
    status('文字を選択しました：Ctrl+C でコピー。マーカー／指示ツールを選ぶと、この文字に付けます');
    return;
  }
  if (d.mode === 'insdown') {
    const caret = newCaret(p, d);
    addInsertLine(p, caret, d.gap);
    const pre = insText();
    const t = S.insMode === 'leader' ? addTraceCallout(p, caret, d.start, pre) : addInsertBeside(p, caret, pre);
    if (pre) { caret.text = pre; caret.modified = Date.now(); if (S.pItem === 'text') pushRecentText(pre); }
    select(t.id, false); refreshAll(); if (!pre) openEditor(t, true);
    return;
  }
  if (d.mode === 'symdown') { finishPlaced(placeSymbol(p, d.start, symTextNow(), d.gap)); return; }
  if (!d.creating && d.mode !== 'ink' && !d.moved) {
    // クリックだけ：すぐ打てる待機状態に。待機中の注釈をもう一度クリックしたら入力状態
    if (d.mode === 'move') { if (d.again) openEditor(a, false); else standby(a); }
    return;
  }
  if (!d.creating && d.mode !== 'ink') {
    // 移動・変形の確定：変更前の状態を履歴へ
    const all = [[a, d.orig], ...(d.group || [])];
    const curs = all.map(([m]) => JSON.parse(JSON.stringify(m)));
    all.forEach(([m, o]) => replaceProps(m, o));
    pushUndo();
    all.forEach(([m], i) => replaceProps(m, curs[i]));
  }
  a.modified = Date.now();
  if (d.creating) {
    const r = a.rect && scrRect(p, a.rect);
    if (d.mode === 'calloutbox') {
      if (!d.moved) { const sc = p.viewport.scale, s = d.start; a.rect = pdfRect(p, [s[0] + 25 * sc, s[1] - 30 * sc], [s[0] + 155 * sc, s[1] - 10 * sc]); }
      if (!d.symbol && !a.link && !a.text) { const pre = nextText('callout'); if (pre) { a.text = pre; pushRecentText(pre); } }
      fitText(a);
      if ((!d.symbol || symInput()) && !a.text) openEditor(a, true);
    } else if (a.type === 'freetext') {
      if (!d.moved || r.w < 20) { const sc = p.viewport.scale; a.rect = pdfRect(p, [r.x, r.y], [r.x + 150 * sc, r.y + 20 * sc]); }
      const pre = nextText('freetext');
      if (pre) { a.text = pre; pushRecentText(pre); }
      fitText(a);
      if (!pre) openEditor(a, true);
    } else if (['strike', 'underline', 'highlight'].includes(a.type) && r.w >= 3 && r.h < 6) {
      // 横になぞっただけの場合は、なぞった位置を中心に高さ10ptの範囲とする
      const cy = r.y + r.h / 2, hh = 5 * p.viewport.scale;
      a.rect = pdfRect(p, [r.x, cy - hh], [r.x + r.w, cy + hh]);
    } else if ((r && (r.w < 3 || r.h < 3)) || (a.points && !d.moved)) {
      S.annots.splice(S.annots.indexOf(a), 1); S.undo.pop(); S.selected = null;
    }
    if (d.trace && S.annots.includes(a) && noText()) a.noText = true;
    else if (d.trace && S.annots.includes(a)) {
      // なぞって指示：取消線の上辺中央から引出し指示を出す
      const r2 = scrRect(p, a.rect);
      const ask = symInput(); // 「修正（入力）」：入力欄の文字（空ならPDF上で入力）
      const pre = ask ? nextText('replace') : '';
      const c = addFixNote(p, a, [r2.x + r2.w / 2, r2.y], ask ? pre : S.symbolText);
      select(c.id, false);
      if (pre) pushRecentText(pre);
      if (ask && !pre) { refreshAll(); openEditor(c, true); return; }
    }
  }
  if (d.mode === 'ink' && a.strokes[0].length < 2) a.strokes[0].push(a.strokes[0][0].slice());
  refreshAll();
  if (!d.creating && d.mode !== 'ink') standby(a); // 移動・変形のあとも続けて打てる
}

function shiftScreen(p, a, dx, dy) {
  const p0 = toPdf(p, [0, 0]), p1 = toPdf(p, [dx, dy]);
  moveAnnot(a, JSON.parse(JSON.stringify(a)), p1[0] - p0[0], p1[1] - p0[1]);
}

// マーカー・取消線系の注釈を、いまの範囲に中心が入る文字の枠にそろえる（行ごとの枠にも直す）。そろえられたら true
function snapMarkRect(p, a) {
  if (!p.chars?.length) return false;
  const rs = a.quads?.length ? a.quads : [a.rect];
  let i0 = -1, i1 = -1;
  p.chars.forEach((c, i) => {
    const cx = (c.x1 + c.x2) / 2, cy = (c.y1 + c.y2) / 2;
    if (rs.some((r) => cx >= r[0] && cx <= r[2] && cy >= r[1] && cy <= r[3])) { if (i0 < 0) i0 = i; i1 = i; }
  });
  if (i0 < 0) return false;
  const lines = selLines(p, { i0, i1 });
  if (!lines.length) return false;
  const quads = lines.map((l) => l.r);
  a.rect = unionRect(quads);
  if (quads.length > 1) a.quads = quads; else delete a.quads;
  if (a.type === 'strike' || a.type === 'underline') { if (lines.every((l) => l.v)) a.vert = true; else delete a.vert; }
  return true;
}
// 部分選択での移動：取消線は行の中心・文字の境目へ、∧は文字の境目へスナップ（文字がなければそのまま）
function snapToText(p, a, o) {
  const sc = p.viewport.scale;
  if (a.type === 'caret') {
    const gap = gapAt(p, toScreen(p, a.pt), !!a.down);
    if (gap) { a.pt = gapPt(gap, !!a.down); if (gap.v) a.vert = true; else delete a.vert; }
    return;
  }
  if (MARK_TYPES.includes(a.type) && snapMarkRect(p, a)) return;
  if (a.type !== 'strike' || a.quads || !p.chars?.length) return;
  const [x0, y0, x1, y1] = a.rect, cy = (y0 + y1) / 2;
  const ci = nearestChar(p, toScreen(p, [(x0 + x1) / 2, cy]), 24);
  if (ci < 0) return;
  const c = p.chars[ci], mid = (c.y1 + c.y2) / 2;
  // 同じ行（縦の位置が近い）の文字の左右の境目のうち、枠の左端・右端に近いものへ
  const row = p.chars.filter((q) => !q.v && Math.abs((q.y1 + q.y2) / 2 - mid) < (c.y2 - c.y1) * 0.5);
  let best = 0, bd = Infinity;
  for (const q of row) for (const bx of [q.x1, q.x2]) {
    for (const edge of [x0, x1]) { const dd = Math.abs(bx - edge); if (dd < bd) { bd = dd; best = bx - edge; } }
  }
  const dx = bd * sc < 12 ? best : 0, dy = mid - cy;
  a.rect = [x0 + dx, y0 + dy, x1 + dx, y1 + dy];
}
// 引出し線の先端：同じグループの取消線の上辺中央・∧の先端が近ければそこへ
function snapAnchor(p, a, pt, cur) {
  for (const m of membersOf(a)) {
    if (m === a) continue;
    const t = m.type === 'caret' ? m.pt : m.type === 'strike' ? [(m.rect[0] + m.rect[2]) / 2, m.rect[3]] : null;
    if (!t) continue;
    const q = toScreen(p, t);
    if (Math.hypot(q[0] - pt[0], q[1] - pt[1]) < 10) return t;
  }
  return cur;
}
// 注釈の中身を src の内容に丸ごと置き換える（src にない項目は消す）
function replaceProps(a, src) {
  for (const k of Object.keys(a)) if (!(k in src)) delete a[k];
  Object.assign(a, JSON.parse(JSON.stringify(src)));
}
function moveAnnot(a, o, dx, dy, boxOnly = false) {
  const mv = (q) => [q[0] + dx, q[1] + dy];
  const mr = (r) => [r[0] + dx, r[1] + dy, r[2] + dx, r[3] + dy];
  if (o.rect) a.rect = mr(o.rect);
  if (o.quads) a.quads = o.quads.map(mr);
  if (o.points) a.points = o.points.map(mv);
  if (o.strokes) a.strokes = o.strokes.map((s) => s.map(mv));
  if (o.pt) a.pt = mv(o.pt);
  if (o.anchor && !boxOnly) a.anchor = mv(o.anchor);
}

// 画面上で文字を編集できる注釈（ダブルクリック・Enter）
const canEditText = (a) => TEXT_TYPES.includes(a.type) || a.type === 'note' || a.type === 'caret'; // 図形・線・マーカーへのコメント入力はしない
function onDbl(e, p) {
  const a = hitAnnot(p, localPt(e, p));
  if (!a || !canEditText(a) || (S.editor?.id === a.id && !S.editor.standby)) return;
  openEditor(a, false);
}

// ---------------------------------------------------------------- テキスト編集
// クリックで選んだらすぐ打てる注釈（トル・校正記号などの定型の指示と、付箋は除く）
const canStandby = (a) => !!a && TEXT_TYPES.includes(a.type) && !DEL_ITEMS.includes(a.text) && !isSymText(a.text);
// 待機状態：見えない入力欄にキー入力だけを受ける（マウスは注釈が受けるので、移動・ハンドルはそのまま）
// 指示箇所（取消線・∧・縦線など）を選んだときは、結び付いた指示の文字へ打つ（選択は指示箇所のまま、点線とカーソルを文字に出す）
function noteBehind(a) {
  if (!a || TEXT_TYPES.includes(a.type)) return null;
  const inst = instrOf(a), n = inst ? inst.n : a.link ? byId(a.link) : null;
  return n && TEXT_TYPES.includes(n.type) ? n : null;
}
function standby(a) {
  const n = noteBehind(a), t = n || a;
  if (canStandby(t)) openEditor(t, false, { standby: true, cue: !!n });
  renderStyleBar(); // 選び直した注釈の設定を出す
}
// 待機中に打ち始めた：入力欄を見せて、ふつうの編集にする
function wake() {
  const ed = S.editor;
  if (!ed?.standby) return;
  ed.standby = false;
  ed.ta.classList.remove('standby', 'cue');
  drawPage(S.pages[ed.a.page]);
  renderPanel();
  setTxState(true);
}
// 待機中の移動・削除・ページ送り・Ctrl の操作は、入力欄を閉じて画面全体の操作へ渡す
function standbyKey(e) {
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (e.key === 'Escape') { e.preventDefault(); commitEditor(); return true; }
  const pass = mod ? !['control', 'meta', 'v', 'x', 'a', 'enter'].includes(k) : /^(Delete|Backspace| |Arrow\w+|Page\w+|Home|End|Enter)$/.test(e.key);
  if (!pass) return false;
  e.preventDefault();
  commitEditor();
  const c = new KeyboardEvent('keydown', { key: e.key, code: e.code, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, bubbles: true, cancelable: true });
  document.body.dispatchEvent(c);
  return true;
}
// 文字の注釈の入力欄：置いたあとと同じ位置・大きさ・線・塗り・文字で入力する
function placeEditor(p, a, ta, text) {
  const sc = p.viewport.scale, fs = a.fontSize * sc;
  const tmp = { ...a, rect: a.rect.slice(), text };
  fitText(tmp);
  const r = scrRect(p, tmp.rect), bw = strokeW(a) * sc, pad = (padOf(a) - strokeW(a)) * sc, da = dashArray(a);
  Object.assign(ta.style, {
    left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px',
    fontSize: fs + 'px', lineHeight: LINE_H, fontFamily: screenFont(a), color: a.color, textAlign: a.align === 1 ? 'center' : 'left',
    background: fillOf(a) || 'transparent', border: bw > 0 ? `${bw}px ${da ? 'dashed' : 'solid'} ${a.color}` : '0',
    // 上の余白は、行の高さの分だけ詰めて、置いたあとの文字の高さにそろえる
    padding: `${Math.max(0, pad - fs * 0.12)}px ${pad}px 0`, opacity: a.opacity ?? 1,
    whiteSpace: a.type === 'symbol' || a.autoW ? 'pre' : 'pre-wrap',
  });
}
function openEditor(a, isNew, opts = {}) {
  commitEditor();
  if (!canEditText(a)) return;
  const p = S.pages[a.page];
  const sc = p.viewport.scale;
  const ta = document.createElement('textarea');
  ta.className = 'editor';
  if (TEXT_TYPES.includes(a.type)) {
    ta.classList.add('inline');
    placeEditor(p, a, ta, a.text || '');
  } else {
    const anchor = a.pt ? toScreen(p, a.pt) : (() => { const r = scrRect(p, a.rect); return [r.x, r.y + r.h]; })();
    Object.assign(ta.style, { left: anchor[0] + 10 + 'px', top: anchor[1] + 4 + 'px', width: '220px', height: '80px', fontSize: '13px' });
    ta.placeholder = a.type === 'caret' ? '挿入するテキスト' : 'テキスト';
  }
  ta.value = a.text || '';
  if (opts.standby) ta.classList.add('standby');
  if (opts.cue) ta.classList.add('cue');
  p.el.append(ta);
  S.editor = { id: a.id, ta, isNew, a, standby: !!opts.standby, tbd: !!opts.tbd };
  drawPage(p);
  if (!opts.noFocus) {
    // PDF上に入力欄を出すとき、左パネルにも同じ文字の入力欄を出す（新規作成でも）
    if (!opts.cue && S.selected !== a.id) S.selected = a.id;
    renderPanel(); renderProps();
    ta.focus({ preventScroll: true });
  }
  ta.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (zoomKey(e)) return;
    if (S.editor?.ta === ta && S.editor.standby && standbyKey(e)) return;
    if (!S.editor?.standby && textSpaceKey(e)) return;
    if (e.key === 'Escape') { e.preventDefault(); cancelEditor(); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); commitEditor(); }
  });
  ta.addEventListener('input', (e) => {
    wake();
    // 左パネルの入力欄へ同じ文字を写す（日本語の変換中は待つ）
    const pt = $('#nextText');
    if (pt.dataset.id === a.id && !e.isComposing && pt.value !== ta.value) pt.value = ta.value;
    if (TEXT_TYPES.includes(a.type)) placeEditor(p, a, ta, ta.value);
  });
  ta.addEventListener('compositionend', () => ta.dispatchEvent(new Event('input')));
  // 左パネルの入力欄へフォーカスが移るときは確定しない（同じ編集を続ける）
  ta.addEventListener('blur', () => setTimeout(() => { if (S.editor?.ta !== ta) return; const act = document.activeElement; if ((act?.id === 'nextText' && act.dataset.id === a.id) || act?.id === 'zoomSelect') return; commitEditor(); }, 0));
}

// 左パネルの入力欄（#nextText）で打った文字を、PDF上の編集（入力欄・枠）へ打つたびに反映する。編集が始まっていなければここで始める
function panelToSession(a, pta) {
  if (!S.editor || S.editor.id !== a.id) openEditor(a, false, { noFocus: true });
  const ed = S.editor;
  if (ed.ta.value !== pta.value) { ed.ta.value = pta.value; ed.ta.dispatchEvent(new Event('input')); }
  setTxState(true);
}
function setTxState(on) { $('#txBtns').style.display = on ? '' : 'none'; }
function commitEditor() {
  const ed = S.editor;
  if (!ed) return;
  S.editor = null;
  ed.ta.remove();
  if (ed.standby) return renderPanel(); // 打たずに閉じた：何も変えない
  const a = byId(ed.id);
  if (!a) return refreshAll();
  const t = ed.ta.value.replace(/\s+$/, '');
  const linked = a.link ? byId(a.link) : null;
  if (ed.tbd && !t) { // 「テキスト」ボタンで開いた入力を空で閉じた：文字を外し、指示箇所を未確定に戻す（方式の選択も取り消す）
    S.undo.pop();
    S.annots.splice(S.annots.indexOf(a), 1);
    if (linked) { delete linked.link; linked.tbd = true; }
    fixGroup(a.gid);
    S.selected = linked ? linked.id : null;
    return refreshAll();
  }
  const inst = !t && instrOf(a);
  if (inst) {
    if (ed.isNew) S.undo.pop(); else pushUndo();
    dropInstr(inst);
    S.selected = null;
  } else if (!t && (TEXT_TYPES.includes(a.type) || a.type === 'note')) {
    const remove = (x) => S.annots.splice(S.annots.indexOf(x), 1);
    if (ed.isNew) {
      remove(a);
      if (linked?.type === 'caret') { const vl = insertLineOf(linked); if (vl) remove(vl); remove(linked); S.undo.pop(); } // 挿入指示：∧ごと取り消す
      else if (linked) delete linked.link; // 赤字：取消線だけ残す
      else S.undo.pop();
    } else { pushUndo(); remove(a); if (linked) delete linked.link; }
    fixGroup(a.gid);
    S.selected = null;
  } else if (t !== a.text) {
    if (!ed.isNew) pushUndo();
    a.text = t; a.modified = Date.now(); fitText(a);
    if (a.type !== 'symbol') pushRecentText(t);
  }
  // 挿入指示：引出し指示と∧の文字をそろえる（Acrobat の挿入テキストにも入る）
  if (t && linked && (linked.type === 'caret' || a.type === 'caret') && linked.text !== t) {
    linked.text = t; linked.modified = Date.now(); fitText(linked);
  }
  refreshAll();
}
function cancelEditor() {
  const ed = S.editor;
  if (!ed) return;
  ed.ta.value = ed.isNew ? '' : ed.a.text;
  commitEditor();
}

// ---------------------------------------------------------------- グループ
// 注釈の gid が同じものが1つのグループ（gid は親＝最初の注釈の id）。同じレイヤーに置く。
// 書き出し時は標準の返信グループ（/IRT＋/RT /Group）と /ProofGroup にする
const membersOf = (a) => (a.gid ? S.annots.filter((x) => x.gid === a.gid) : [a]);
// 校正の指示（印＋文字、挿入記号＋縦線＋文字）は、分けられない1組。グループの解除・ほかとの結合・一部だけの削除はできない
const instrUnit = (a) => !!a?.gid && INSTR_TYPES.includes(byId(a.gid)?.type);
// 1件になった・親がいなくなったグループを整える
function fixGroup(gid) {
  if (!gid) return;
  const m = S.annots.filter((x) => x.gid === gid);
  if (m.length < 2) m.forEach((x) => delete x.gid);
  else if (!m.some((x) => x.id === gid)) m.forEach((x) => { x.gid = m[0].id; });
}
function makeGroup(list) {
  const all = [...new Set(list.flatMap(membersOf))].sort((x, y) => S.annots.indexOf(x) - S.annots.indexOf(y));
  if (all.length < 2) return null;
  const olds = new Set(all.map((x) => x.gid).filter(Boolean));
  for (const x of all) { x.gid = all[0].id; x.layer = all[0].layer; }
  olds.forEach(fixGroup);
  return all;
}
// 複数選択（Ctrl／Shift＋クリック）。グループ化の対象
function togglePick(id) {
  if (!S.picks.size && S.selected) S.picks.add(S.selected);
  S.picks.has(id) ? S.picks.delete(id) : S.picks.add(id);
  S.selected = null; S.single = false;
  if (S.picks.size === 1) { const only = [...S.picks][0]; S.picks.clear(); S.selected = S.clicked = only; }
  refreshAll();
}
function groupPicks() {
  const list = [...S.picks].map(byId).filter(Boolean);
  if (list.length < 2) return;
  if (list.some(instrUnit)) return status('校正の指示は、ほかの注釈とグループにできません');
  if (new Set(list.flatMap(membersOf).map((x) => x.page)).size > 1) return status('別のページの注釈はグループにできません');
  pushUndo();
  const all = makeGroup(list);
  S.picks.clear(); S.selected = all[0].id; S.single = false;
  refreshAll();
  status(`${all.length}件をグループにしました`);
}
function ungroupSelected() {
  const a = byId(S.selected);
  if (!a?.gid || instrUnit(a)) return;
  pushUndo();
  membersOf(a).forEach((x) => delete x.gid);
  refreshAll();
  status('グループを解除しました');
}

// ---------------------------------------------------------------- 選択・削除
// single：グループの一員だけを選ぶ（一覧から個別に選んだとき）
function select(id, redraw = true, single = false) {
  const prev = id !== S.selected && instrOf(byId(S.selected)); // 指示の中身を選ばないまま離れたら、印も消す
  if (prev && prev.t.pending && !prev.n && instrOf(byId(id))?.t !== prev.t) { pushUndo(); dropInstr(prev); }
  S.selected = id; if (S.clicked !== id) S.clicked = null; S.single = single && canSingle(byId(id)); S.picks.clear();
  if (redraw) { drawAll(); renderProps(); renderList(); renderPanel(); }
}
// 注釈をクリックして選んだとき：左パネルに入力欄を出す（新規作成で選ばれただけでは出さない）
function clickSelect(id, redraw = true, single = false) {
  select(id, false, single);
  S.clicked = id;
  adoptInstr(byId(id));
  if (redraw) { drawAll(); renderPanel(); renderProps(); renderList(); }
}
function deleteSelected() {
  if (S.picks.size) {
    const ids = new Set([...S.picks].flatMap((i) => { const x = byId(i); return x ? membersOf(x).map((m) => m.id) : []; }));
    pushUndo(); S.annots = S.annots.filter((x) => !ids.has(x.id)); S.picks.clear(); S.selected = null; refreshAll();
    return;
  }
  const a = byId(S.selected);
  if (!a) return;
  pushUndo();
  const gone = a.gid && (!S.single || instrUnit(a)) ? new Set(membersOf(a)) : new Set([a]);
  S.annots = S.annots.filter((x) => !gone.has(x));
  fixGroup(a.gid);
  S.selected = null;
  refreshAll();
}

// ---------------------------------------------------------------- パネル
// 左パネルの入力欄で直す注釈：クリックして選んだ、文字を持つもの（新規作成で選ばれただけでは対象にしない）
// 指示箇所をクリックしたときは、結び付いた指示の文字を左パネルの欄に出す
const editTarget = () => { const a = byId(S.selected); return a && S.clicked === a.id ? noteBehind(a) || (canEditText(a) ? a : null) : null; };
// テキスト欄の見出し（どの文字を入れる欄か）
function txLabel(a) {
  if (a.type === 'caret' || insertOf(a)) return '挿入するテキスト';
  if (a.link && byId(a.link)?.type === 'strike') return '指示の文字';
  if (a.type === 'symbol') return '指示';
  return 'テキスト';
}
// 挿入（∧とその文字・縦線）のグループ：個別には消さず、まとめて削除する
const insertGroup = (a) => !!a.gid && byId(a.gid)?.type === 'caret';
// 個別に選べる（動かせる）のは、挿入では引出し線つきのときの∧と文字だけ。標準（横置き）や縦線は、グループ全体を動かす
const canSingle = (a) => !a || !insertGroup(a) || (a.type !== 'line' && membersOf(a).some((x) => x.type === 'callout'));
const insertOf = (a) => (a.link && byId(a.link)?.type === 'caret' ? byId(a.link) : null);
// ---- 指示の文字までの距離（選んだ指示箇所と、直書き・∧の右隣で結び付いた文字の組）
// 距離＝基準（取消線・囲いなどは印の枠の中央、∧は先端）から文字の上端までの下向きの長さ(pt)。自動で置いたときの値も測れる
function distPair(a) {
  if (!a) return null;
  const o = a.link ? byId(a.link) : null;
  const [mark, text] = a.type === 'freetext' ? [o, a] : [a, o];
  if (!mark || !text || text.type !== 'freetext' || mark.type !== 'strike' || mark.vert || mark.down) return null;
  const p = S.pages[mark.page];
  if (!p || p.viewport.rotation % 360) return null; // 回転したページでは測らない
  return { mark, text };
}
const distRef = (m) => { const q = m.quads?.[0] || m.rect; return (q[1] + q[3]) / 2; };
const distGt = (t) => t.rect[3] - padOf({ stroke: false });
const distValue = (pr) => Math.round((distRef(pr.mark) - distGt(pr.text)) * 10) / 10;
function setDistance(pr, d) {
  const dy = distRef(pr.mark) - d - distGt(pr.text);
  if (Math.abs(dy) < 0.01) return;
  pushUndo();
  moveAnnot(pr.text, JSON.parse(JSON.stringify(pr.text)), 0, dy);
  pr.text.modified = Date.now();
  refreshAll();
}
function renderProps() {
  const box = $('#propBody');
  const a = byId(S.selected);
  if (S.picks.size >= 2) {
    box.innerHTML = `<div class="lbl">${S.picks.size}件を選択中</div>
      <p class="hint">Ctrl／Shift＋クリックで追加・解除できます。グループにすると、まとめて移動・削除できます（Acrobatでもグループとして扱われます）。</p>
      <div class="prow"><button id="btnGroup" class="primary">グループ化</button><button id="btnPickClear">選択を解除</button><button id="btnPickDel">削除</button></div>`;
    $('#btnGroup').onclick = groupPicks;
    $('#btnPickClear').onclick = () => select(null);
    $('#btnPickDel').onclick = deleteSelected;
    return;
  }
  if (!a) { box.innerHTML = ''; return; }
  const gn = a.gid ? membersOf(a).length : 0, dp = distPair(a);
  box.innerHTML = `
    ${gn ? (instrUnit(a) ? `<div class="prow"><span class="hint">校正の指示（${gn}件で1組）：移動・削除・レイヤー変更はまとめて</span></div>` : `<div class="prow"><span class="hint">グループ（${gn}件）${S.single ? '：この注釈だけを選択中' : '：まとめて移動・削除'}</span><button id="btnUngroup">グループ解除</button></div>`) : ''}
    ${a.type === 'strike' ? `<div class="lbl">修正位置の示し方</div><div class="seg tools" id="segMark">${[['line', '取消線'], ['diag', '斜線'], ['box', '囲い（四角囲み）']].map(([k, t]) => `<button data-v="${k}" title="${t}" class="${(a.mark || 'line') === k ? 'sel' : ''}"><svg viewBox="0 0 24 24">${PI[k]}</svg></button>`).join('')}</div>` : ''}
    <div class="hint">${SUBJ[a.type]}・p.${a.page + 1}${a.author ? '・' + esc(a.author) : ''}</div>
    <label>レイヤー <select data-k="layer">${S.layers.map((l) => `<option value="${l.id}" ${l.id === a.layer ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
    ${dp ? `<div class="prow" id="rowSelDist" title="印の枠の中央ラインから指示の文字の上端までの距離。自動で置いた値が入っています。数字を変えると、文字が上下に動きます"><span>距離（印の中央から）</span><span><input type="number" id="selDist" min="-10" max="40" step="1" value="${distValue(dp)}"> pt</span></div>` : ''}
    ${INSTR_TYPES.includes(a.type) && a.type !== 'caret' && !a.link ? `<div class="lbl">テキストを追加</div><div class="addNote"><button type="button" data-add="in" title="指示箇所のすぐ下に、指示テキストを直接書く">${ICO_NOTE.in}直書き</button><button type="button" data-add="lead" title="引出し線の先に、指示テキストを書く">${ICO_NOTE.lead}引出し線</button></div>${a.tbd ? '<p class="hint">未確定：ホバーの「テキスト」ボタンからも選べます。未確定のまま書き出すと、テキストなしになります</p>' : ''}` : ''}
    ${insertOf(a) ? `<div class="prow"><span class="hint">挿入指示の文字</span><button id="btnInsConv">${a.type !== 'callout' ? '引出し線にする' : '∧の横に置く'}</button></div>` : ''}
    <div class="row"><button id="btnDel">${gn && (!S.single || instrUnit(a)) ? (instrUnit(a) ? '指示を削除 (Del)' : 'グループごと削除 (Del)') : '削除 (Del)'}</button></div>`;
  if ($('#btnUngroup')) $('#btnUngroup').onclick = ungroupSelected;
  box.querySelectorAll('.addNote [data-add]').forEach((b) => { b.onclick = () => addNoteTo(a.id, b.dataset.add); });
  if ($('#segMark')) $('#segMark').onclick = (e) => {
    const v = e.target.closest('button')?.dataset.v;
    if (!v || (a.mark || 'line') === v) return;
    pushUndo();
    if (v === 'line') delete a.mark; else a.mark = v;
    a.modified = Date.now();
    refreshAll();
  };
  if ($('#btnInsConv')) $('#btnInsConv').onclick = () => convertInsert(a);
  if ($('#selDist')) $('#selDist').onchange = (e) => { if (e.target.value !== '' && isFinite(+e.target.value)) setDistance(dp, Math.max(-10, Math.min(40, +e.target.value))); else renderProps(); };
  box.querySelectorAll('[data-k]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const k = inp.dataset.k;
      const v = inp.type === 'checkbox' ? inp.checked : inp.type === 'number' ? +inp.value : inp.value;
      if (a[k] === v) return;
      if (k === 'layer') return moveToLayer(a.id, v);
      pushUndo();
      a[k] = v; a.modified = Date.now();
      fitText(a);
      refreshAll();
    });
  });
  $('#btnDel').onclick = deleteSelected;
}

// ---- レイヤー名をパネル上で変更
// ほかのレイヤーと重ならない名前（同じ名前は、開き直したときに1つにまとまるため）
function layerName(base, self) {
  let nm = base;
  for (let i = 2; S.layers.some((l) => l !== self && l.name === nm); i++) nm = `${base} (${i})`;
  return nm;
}
function renameLayerInline(ly, span) {
  const inp = document.createElement('input');
  inp.type = 'text'; inp.className = 'rename'; inp.value = ly.name;
  span.replaceWith(inp);
  inp.focus(); inp.select();
  let done = false;
  const finish = (ok) => {
    if (done) return;
    done = true;
    const nm = inp.value.trim();
    if (ok && nm && nm !== ly.name) {
      const uniq = layerName(nm, ly);
      if (uniq !== nm) status(`同じ名前のレイヤーがあるため「${uniq}」にしました`);
      pushUndo(); ly.name = uniq;
    }
    renderList();
  };
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  inp.addEventListener('blur', () => finish(true));
}

// ---- レイヤー色：中の注釈の線・文字の色をそろえる（1回で元に戻せる）
function recolorLayer(ly, color) {
  const n = S.annots.filter((a) => a.layer === ly.id && a.type !== 'highlight').length;
  pushUndo();
  ly.color = color;
  for (const a of S.annots) {
    if (a.layer !== ly.id || a.type === 'highlight') continue; // マーカーは塗りなので個別のまま
    a.color = color; a.modified = Date.now();
  }
  refreshAll();
  if (n) status(`「${ly.name}」の注釈 ${n}件の線・文字の色を変えました（塗り・マーカーはそのまま）`);
}

// ---- 注釈を別のレイヤーへ移す（一覧からドラッグ）
function moveToLayer(id, layerId) {
  const a = byId(id), ly = S.layers.find((l) => l.id === layerId);
  if (!a || !ly || a.layer === layerId) return;
  pushUndo();
  for (const m of membersOf(a)) { m.layer = layerId; m.modified = Date.now(); }
  if (!ly.visible && byId(S.selected)?.layer === layerId) S.selected = null;
  refreshAll();
  status(`「${ly.name}」へ移しました` + (ly.visible ? '' : '（非表示のレイヤーです）'));
}
function acceptAnnotDrop(target, ly) {
  target.addEventListener('dragover', (e) => {
    if (!e.dataTransfer.types.includes('application/x-proof-annot')) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    target.classList.add('dropover');
  });
  target.addEventListener('dragleave', (e) => { if (!target.contains(e.relatedTarget)) target.classList.remove('dropover'); });
  target.addEventListener('drop', (e) => {
    e.preventDefault(); target.classList.remove('dropover');
    const id = e.dataTransfer.getData('application/x-proof-annot');
    if (id) moveToLayer(id, ly.id);
  });
}

// ---- 右パネル：レイヤー＋注釈一覧。
// 行：▾折りたたみ／目（表示）／色／名前（ダブルクリックで変更）／✎（描画先）／件数／×。
// 行のクリックで描画先にする。注釈項目はほかのレイヤーの行へドラッグで移動。
const EYE_ON = '<svg viewBox="0 0 20 14"><path d="M1 7c2.5-4 5.5-6 9-6s6.5 2 9 6c-2.5 4-5.5 6-9 6s-6.5-2-9-6z"/><circle cx="10" cy="7" r="2.6"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 20 14"><path d="M1 7c2.5-4 5.5-6 9-6s6.5 2 9 6c-2.5 4-5.5 6-9 6s-6.5-2-9-6z"/><line x1="3" y1="13" x2="17" y2="1"/></svg>';
function renderList() {
  const box = $('#annotList');
  box.innerHTML = '';
  S.collapsed ||= new Set();
  S.collapsedPages ||= new Set();
  const key = (a) => (a.rect ? a.rect[3] : a.pt ? a.pt[1] : a.anchor ? a.anchor[1] : a.points ? a.points[0][1] : a.strokes[0][0][1]);
  $('#annotCount').textContent = `注釈 ${S.annots.length}`;
  for (const ly of S.layers) {
    const items = S.annots.filter((a) => a.layer === ly.id).sort((x, y) => x.page - y.page || key(y) - key(x));
    const active = ly.id === S.activeLayer;
    const sec = document.createElement('section');
    sec.className = 'lgroup' + (ly.visible ? '' : ' hiddenly') + (S.collapsed.has(ly.id) ? ' closed' : '') + (active ? ' active' : '');
    sec.dataset.layer = ly.id;
    sec.innerHTML = `<h3 title="クリックで描画先にする"><div class="l1"><span class="tw" title="折りたたむ／開く"></span><span class="nm" title="ダブルクリックで名前を変更"></span></div>
      <div class="l2"><button class="eye" title="表示／非表示">${ly.visible ? EYE_ON : EYE_OFF}</button>
      <input type="color" class="lcol" value="${ly.color}" title="レイヤー色：変えると、このレイヤーの注釈の線・文字の色をまとめて変更（塗りはそのまま）">
      <span class="pen" title="描画先">${active ? '✎' : ''}</span><span class="sp"></span>
      <span class="cnt">${items.length}件</span><button class="del" title="レイヤーを削除">×</button></div></h3><ul></ul>`;
    sec.querySelector('.nm').textContent = ly.name;
    const h3 = sec.querySelector('h3');
    h3.onclick = (e) => {
      if (e.target.closest('.tw')) { S.collapsed.has(ly.id) ? S.collapsed.delete(ly.id) : S.collapsed.add(ly.id); return renderList(); }
      if (e.target.closest('button, input')) return;
      // 描き直さずに印だけ付け替える（描き直すと名前のダブルクリックが効かなくなるため）
      S.activeLayer = ly.id;
      box.querySelectorAll('section.lgroup').forEach((g) => {
        const on = g.dataset.layer === ly.id;
        g.classList.toggle('active', on);
        g.querySelector('.pen').textContent = on ? '✎' : '';
      });
    };
    h3.querySelector('.nm').ondblclick = (e) => { e.stopPropagation(); renameLayerInline(ly, e.currentTarget); };
    h3.querySelector('.eye').onclick = () => { pushUndo(); ly.visible = !ly.visible; if (!ly.visible && byId(S.selected)?.layer === ly.id) S.selected = null; refreshAll(); };
    const col = h3.querySelector('.lcol');
    col.onchange = () => recolorLayer(ly, col.value);
    h3.querySelector('.del').onclick = () => {
      const n = items.length;
      if (S.layers.length <= 1) return status('最後のレイヤーは削除できません');
      if (n && !confirm(`レイヤー「${ly.name}」と注釈${n}件を削除しますか？`)) return;
      commitEditor();
      pushUndo();
      S.annots = S.annots.filter((a) => a.layer !== ly.id);
      // 削除した注釈の選択は残さない
      if (!byId(S.selected)) S.selected = null;
      for (const id of [...S.picks]) if (!byId(id)) S.picks.delete(id);
      S.layers = S.layers.filter((l) => l !== ly);
      if (S.activeLayer === ly.id) S.activeLayer = S.layers[0].id;
      refreshAll();
    };
    const ul = sec.querySelector('ul');
    if (!items.length) ul.innerHTML = '<li class="empty">注釈なし（ここへドラッグで移動）</li>';
    // グループは1行にまとめる（▸で開くとメンバーを個別に選べる）
    const rows = [], seenG = new Set();
    for (const a of items) {
      if (!a.gid) { rows.push({ a }); continue; }
      if (seenG.has(a.gid)) continue;
      seenG.add(a.gid);
      const mem = items.filter((x) => x.gid === a.gid);
      rows.push({ a: mem.find((x) => x.id === a.gid) || mem[0], group: mem });
    }
    let lastPage = -1, pageClosed = false;
    for (const { a, group } of rows) {
      if (a.page !== lastPage) { // ページごとの見出し（クリックで折りたたみ）
        lastPage = a.page;
        const pk = `${ly.id}:${a.page}`;
        pageClosed = S.collapsedPages.has(pk);
        const n = rows.filter((r) => r.a.page === a.page).length;
        const ph = document.createElement('li');
        ph.className = 'pghead' + (pageClosed ? ' closed' : '');
        ph.title = 'クリックで折りたたむ／開く';
        ph.innerHTML = `<span class="ptw"></span><span class="pn">p.${a.page + 1}</span><span class="pc">${n}</span>`;
        ph.onclick = () => { S.collapsedPages.has(pk) ? S.collapsedPages.delete(pk) : S.collapsedPages.add(pk); renderList(); };
        ul.append(ph);
      }
      if (pageClosed) continue;
      const li = document.createElement('li');
      const selA = byId(S.selected);
      const isSel = group ? selA?.gid === a.gid && (!S.single || instrUnit(a)) : a.id === S.selected;
      li.className = 'item' + (isSel ? ' sel' : '') + (S.picks.has(a.id) ? ' pick' : '') + (group ? ' grp' : '');
      li.style.borderLeftColor = a.color;
      li.draggable = true;
      const one = (t) => String(t || '').replace(/\s+/g, ' ').trim(); // 1行表示用（改行は空白に）
      const label = (x) => { const t = one(x.text); return t ? `<span class="t">${esc(t)}</span>` : `<span class="t k">${SUBJ[x.type]}</span>`; };
      const tip = (x) => `${SUBJ[x.type]}・p.${x.page + 1}${x.author ? '・' + x.author : ''}${x.text ? '\n' + x.text : ''}`;
      if (group) {
        const txt = group.map((x) => one(x.text)).filter(Boolean).join(' → ');
        const unit = instrUnit(a), open = !unit && S.openGroups.has(a.gid), kind = unit ? '校正の指示' : 'グループ';
        li.innerHTML = `<span class="ic" style="--c:${a.color}">${icon('group')}</span>${txt ? `<span class="t">${esc(txt)}</span>` : `<span class="t k">${kind}（${group.map((x) => SUBJ[x.type]).join('＋')}）</span>`}${unit ? '' : `<span class="gtw" title="メンバーを開く／閉じる">${open ? '▾' : '▸'}</span>`}`;
        li.title = `${kind}（${group.map((x) => SUBJ[x.type]).join('＋')}）・p.${a.page + 1}${a.author ? '・' + a.author : ''}${txt ? '\n' + txt : ''}\n${unit ? 'クリックで指示全体を選択（分けられません）' : 'クリックでグループ全体を選択。▸でメンバーを個別に選択'}。ほかのレイヤーへドラッグで移動`;
      } else {
        li.innerHTML = `<span class="ic" style="--c:${a.color}">${icon(TYPE_ICON[a.type])}</span>${label(a)}`;
        li.title = `${tip(a)}\nクリックで選択、ダブルクリックで編集。ほかのレイヤーへドラッグで移動`;
      }
      li.onclick = (e) => {
        if (!ly.visible) { status('非表示のレイヤーです。表示すると選択できます'); return; }
        if (group && e.target.closest('.gtw')) { S.openGroups.has(a.gid) ? S.openGroups.delete(a.gid) : S.openGroups.add(a.gid); return renderList(); }
        if (e.ctrlKey || e.shiftKey || e.metaKey) return togglePick(a.id);
        { clickSelect(a.id); standby(a); }
        const p = S.pages[a.page];
        const node = p.svg.querySelector(`[data-id="${a.id}"]`);
        (node || p.el).scrollIntoView({ block: 'center', behavior: 'smooth' });
      };
      li.ondblclick = () => { if (ly.visible) openEditor(a, false); };
      li.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('application/x-proof-annot', a.id);
        e.dataTransfer.effectAllowed = 'move';
        li.classList.add('dragging');
        document.body.classList.add('annot-dragging');
      });
      li.addEventListener('dragend', () => { li.classList.remove('dragging'); document.body.classList.remove('annot-dragging'); });
      ul.append(li);
      // 開いているグループのメンバー（個別に選べる）
      if (group && !instrUnit(a) && S.openGroups.has(a.gid)) {
        for (const m of group) {
          const mi = document.createElement('li');
          mi.className = 'item sub' + (m.id === S.selected && S.single ? ' sel' : '');
          mi.style.borderLeftColor = m.color;
          mi.title = `${tip(m)}\nクリックでこの注釈だけを選択、ダブルクリックで編集`;
          mi.innerHTML = `<span class="ic" style="--c:${m.color}">${icon(TYPE_ICON[m.type])}</span>${label(m)}`;
          mi.onclick = () => {
            if (!ly.visible) return;
            { clickSelect(m.id, true, true); standby(m); }
            const node = S.pages[m.page].svg.querySelector(`[data-id="${m.id}"]`);
            (node || S.pages[m.page].el).scrollIntoView({ block: 'center', behavior: 'smooth' });
          };
          mi.ondblclick = () => { if (ly.visible) openEditor(m, false); };
          ul.append(mi);
        }
      }
    }
    acceptAnnotDrop(sec, ly);
    box.append(sec);
  }
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function refreshAll() { drawAll(); renderProps(); renderList(); renderStyleBar(); renderPanel(); }

// ---------------------------------------------------------------- スタイル（線・塗り）
// 選択中の注釈があればその注釈を、なければ現在の描画ツールの既定値を表示・変更する。
// どちらの場合も、その種類の既定値として保存する（次に描く注釈・次回起動時にも使われる）。
// 入力中の欄を、変えたあとのスタイルに合わせ直す
function refitEditor(a) {
  if (a && S.editor?.id === a.id && TEXT_TYPES.includes(a.type)) placeEditor(S.pages[a.page], a, S.editor.ta, S.editor.ta.value);
}
function styleTarget() {
  const a = byId(S.selected);
  if (a && STYLE_DEFAULTS[a.type]) return { a, type: a.type };
  const t = STYLE_DEFAULTS[S.tool] ? S.tool : S.tool === 'proof' ? (isCaretMark() ? 'callout' : 'symbol') : TRACE_TOOLS.includes(S.tool) ? 'callout' : S.lastDrawTool;
  return { a: null, type: t };
}
// パレット：15色＋「＋」（標準の色ダイアログ）、その下に最近使った色
function renderPalette(box, current, onPick, customInput, disabled) {
  const cur = (current || '').toLowerCase();
  const sw = (c, cls = '') => `<button class="sw ${cls}${c === cur ? ' sel' : ''}" data-c="${c}" style="background:${c}" title="${c}"></button>`;
  box.innerHTML = `<div class="prow-pal">${PALETTE.map((c) => sw(c)).join('')}<button class="sw plus${cur && !PALETTE.includes(cur) ? ' sel' : ''}" data-plus="1" title="自由な色を指定"${cur && !PALETTE.includes(cur) ? ` style="background:${cur}"` : ''}>＋</button></div>`
    + (S.recentColors.length ? `<div class="recent"><span>最近使った色</span>${S.recentColors.map((c) => sw(c, 'sm')).join('')}</div>` : '');
  box.classList.toggle('dim', !!disabled);
  box.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b || disabled) return;
    if (b.dataset.plus) { customInput.value = /^#[0-9a-f]{6}$/.test(cur) ? cur : '#e60012'; customInput.click(); return; }
    onPick(b.dataset.c);
  };
}
function renderStyleBar() {
  const { a, type } = styleTarget();
  const st = a
    ? { ...S.styles[type], color: a.color, width: a.width, dash: a.dash || 'solid', fill: fillOf(a), opacity: a.opacity ?? 1, fontSize: a.fontSize, font: a.font || 'gothic', stroke: a.stroke }
    : { ...S.styles[type] };
  // 指示箇所を選んでいるときは、文字の欄は結び付いた指示の文字の値を出す
  const n = noteBehind(a), tt = n ? n.type : type;
  const ts = n ? { ...S.styles[tt], width: n.width, fill: fillOf(n), stroke: n.stroke, fontSize: n.fontSize, font: n.font || 'gothic' } : st;
  const box = CAN.box(tt), mode = box ? boxMode(tt, ts) : 'none', on = mode !== 'none';
  const grp = (id, usable) => $(id).classList.toggle('off', !usable);
  const seg = (id, v) => $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('sel', +b.dataset.v === +v || b.dataset.v === v));
  // 色（常に）
  $('#lblColor').textContent = TEXT_TYPES.includes(type) ? '色（線と文字）' : type === 'highlight' || type === 'note' ? '色' : '線の色';
  renderPalette($('#palColor'), st.color, (c) => onStyleInput('color', c), $('#stColorCustom'));
  $('#stOpacity').value = Math.round((st.opacity ?? 1) * 100);
  // 文字サイズ（大中小）・フォント
  grp('#stgSize', CAN.fontSize(tt)); seg('#stSize', nearest(SIZES, ts.fontSize ?? 10));
  grp('#stgFont', CAN.font(tt)); seg('#stFontFamily', ts.font || 'gothic');
  // 囲み（線・背景）
  grp('#stgBox', box);
  seg('#stBox', mode);
  $('#stBox button[data-v="none"]').disabled = tt === 'callout'; // 引出し指示は引出し線があるので「囲みなし」はない
  // 線幅・線種：囲みの種類は、囲みがオンのときだけ（引出し指示は引出し線があるので常に）
  const lineOk = !!n || type === 'callout' || !box || on;
  grp('#stgWidth', CAN.width(type) && lineOk); seg('#stWidth', nearest(WIDTHS, st.width ?? 1));
  grp('#stgDash', CAN.dash(type) && lineOk); seg('#stDash', st.dash || 'solid');
  $('#propPreview').innerHTML = stylePreview(type, st, !!n || !box || on || type === 'callout');
}
// 見本（54×50 の枠に、その種類の注釈を今の設定で描く）
function stylePreview(type, st, lineOn) {
  const c = esc(st.color || RED), op = st.opacity ?? 1;
  const w = lineOn ? Math.min(4, Math.max(0.6, st.width ?? 1)) : 0;
  const dash = dashArray({ width: w, dash: st.dash });
  const sa = `stroke="${lineOn ? c : 'none'}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash.join(' ')}"` : ''}`;
  const fill = CAN.box(type) && st.fill ? '#ffffff' : 'none'; // 囲みが「線・背景」＝白背景
  const fs = Math.min(18, Math.max(7, (st.fontSize ?? 10) * 1.1));
  const ff = st.font === 'mincho' ? SCREEN_FONTS.mincho : SCREEN_FONT;
  const txt = (x, y, s, size = fs) => `<text x="${x}" y="${y}" font-size="${size}" font-family='${ff}' text-anchor="middle" dominant-baseline="central" fill="${c}">${s}</text>`;
  const ink = '<text x="27" y="25" font-size="11" font-family=\'' + SCREEN_FONT + '\' text-anchor="middle" dominant-baseline="central" fill="#333">文字</text>';
  const body = {
    freetext: `<rect x="5" y="12" width="44" height="26" fill="${fill}" ${sa}/>${txt(27, 25, 'あア')}`,
    callout: `<path d="M3 46L14 34" fill="none" ${sa}/><rect x="14" y="8" width="37" height="26" fill="${fill}" ${sa}/>${txt(32.5, 21, 'あア')}`,
    symbol: `<rect x="7" y="14" width="40" height="22" rx="4" fill="${fill}" ${sa}/>${txt(27, 25, 'トル')}`,
    rect: `<rect x="6" y="10" width="42" height="30" fill="${fill}" ${sa}/>`,
    ellipse: `<ellipse cx="27" cy="25" rx="21" ry="15" fill="${fill}" ${sa}/>`,
    line: `<path d="M6 42L48 8" fill="none" ${sa}/>`,
    arrow: `<path d="M6 44L46 8" fill="none" ${sa}/><path d="M34 9L46 8 45 20" fill="none" stroke="${c}" stroke-width="${w}"/>`,
    ink: `<path d="M5 34c5-14 10-20 13-14s-3 16 3 16 8-20 14-20 3 14 9 12" fill="none" ${sa} stroke-linecap="round" stroke-linejoin="round"/>`,
    highlight: `<rect x="3" y="17" width="48" height="16" fill="${c}"/>`,
    strike: `<line x1="5" y1="25" x2="49" y2="25" stroke="${c}" stroke-width="${w}"/>`,
    underline: `<line x1="5" y1="34" x2="49" y2="34" stroke="${c}" stroke-width="${w}"/>`,
    caret: `<path d="M17 40L27 22 37 40" fill="none" stroke="${c}" stroke-width="${w}"/>`,
    note: `<path d="M12 8h30v24l-10 10H12z" fill="${c}" stroke="#00000055" stroke-width="1"/><path d="M42 32H32v10" fill="none" stroke="#00000055"/>`,
  }[type] || '';
  // マーカー・取消線・下線は下に「文字」を敷く（マーカーは乗算で重ねる）
  const under = MARK_TYPES.includes(type) ? ink : '';
  const hl = type === 'highlight';
  return `<svg viewBox="0 0 54 50">${under}<g opacity="${op}"${hl ? ' style="mix-blend-mode:multiply"' : ''}>${body}</g></svg>`;
}
// 指示箇所を選んでいるときの振り分け：文字サイズ・フォント・囲みは指示の文字へ、色・不透明度は指示全体へ、線幅・線種は選んだ指示箇所へ
const TEXT_KEYS = ['fontSize', 'font', 'box'], SHARED_KEYS = ['color', 'opacity'];
function onStyleInput(key, val) {
  const { a, type } = styleTarget();
  const n = noteBehind(a);
  if (!SHARED_KEYS.includes(key) && !(n && TEXT_KEYS.includes(key)) && !CAN[key](type)) return;
  if (key === 'color' && val) pushRecent(val);
  let targets = [a];
  if (n && TEXT_KEYS.includes(key)) targets = [n];
  else if (n && SHARED_KEYS.includes(key)) {
    const inst = instrOf(a);
    targets = [...new Set([a, inst?.t, inst?.t.type === 'caret' ? insertLineOf(inst.t) : null, n].filter(Boolean))];
  }
  let pushed = false;
  for (const x of targets) {
    const t = x ? x.type : type;
    const cur = x ? { ...S.styles[t], width: x.width, fill: fillOf(x), stroke: x.stroke } : S.styles[t];
    // 囲み（val = none／line／bg）：line＝線＋背景なし、bg＝線＋白背景、none＝線も背景もなし（引出し指示は背景だけ）
    const patch = key === 'box'
      ? (t === 'callout' ? { fill: val === 'bg' ? '#ffffff' : null }
        : val === 'none' ? { stroke: false, fill: null } : { stroke: true, width: cur.width > 0 ? cur.width : 1, fill: val === 'bg' ? '#ffffff' : null })
      : { [key]: key === 'opacity' ? Math.min(100, Math.max(10, +val || 100)) / 100 : val };
    // 一緒に色を変える相手（挿入の縦線など）の既定値は、その道具の既定値を変えないように保存しない
    if (!x || x === a || x === n) S.styles[t] = { ...S.styles[t], ...patch };
    if (x && Object.keys(patch).some((k) => x[k] !== patch[k])) {
      if (!pushed) { pushUndo(); pushed = true; }
      Object.assign(x, patch); x.modified = Date.now();
      fitText(x);
    }
  }
  saveStyles();
  if (pushed) { drawAll(); renderList(); }
  if (S.editor) refitEditor(byId(S.editor.id));
  renderStyleBar();
}

// ---------------------------------------------------------------- 書き出し
async function doExport() {
  commitEditor();
  if (!S.baseBytes) return;
  status('書き出し中…', 60000);
  try {
    const ocg = $('#ocgExport').checked;
    const { bytes, count, skipped } = await exportPdf(S.baseBytes, S.annots, S.layers, { ocg, fields: S.fields });
    const note = skipped ? `（非表示レイヤーの${skipped}件は含めていません）` : '';
    const name = `${S.fileName}_校正.pdf`;
    if (window.showSaveFilePicker) {
      try {
        const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }] });
        const w = await h.createWritable(); await w.write(bytes); await w.close();
        S.saved = snapshot(); status(`保存しました：${h.name}・注釈${count}件${note}`, 5000); return;
      } catch (err) { if (err.name === 'AbortError') { status('キャンセルしました'); return; } }
    }
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    S.saved = snapshot(); status(`書き出しました：${name}・注釈${count}件${note}`, 5000);
  } catch (err) {
    console.error(err); status('書き出しに失敗しました: ' + err.message, 6000);
  }
}

// ---------------------------------------------------------------- ページサムネイル（右パネルのタブ）
// PDF本体だけを小さく描く（注釈は描かない）。見える範囲のものだけを1枚ずつ描く。描いたものは上限（THUMB_KEEP枚）まで保持する
const THUMB_BW = 176; // サムネイルを収める枠（幅×高さ）。縦長・横長・見開きとも、この枠の中に縦横比を保って収める
const THUMB_BH = 130; // 高さ130pxだと、通常の画面で縦に約5枚見える
const THUMB_KEEP = 200; // 描き終えたサムネイルを保持する最大枚数（超えたら、最後に見た時刻が古いものから捨てる）
const TH = { cells: [], q: [], busy: false, gen: 0, io: null, task: null, cur: -1, tick: 0 };
// 保持枚数が上限を超えたら、見えていないもののうち最後に見たのが最も古いものから画像を捨てる
function evictThumbs() {
  const done = TH.cells.filter((c) => c.done);
  let over = done.length - THUMB_KEEP;
  if (over <= 0) return;
  done.filter((c) => !c.vis).sort((a, b) => a.t - b.t).slice(0, over).forEach((c) => { c.im.textContent = ''; c.done = false; });
}
function cancelThumbs() {
  TH.gen++; TH.q = []; TH.busy = false; TH.io?.disconnect(); TH.io = null;
  try { TH.task?.cancel(); } catch { /* 既に終わっている */ }
  TH.task = null; TH.cells = []; TH.cur = -1;
  $('#thumbs').innerHTML = '';
}
function buildThumbs() {
  cancelThumbs();
  const box = $('#thumbs');
  TH.io = new IntersectionObserver((ents) => {
    for (const e of ents) {
      const c = TH.cells[+e.target.dataset.i];
      if (!c) continue;
      c.vis = e.isIntersecting;
      if (c.vis) { c.t = ++TH.tick; if (!c.done && !c.queued) { c.queued = true; TH.q.push(c); } } // 描いた画像は残す（捨てるのは上限超過時のみ）
    }
    runThumbs();
  }, { root: $('#thumbs').parentElement, rootMargin: '400px 0px' });
  const c_w = [];
  S.pages.forEach((p, i) => {
    const vp = p.page.getViewport({ scale: 1 });
    const b = document.createElement('button');
    b.className = 'th'; b.dataset.i = i; b.title = `${i + 1} ページへ移動`;
    b.innerHTML = '<span class="im"></span><span class="no"></span>';
    b.lastChild.textContent = i + 1;
    const im = b.firstChild;
    const sc = Math.min(THUMB_BW / vp.width, THUMB_BH / vp.height), w = Math.round(vp.width * sc);
    im.style.width = w + 'px'; im.style.height = Math.round(vp.height * sc) + 'px';
    c_w[i] = w;
    b.onclick = () => { setCurPage(i); p.el.scrollIntoView({ block: 'start' }); };
    TH.cells.push({ i, b, im, vp, w: c_w[i], done: false, queued: false, vis: false, t: 0 });
    box.append(b);
    TH.io.observe(b);
  });
  updateCurPage();
}
async function runThumbs() {
  if (TH.busy) return;
  TH.busy = true;
  const gen = TH.gen;
  while (TH.q.length && gen === TH.gen) {
    const c = TH.q.shift();
    c.queued = false;
    const p = S.pages[c.i];
    if (!p || c.done) continue;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const vp = p.page.getViewport({ scale: c.w * dpr / c.vp.width });
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
    try {
      TH.task = p.page.render({ canvasContext: cv.getContext('2d'), viewport: vp, annotationMode: pdfjsLib.AnnotationMode.DISABLE });
      await TH.task.promise;
    } catch { continue; } // 中断・取り込み直し
    if (gen !== TH.gen) return;
    c.im.textContent = ''; c.im.append(cv); c.done = true; c.t = ++TH.tick;
    evictThumbs();
    await new Promise((r) => setTimeout(r, 0)); // 本体の表示を妨げない
  }
  if (gen === TH.gen) TH.busy = false;
}
// 表示中のページ（画面の上から3割の位置にかかっているページ）
function setCurPage(i) {
  if (TH.cur === i) return;
  TH.cur = i;
  TH.cells.forEach((c) => c.b.classList.toggle('cur', c.i === i));
  const c = TH.cells[i];
  if (c && (S.rightTab === 'pages' || $('#thumbs').offsetParent && !$('#rtabPages').contains($('#thumbs'))) && c.b.offsetParent) c.b.scrollIntoView({ block: 'nearest' });
}
function updateCurPage() {
  const v = $('#viewer'), y = v.scrollTop + v.clientHeight * 0.3;
  let cur = 0;
  for (let i = 0; i < S.pages.length; i++) { const el = S.pages[i].el; if (el.offsetTop + el.offsetHeight > y) { cur = i; break; } cur = i; }
  if (S.pages.length) setCurPage(cur);
}
function applyRightTab() {
  $('#rtabLayer').hidden = S.rightTab !== 'layer';
  $('#rtabPages').hidden = S.rightTab !== 'pages';
  $('#rtabs').querySelectorAll('button').forEach((b) => { const on = b.dataset.t === S.rightTab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  if (S.rightTab === 'pages') TH.cells[TH.cur]?.b.scrollIntoView({ block: 'nearest' });
}
function initThumbs() {
  $('#rtabs').querySelectorAll('button').forEach((b) => { b.onclick = () => { S.rightTab = b.dataset.t; saveUi(); applyRightTab(); }; });
  let raf = 0;
  $('#viewer').addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; updateCurPage(); }); }, { passive: true });
  applyRightTab();
}

// ---------------------------------------------------------------- 初期化
function setTool(t) {
  if (t === 'text') t = S.textForm;
  else if (t === 'proof' || t === 'insert' || t === 'symbol') { syncProof(); t = proofTool(); }
  commitEditor();
  // 文字を選択した状態でマーカー・赤字を選んだら、その文字にすぐ付ける
  const sel = S.textSel;
  if (sel && MARK_TYPES.includes(t)) {
    S.textSel = null;
    S.tool = t;
    markSelection(markType(t), S.pages[sel.page], sel, null);
  }
  S.tool = t;
  if (ANNO_OF[t] && t !== 'caret') {
    S.annoKind = ANNO_OF[t];
    if (t === 'freetext' || t === 'callout') S.textForm = t;
    else if (S.annoKind === 'shape') S.shapeKind = t;
    else if (S.annoKind === 'line') S.lineKind = t; // 線引きの中で 下線／取消線 を切り替える
  }
  saveUi();
  if (STYLE_DEFAULTS[t]) S.lastDrawTool = t;
  $('#viewer').classList.toggle('pan', t === 'pan' || S.space);
  if (!isSelTool(t) && !sel && S.selected) select(null, false);
  renderToolbar();
  refreshAll();
}

// ---------------------------------------------------------------- 縦型ツールバー
// 選択系のツール（選択・部分選択）
const isSelTool = (t) => t === 'select' || t === 'direct';
function orderedGroups() {
  const pos = (g) => { const i = S.toolOrder.indexOf(g.id); return i < 0 ? 1000 + GROUPS.indexOf(g) : i; };
  return [...GROUPS].filter((g) => platform.showGroup(g)).sort((x, y) => pos(x) - pos(y));
}
function renderToolbar() {
  const box = $('#toolGroups');
  box.innerHTML = '';
  const curG = GROUP_OF[S.tool];
  for (const g of orderedGroups()) {
    const b = document.createElement('button');
    b.className = 'tb' + (g.id === curG ? ' on' : '');
    b.dataset.g = g.id;
    b.innerHTML = icon(g.icon) + `<span class="tl">${g.short}</span>`;
    b.title = `${g.name}　ドラッグで並べ替え`;
    b.setAttribute('aria-label', g.name);
    // クリック：ツールを選ぶ。上下にドラッグ：並べ替え
    b.onpointerdown = (e) => {
      if (e.button !== 0) return;
      const y0 = e.clientY;
      let dragging = false;
      const mv = (ev) => {
        if (!dragging) {
          if (!platform.reorder || Math.abs(ev.clientY - y0) < 6) return;
          dragging = true;
          b.classList.add('dragging');
        }
        // 指している位置のボタンの前後へ、その場で移動して見せる
        const others = [...box.children].filter((x) => x !== b);
        const next = others.find((x) => { const r = x.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
        if (next) { if (b.nextSibling !== next) box.insertBefore(b, next); } else if (box.lastChild !== b) box.append(b);
      };
      const up = () => {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        if (dragging) {
          b.classList.remove('dragging');
          S.toolOrder = [...box.children].map((x) => x.dataset.g);
          saveUi();
          return;
        }
        if (platform.toolTap?.(g, curG, api)) return;
        if (g.id !== curG) setTool(g.tool());
      };
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
    };
    box.append(b);
  }
}

// ---------------------------------------------------------------- 左パネル（ツールに応じて切り替え）
// 校正パネルのボタンの絵（24×24。.r は赤、.rt は赤い文字）。位置の絵は項目によらず共通（赤い「あ」＝指示テキスト）。文言は載せない（説明は title）
const PI = {
  posStd: '<text x="12" y="11" text-anchor="middle" font-size="10">文字</text><text x="12" y="22" text-anchor="middle" font-size="9" class="rt">あ</text>',
  under: '<text x="12" y="16" text-anchor="middle" font-size="10">文字</text><line x1="3" y1="20" x2="21" y2="20" class="r"/>',
  hl: '<g transform="scale(1.2)"><path d="M12.5 3.5l4 4-6.5 6.5H6v-4z"/><path d="M3 17h14" stroke-width="2.6" class="r"/></g>',
  posNone: '<text x="12" y="18" text-anchor="middle" font-size="15" class="rt">あ</text><path d="M4.5 21L19.5 4" stroke="#8a929c" stroke-width="2"/>',
  posLeader: '<text x="8" y="22" text-anchor="middle" font-size="9">文字</text><circle cx="8" cy="14.5" r="1.3" class="r"/><path d="M9.2 13.5 L15 7 H16.5" class="r"/><text x="20" y="9.5" text-anchor="middle" font-size="8" class="rt">あ</text>',
  del: '<text x="12" y="16" text-anchor="middle" font-size="11">文字</text><path d="M2 12h20" class="r"/>',
  sym: '<text x="12" y="16" text-anchor="middle" font-size="11">文字</text><rect x="1.5" y="4.5" width="21" height="14" class="r"/>',
  edit: '<text x="12" y="12.5" text-anchor="middle" font-size="10">文字</text><path d="M2 8.5h20" class="r"/><text x="12" y="21.5" text-anchor="middle" font-size="8.5" class="rt">あ</text>',
  ins: '<text x="12" y="11" text-anchor="middle" font-size="10">文字</text><path d="M9.5 21.5 L12 16.5 L14.5 21.5" class="r"/><text x="19.5" y="21" text-anchor="middle" font-size="8" class="rt">あ</text>',
  line: '<text x="12" y="18" text-anchor="middle" font-size="13">字</text><line x1="3" y1="13" x2="21" y2="13" class="r"/>',
  diag: '<text x="12" y="16" text-anchor="middle" font-size="10">文字</text><line x1="4" y1="21" x2="20" y2="5" class="r"/>',
  box: '<text x="12" y="16" text-anchor="middle" font-size="10">文字</text><rect x="1.5" y="6" width="21" height="13" class="r"/>',
};
// 挿入の示し方：位置（標準／引出し線）に合わせて絵を変える。指示の文字の位置は描かず、記号の形だけで示す
function insMarkIcons() {
  const lead = S.pPlace === 'leader', up = S.insUp;
  const chars = (y) => `<text x="5.5" y="${y}" text-anchor="middle" font-size="9">文</text><text x="18.5" y="${y}" text-anchor="middle" font-size="9">字</text>`;
  if (up) { // 上付き：∨が文字の上
    const base = chars(20) + '<path d="M9.5 2.5 L12 7 L14.5 2.5" class="r"/>';
    return [
      ['none', '記号のみ（∨だけ）', base + (lead ? '<path d="M12 7 L14 20.5 H21.5" class="r"/>' : '')],
      ['vline', '縦線あり（∨の先端から縦線）', base + (lead ? '<path d="M12 7 V14.5 L14.5 20.5 H21.5" class="r"/>' : '<path d="M12 7 V21" class="r"/>')],
    ];
  }
  const base = chars(14) + '<path d="M9.5 21.5 L12 17 L14.5 21.5" class="r"/>';
  return [
    ['none', '記号のみ（∧だけ）', base + (lead ? '<path d="M12 17 L14 3.5 H21.5" class="r"/>' : '')],
    ['vline', '縦線あり（∧の先端から縦線）', base + (lead ? '<path d="M12 17 V9.5 L14.5 3.5 H21.5" class="r"/>' : '<path d="M12 17 V3" class="r"/>')],
  ];
}
const pBtns = (lv, cur, list, off = false) => list.map(([v, title, svg]) => `<button data-lv="${lv}" data-v="${v}" class="${cur === v ? 'sel' : ''}" title="${title}" aria-label="${title}"${off ? ' disabled' : ''}><svg viewBox="0 0 24 24">${svg}</svg></button>`).join('');
// 位置・項目は、アイコンに文言をそえたボタン
let pOpen = null; // 開いている選択肢（'mark'｜'place'｜'opt'）
const pTextBtns = (lv, cur, list, off = false) => list.map(([v, title, label, svg, dis]) => `<button data-lv="${lv}" data-v="${v}" class="${cur === v ? 'sel' : ''}" title="${title}"${off || dis ? ' disabled' : ''}><svg viewBox="0 0 24 24">${svg}</svg><span>${label}</span></button>`).join('');
function renderPanel() {
  const t = S.tool, g = GROUP_OF[t];
  const a = byId(S.selected);
  const title = g === 'proof' ? '校正' : g === 'anno' ? '注記' : TOOL_NAME[t] || '';
  $('#panelTitle').textContent = S.editor && !S.editor.standby && a && !(S.editor.isNew && ((g === 'proof' && symInput()) || !TEXT_TYPES.includes(a.type))) ? `入力中：${SUBJ[a.type]}` : isSelTool(t) && a ? `選択中：${SUBJ[a.type]}` : title;
  const show = (id, on) => { $(id).hidden = !on; };
  show('#secPan', t === 'pan');
  show('#secAlt', isSelTool(t) && !a && !S.picks.size);
  show('#secAnno', g === 'anno');
  // 選択ツール：クリックして選んだ指示があるときは、校正の選び方を出す（切り替えるとその指示が変わる）
  const proofOn = g === 'proof' || (isSelTool(t) && !!a && S.clicked === a.id && !!instrOf(a));
  show('#secProof', proofOn);
  // ---- 注記：種類（テキスト・図形・マーカー・線引き・付箋）と、その中の切り替え
  if (g === 'anno') {
    const seg = (id, v) => $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.v === v));
    seg('#segAnno', S.annoKind);
    show('#rowTextForm', S.annoKind === 'text'); seg('#segTextForm', S.textForm);
    show('#rowShape', S.annoKind === 'shape'); seg('#segShape', S.shapeKind);
    show('#rowLineKind', S.annoKind === 'line'); seg('#segLineKind', S.lineKind);
  }
  // ---- 校正：階層ごとに、前の階層を選ぶまで無効（グレー）で表示
  if (proofOn) {
    const ins = isCaretMark();
    const onMark = !!S.pPlace, onLast = onMark && !!S.pMark;
    const dim = (id, on) => $(id).classList.toggle('off', !on);
    $('#segPPlace').innerHTML = pTextBtns('place', S.pPlace, [['std', '標準：指示箇所のすぐ下に、指示テキストを直接書く', '標準', PI.posStd, plainMark()], ['leader', '引出し線：引出し線の先（余白）に、指示テキストを書く', '引出し線', PI.posLeader, plainMark()], ['none', 'なし：印だけを置き、指示テキストは入れない', 'なし', PI.posNone, ins]]);
    // 縦線の長さ：文字が読めるページでは自動（入力・↺は無効）、読めないページ（スキャンなど）だけ手動
    const recog = !!S.pages[Math.max(TH.cur, 0)]?.chars?.length;
    $('#insLineH').disabled = recog; $('#rowInsLineH .rst').disabled = recog || S.insLineH == null;
    $('#fixSymH').disabled = false;
    $('#insLineH').value = recog ? '' : S.insLineH ?? ''; $('#fixSymH').value = S.fixC ?? '';
    dim('#pLvMark', onMark);
    const [[, noneTip, noneSvg], [, vTip, vSvg]] = insMarkIcons();
    $('#segPMark').innerHTML = pTextBtns('mark', S.pMark, [['line', '取り消し（横線）', '横線', PI.line], ['diag', '取り消し（斜線）', '斜線', PI.diag], ['box', '囲い（四角囲み）', '囲い', PI.box], ['none', `挿入記号：${noneTip}`, '挿入', noneSvg, noText()], ['vline', `挿入記号：${vTip}`, '縦線', vSvg, noText()], ['under', '下線を引く（指示の文字なし）', '下線', PI.under], ['hl', 'マーカーで塗る（指示の文字なし）', 'マーカー', PI.hl]], !onMark);
    // 縦線の長さと、指示の文字までの距離（空欄＝自動）
    show('#rowInsLineH', S.pMark === 'vline');
    show('#rowFixSymH', !!S.pMark && !ins && S.pPlace === 'std');
    dim('#pLvLast', onLast && !noText());
    // 3つのボタン：表示・テキスト・オプション（開いていれば下に選択肢。選ぶと閉じ、ボタンに選んだ内容が出る）
    const hasFix = !!S.pMark && !ins && S.pPlace === 'std', hasVl = S.pMark === 'vline';
    if (pOpen === 'opt' && !hasFix && !hasVl) pOpen = null;
    const cur = (lv, v) => ($(`#segP${lv} button[data-v="${v}"]`) || null);
    const face = (cap, b) => `<span class="cap">${cap}</span>` + (b ? b.querySelector('svg').outerHTML + `<span class="nm">${b.querySelector('span').textContent}</span>` : '<span class="nm">未選択</span>');
    $('#pbMark').innerHTML = face('表示', cur('Mark', S.pMark));
    $('#pbPlace').innerHTML = face('テキスト', cur('Place', S.pPlace));
    const optTxt = hasVl ? '縦線 ' + (recog || S.insLineH == null ? '自動' : S.insLineH + 'pt') : hasFix ? '距離 ' + (S.fixC == null ? '自動' : S.fixC + 'pt') : 'なし';
    $('#pbOpt').innerHTML = `<span class="cap">オプション</span><svg viewBox="0 0 24 24"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.4"/><circle cx="15" cy="17" r="2.4"/></svg><span class="nm">${optTxt}</span>`;
    $('#pbOpt').disabled = !hasFix && !hasVl;
    for (const [id, k] of [['#pbMark', 'mark'], ['#pbPlace', 'place'], ['#pbOpt', 'opt']]) $(id).classList.toggle('open', pOpen === k);
    $('#pBand').hidden = !pOpen; $('#pBtns').classList.toggle('opened', !!pOpen);
    show('#pLvMark', pOpen === 'mark'); show('#pLvPlace', pOpen === 'place'); show('#pLvOpt', pOpen === 'opt');
  }
  // 文字の入力欄：注釈をクリックしたときはその文字、ほかは「次に置く文字」。校正の挿入・修正では最下段、それ以外は独立した欄
  const et = editTarget(), nk = nextKey();
  const inProof = g === 'proof' && !et; // 校正：内容の入力欄は、一覧の上に常に出す（定型を選ぶとその文字が入る。打ち直すと文字入力になる）
  show('#secNext', !inProof && !!(nk || et));
  const nb = $('#nextBox');
  const host = inProof ? $('#proofText') : $('#secNext');
  if (nb.parentElement !== host) host.append(nb);
  nb.hidden = !(inProof || nk || et);
  $('#nextLabel').textContent = et ? txLabel(et) : inProof ? (S.pItem !== 'text' ? '指示のテキスト' : isCaretMark() ? '挿入するテキスト' : S.pMark === 'box' ? '指示のテキスト' : '修正後のテキスト') : '次に置く文字';
  $('#proofText').hidden = !inProof;
  // 作図ツールでも、注釈をクリックしたら選択中のパネルを出す
  show('#propPanel', S.picks.size >= 2 || (!!a && (isSelTool(t) || S.clicked === a.id))); // 何も選んでいなければ出さない
  const styled = isSelTool(t) ? !!(a && STYLE_DEFAULTS[a.type]) : t === 'proof' || !!(STYLE_DEFAULTS[t] || TRACE_TOOLS.includes(t));
  show('#secStyle', styled);
  const nt = $('#nextText'), id = et?.id || '';
  // 打っている最中の欄は書き換えない（対象が変わったとき・確定や取消のあとは入れ直す）
  const mode = et ? 'e' : inProof ? (nk ? 't' : 's:' + (S.pSym || '')) : 'n'; // 入力欄の中身の出どころ（定型を選び直したときは、入力中でも入れ直す）
  if (nt.dataset.id !== id || nt.dataset.mode !== mode || nt !== document.activeElement || (et && !S.editor)) {
    nt.dataset.id = id;
    nt.dataset.mode = mode;
    nt.value = et ? (S.editor?.id === id ? S.editor.ta.value : et.text || '') : nk ? S.nextText[nk] : inProof ? S.pSym || '' : '';
  }
  nt.rows = inProof ? 1 : 2;
  nt.placeholder = et ? '' : inProof ? '空なら置いてからPDF上で入力' : 'テキストを入れて、PDFをクリック';
  $('#nextCount').textContent = nt.value ? nt.value.length + '文字' : '';
  $('#nextChips').innerHTML = et || !nk ? '' : S.recentTexts.map((x) => `<button data-t="${esc(x)}" title="この文字を入れる">${esc(x)}</button>`).join('');
  setTxState(!!et && S.editor?.id === et.id && !S.editor.standby);
  renderSymbols();
  syncMode();
}

// ---------------------------------------------------------------- 指示（校正記号）パレット・マイ記号
// 校正指示のヒント文（示し方・入れ方に合わせる）
function symHint() {
  const how = S.symLeader ? '引出し線付き' : '真下に直書き';
  const mark = { line: '取消線', diag: '斜線', box: '四角囲み' }[S.symMark];
  return !mark ? (S.symLeader ? 'Alt＋クリックした位置を指す引出し線付きで置く' : 'Alt＋クリックした位置の真下に直書き（ドラッグで引出し線付き）')
    : `Alt＋文字をなぞる → ${mark}＋指示（${how}）。クリックは挿入記号`;
}
const symLabel = (x) => (x === SYM_INPUT ? '修正' : x);
// 定型の指示を選び、中身を入れる（登録・自由入力からも使う）
function armSymbol(txt) {
  S.pItem = DEL_ITEMS.includes(txt) ? 'del' : 'sym';
  S.pSym = txt;
  applyProof();
  if (proofReady()) status(`指示「${txt}」：${isCaretMark() ? 'Alt＋クリックで挿入記号と指示を置く' : symHint()}`);
  else status('校正：左パネルで、指示箇所の表示を選んでください');
}
// 内容のグループ。左に縦タブ、右にそのグループの定型の一覧（削除は体裁に含める）。入力欄は一覧の上に常にある
const PROOF_TABS = () => [['体裁', '体裁', [...DEL_ITEMS, ...SYMBOL_GROUPS[0][1]]], ...SYMBOL_GROUPS.slice(1).map(([g, l]) => [g, g, l]), ['my', '登録', S.mySymbols]];
// グループを選ぶ：一覧を切り替えるだけ（選んでいる内容は変えない）
function pickTab(k) {
  S.symTab = k;
  renderSymbols();
}
function renderSymbols() {
  const cats = PROOF_TABS();
  if (!cats.some(([k]) => k === S.symTab)) S.symTab = '体裁';
  const [k, , list] = cats.find(([c]) => c === S.symTab);
  $('#symCats').innerHTML = cats.map(([c, label]) => `<button data-k="${esc(c)}" class="${c === S.symTab ? 'sel' : ''}">${esc(label)}</button>`).join('');
  for (const b of $('#symCats').querySelectorAll('button')) b.onclick = () => pickTab(b.dataset.k);
  const grid = $('#symGrid');
  const row = (x, i) => `<div class="symrow${S.pSym === x && S.pItem !== 'text' ? ' active' : ''}"><button class="sym" data-sym="${encodeURIComponent(x)}"></button>${k === 'my' ? `<button class="del" data-i="${i}" title="削除">×</button>` : ''}</div>`;
  grid.innerHTML = `<div class="symlist">${list.map(row).join('')}${k === 'my' ? '<button id="btnAddMySym" class="symadd" title="入力欄の文字（なければ入力して）を登録に追加">＋ 項目追加</button>' : ''}</div>`;
  for (const b of grid.querySelectorAll('button[data-sym]')) {
    b.textContent = decodeURIComponent(b.dataset.sym);
    b.onclick = () => armSymbol(decodeURIComponent(b.dataset.sym));
  }
  for (const b of grid.querySelectorAll('button.del')) {
    b.onclick = () => { S.mySymbols.splice(+b.dataset.i, 1); saveMySymbols(); renderSymbols(); };
  }
  if ($('#btnAddMySym')) $('#btnAddMySym').onclick = addMySymbol;
}
// 登録に追加：入力欄の文字（なければ入力ダイアログ）
function addMySymbol() {
  const cur = ($('#nextText').dataset.id ? '' : $('#nextText').value).trim();
  const txt = cur || (prompt('登録に追加する文字（定型文も可）', '') || '').trim();
  if (!txt) return;
  if (!S.mySymbols.includes(txt)) { S.mySymbols.push(txt); saveMySymbols(); }
  S.symTab = 'my';
  renderSymbols();
}

function init() {
  for (const [id, k] of [['#btnOpen', 'open'], ['#btnExport', 'export'], ['#btnUndo', 'undo'], ['#btnRedo', 'redo']]) $(id).innerHTML = icon(k) + `<span class="tl">${TB_LABEL[id]}</span>`;
  // 左パネルの切り替えボタン
  $('#segAnno').onclick = (e) => {
    const v = e.target.closest('button')?.dataset.v;
    if (!v) return;
    S.annoKind = v;
    setTool(annoTool());
  };
  for (const id of ['#segTextForm', '#segShape', '#segLineKind']) $(id).onclick = (e) => { const v = e.target.closest('button')?.dataset.v; if (v) setTool(v); };
  $('#secProof').onclick = (e) => {
    const op = e.target.closest('button[data-open]');
    if (op) { pOpen = pOpen === op.dataset.open ? null : op.dataset.open; renderPanel(); return; }
    const rs = e.target.closest('button.rst');
    if (rs) { if (rs.closest('#rowInsLineH')) S.insLineH = null; else S.fixC = null; saveUi(); renderPanel(); return; }
    const b = e.target.closest('button[data-lv]');
    if (!b) return;
    pOpen = null; // 選んだら閉じる
    if (b.dataset.lv === 'mark' && plainMark(b.dataset.v)) S.pPlace = 'none'; // 下線・マーカーはテキストなし
    const v = b.dataset.v;
    switch (b.dataset.lv) {
      case 'place': S.pPlace = v; break;
      case 'mark': S.pMark = v; break;
    }
    applyProof();
  };
  // ボタンを押しても入力中の欄からフォーカスを外さない（外れると未入力の指示が取り消される）
  $('#secProof').onmousedown = (e) => { if (e.target.closest('button')) e.preventDefault(); };
  $('#insLineH').onchange = (e) => { const n = Math.round(+e.target.value); S.insLineH = e.target.value === '' ? null : n >= 2 && n <= 80 ? n : S.insLineH; saveUi(); renderPanel(); };
  // 入力欄：注釈をクリックしているときは打つたびにPDF上へ反映（確定は Ctrl+Enter／ボタン／欄の外をクリック、取消は Esc）
  const typed = () => {
    const nt = $('#nextText'), a = byId(nt.dataset.id), k = nextKey();
    if (a) panelToSession(a, nt);
    else if (GROUP_OF[S.tool] === 'proof') { // 校正：打った文字が内容になる（定型を選んでいても、打ち直したら文字入力へ）
      S.nextText.replace = S.nextText.insert = nt.value;
      if (S.pItem !== 'text') { S.pItem = 'text'; S.pSym = null; applyProof(); }
    } else if (k) S.nextText[k] = nt.value;
    $('#nextCount').textContent = nt.value ? nt.value.length + '文字' : '';
  };
  $('#nextText').oninput = (e) => { if (!e.isComposing || !e.target.dataset.id) typed(); };
  $('#nextText').addEventListener('compositionend', typed);
  $('#nextText').onkeydown = (e) => {
    e.stopPropagation();
    if (zoomKey(e)) return;
    if (!e.target.dataset.id) return;
    if (textSpaceKey(e)) return;
    if (e.key === 'Escape') { e.preventDefault(); cancelEditor(); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); commitEditor(); }
  };
  $('#nextText').onblur = (e) => {
    const id = e.target.dataset.id;
    if (id) setTimeout(() => {
      const act = document.activeElement;
      if (S.editor?.id === id && act !== S.editor.ta && act !== $('#nextText') && act?.id !== 'zoomSelect' && !act?.closest?.('#txBtns')) commitEditor();
    }, 0);
  };
  for (const b of document.querySelectorAll('#txBtns button')) b.onmousedown = (e) => e.preventDefault(); // 押してもフォーカスを外さない
  $('#btnTxOk').onclick = () => commitEditor();
  $('#btnTxCancel').onclick = () => cancelEditor();
  $('#nextChips').onclick = (e) => {
    const b = e.target.closest('button');
    const k = nextKey();
    if (b && k) { S.nextText[k] = b.dataset.t; if (GROUP_OF[S.tool] === 'proof') S.nextText.replace = S.nextText.insert = b.dataset.t; $('#nextText').value = b.dataset.t; $('#nextCount').textContent = b.dataset.t.length + '文字'; }
  };
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#exportPop, #btnExport')) $('#exportPop').hidden = true;
  });
  $('#fixSymH').onchange = (e) => { const n = Math.round(+e.target.value); S.fixC = e.target.value === '' ? null : n >= 0 && n <= 40 ? n : S.fixC; saveUi(); renderPanel(); };
  setTool('select');

  // 校正者名（左パネル最上部）
  const authors = document.querySelectorAll('.authorInput');
  authors.forEach((inp) => {
    inp.value = author();
    inp.onchange = () => { localStorage.setItem('proof.author', inp.value.trim()); authors.forEach((x) => { x.value = inp.value.trim(); }); };
  });

  $('#btnOpen').onclick = $('#dropZone').onclick = () => $('#fileInput').click();
  $('#fileInput').onchange = async (e) => {
    const f = e.target.files[0];
    if (f) await openBytes(new Uint8Array(await f.arrayBuffer()), f.name);
    e.target.value = '';
  };
  $('#btnExport').onclick = () => { const pop = $('#exportPop'); pop.hidden = !pop.hidden; };
  $('#btnExportCancel').onclick = () => { $('#exportPop').hidden = true; };
  $('#btnDoExport').onclick = () => { $('#exportPop').hidden = true; doExport(); };
  // スタイル（線・塗り）
  const pick = (id, key, num) => { $(id).onclick = (e) => { const v = e.target.closest('button')?.dataset.v; if (v) onStyleInput(key, num ? +v : v); }; };
  pick('#stSize', 'fontSize', true); pick('#stFontFamily', 'font'); pick('#stWidth', 'width', true);
  $('#stBox').onclick = (e) => { const v = e.target.closest('button')?.dataset.v; if (v) onStyleInput('box', v); }; // 囲み：なし／線／線＋背景
  $('#stOpacity').addEventListener('change', () => onStyleInput('opacity', $('#stOpacity').value));
  $('#stColorCustom').addEventListener('change', (e) => onStyleInput('color', e.target.value));
  $('#stDash').onclick = (e) => { const v = e.target.closest('button')?.dataset.v; if (v) onStyleInput('dash', v); };
  // ボタンを押しても入力中の欄からフォーカスを外さない
  $('#secStyle').addEventListener('mousedown', (e) => { if (e.target.closest('button') && e.target.closest('button').id !== 'stReset') e.preventDefault(); });
  $('#stReset').onclick = () => {
    const { a, type } = styleTarget();
    if (!confirm(`${SUBJ[type]}の既定スタイルを初期値に戻しますか？`)) return;
    S.styles[type] = { ...STYLE_DEFAULTS[type] };
    saveStyles();
    if (a) { pushUndo(); Object.assign(a, { width: 1, dash: 'solid', fill: null, stroke: true, font: 'gothic' }, STYLE_DEFAULTS[type]); fitText(a); }
    refreshAll();
  };
  $('#ocgExport').checked = localStorage.getItem('proof.ocg') === '1';
  $('#ocgExport').onchange = () => localStorage.setItem('proof.ocg', $('#ocgExport').checked ? '1' : '0');
  $('#btnUndo').onclick = () => restore(S.undo, S.redo);
  $('#btnRedo').onclick = () => restore(S.redo, S.undo);
  // レイヤー名のダブルクリックで、その場で名前を変更（クリックで一覧が描き直されても効くよう一覧側で受ける）
  initThumbs();
  $('#btnAddLayer').onclick = () => {
    pushUndo();
    const nm = layerName(`レイヤー${S.layers.length + 1}`);
    const id = 'L' + Date.now().toString(36);
    const palette = ['#e60012', '#0068b7', '#009944', '#e85298', '#f39800', '#601986'];
    S.layers.push({ id, name: nm, color: palette[S.layers.length % palette.length], visible: true });
    S.activeLayer = id;
    S.collapsed?.delete(id);
    refreshAll();
    // 追加した行の名前をすぐ変更できるようにする
    const span = $(`#annotList section[data-layer="${id}"] .nm`);
    if (span) { span.scrollIntoView({ block: 'nearest' }); renameLayerInline(S.layers.at(-1), span); }
  };
  $('#zoomSelect').onchange = () => { setZoom(+$('#zoomSelect').value); S.editor?.ta.focus({ preventScroll: true }); };
  for (const id of ['#btnZoomOut', '#btnZoomIn', '#btnZoom100', '#btnFit']) $(id).onmousedown = (e) => e.preventDefault(); // 押しても入力欄のフォーカスを外さない
  $('#btnZoomOut').onclick = () => setZoom(S.zoom / 1.2);
  $('#btnZoomIn').onclick = () => setZoom(S.zoom * 1.2);
  $('#btnZoom100').onclick = () => setZoom(1);
  $('#btnFit').onclick = fitPage;

  // Ctrl+ホイール（ピンチ含む）はどこでもPDFだけを拡大縮小し、ブラウザ全体の拡大は止める。
  // Shift+ホイールはPDF表示部分の上でのみ拡大縮小。
  window.addEventListener('wheel', (e) => {
    const inViewer = e.target.closest?.('#viewer');
    if (!(e.ctrlKey || e.metaKey) && !(e.shiftKey && inViewer)) return;
    e.preventDefault();
    const dy = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX; // Shift+ホイールは deltaX になる環境がある
    const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
    const f = Math.min(1.5, Math.max(1 / 1.5, Math.exp(-dy * unit * 0.0015)));
    setZoom(S.zoom * f, inViewer ? e : null);
  }, { passive: false });

  window.addEventListener('pointermove', (e) => { document.body.classList.toggle('ctrl', e.ctrlKey || e.metaKey); if (S.altDown !== e.altKey) setAltDown(e.altKey); onMove(e); });
  // 「Alt固定」ボタン（タッチ・ペン・連続作業用）。フォーカスを受けず、編集中の文字も確定しない
  const btnAlt = $('#btnAlt');
  btnAlt.addEventListener('pointerdown', (e) => e.preventDefault());
  btnAlt.addEventListener('click', () => {
    platform.beforeAltToggle?.(api);
    setAltLatch(!S.altLatch);
  });
  window.addEventListener('pointerup', onUp);

  const viewer = $('#viewer');
  viewer.addEventListener('pointerdown', (e) => {
    const pan = S.tool === 'pan' || S.space || e.button === 1;
    if (!pan || (e.button !== 0 && e.button !== 1)) return;
    e.preventDefault(); e.stopPropagation(); // 注釈の作成・選択や入力欄のフォーカスを止める
    if (S.spacePend) { S.spacePend.panned = true; undoImeSpace(S.spacePend); } // 入力中の Space ＋ドラッグ：入力は確定せず、空白も入れない
    else if (!S.space) commitEditor();
    const sx = viewer.scrollLeft, sy = viewer.scrollTop, x0 = e.clientX, y0 = e.clientY;
    viewer.classList.add('panning');
    try { viewer.setPointerCapture(e.pointerId); } catch { /* 取得できなくてもドラッグは続行 */ }
    const mv = (ev) => { viewer.scrollLeft = sx - (ev.clientX - x0); viewer.scrollTop = sy - (ev.clientY - y0); };
    const up = () => {
      viewer.classList.remove('panning');
      viewer.removeEventListener('pointermove', mv);
      viewer.removeEventListener('pointerup', up);
      viewer.removeEventListener('pointercancel', up);
    };
    viewer.addEventListener('pointermove', mv);
    viewer.addEventListener('pointerup', up);
    viewer.addEventListener('pointercancel', up);
  }, true);
  viewer.addEventListener('mousedown', (e) => { if (e.button === 1 || (S.spacePend && e.button === 0)) e.preventDefault(); }); // 中ボタンの自動スクロールと、入力中の Space＋ドラッグでの入力欄のフォーカス外れを止める
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') spaceUp();
    if (e.code === 'Space' && S.space) { S.space = false; viewer.classList.toggle('pan', S.tool === 'pan'); }
  });
  window.addEventListener('blur', () => { S.spacePend = null; S.space = false; viewer.classList.toggle('pan', S.tool === 'pan'); });
  viewer.addEventListener('dragover', (e) => { e.preventDefault(); viewer.classList.add('dragover'); });
  viewer.addEventListener('dragleave', () => viewer.classList.remove('dragover'));
  viewer.addEventListener('drop', async (e) => {
    e.preventDefault(); viewer.classList.remove('dragover');
    const f = [...e.dataTransfer.files].find((x) => /pdf$/i.test(x.type) || /\.pdf$/i.test(x.name));
    if (f) await openBytes(new Uint8Array(await f.arrayBuffer()), f.name);
  });

  const setCtrl = (e) => document.body.classList.toggle('ctrl', e.ctrlKey || e.metaKey);
  // Alt：選んだツールで描く（Edge のメニューバーへの移動も止める。Shift・Ctrl との同時押しは OS に任せる）。
  // 入力欄はキー操作をほかへ伝えないので、入力中にも効くよう先に受ける（キャプチャ）
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Alt') return;
    if (!e.shiftKey && !e.ctrlKey) e.preventDefault();
    setAltDown(true);
  }, true);
  window.addEventListener('keyup', (e) => { setCtrl(e); if (e.key === 'Alt') setAltDown(false); });
  window.addEventListener('blur', () => { document.body.classList.remove('ctrl'); setAltDown(false); });
  document.addEventListener('keydown', (e) => {
    setCtrl(e);
    if (zoomKey(e)) return;
    if (e.target.matches?.('input, textarea, select')) {
      // 入力欄で Esc：フォーカスを外して、Delete などのキーがPDF画面に効くようにする（文字の編集・名前の変更中は各欄の Esc が先に処理する）
      if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); e.target.blur(); }
      return;
    }
    if (e.code === 'Space') { // Space を押している間は手のひら
      e.preventDefault();
      if (!S.space) { S.space = true; $('#viewer').classList.add('pan'); }
      return;
    }
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (k === 'z') { e.preventDefault(); restore(e.shiftKey ? S.redo : S.undo, e.shiftKey ? S.undo : S.redo); }
      else if (k === 'y') { e.preventDefault(); restore(S.redo, S.undo); }
      else if (k === 's') { e.preventDefault(); doExport(); }
      else if (k === 'o') { e.preventDefault(); $('#fileInput').click(); }
      else if (k === 'c' && S.textSel) { e.preventDefault(); copySelection(); }
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelected(); return; }
    if (e.key === 'Escape') {
      $('#exportPop').hidden = true;
      if (S.textSel) { S.textSel = null; drawAll(); renderProps(); return; }
      if (S.selected || S.picks.size) { select(null); return; } // まず選択を解除し、もう一度で選択ツールへ
      setTool('select'); return;
    }
    if (e.key === 'Enter' && S.selected) { e.preventDefault(); openEditor(noteBehind(byId(S.selected)) || byId(S.selected), false); return; }
  });
  window.addEventListener('beforeunload', (e) => { if (hasUnsaved()) { e.preventDefault(); e.returnValue = ''; } });

  // ?src=xxx.pdf で直接開く（同一フォルダのPDFなど）
  const src = new URLSearchParams(location.search).get('src');
  if (src) fetch(src).then((r) => r.arrayBuffer()).then((b) => openBytes(new Uint8Array(b), src.split('/').pop()));

  platform.init?.(api);
  window.__proof = { S, exportPdf, importPdf, openBytes, setTool, hasUnsaved };
}

// 端末別のフックに渡す、共通コアの部品
const api = {
  S, $, TOOL_NAME, localPt, onDown, onUp, hitAnnot, clickSelect, setZoom, restore, drawAll, renderProps, setTool, setAltLatch, syncMode,
  proofTool, isSelTool, markSelection, markType, altDelete, copySelection, setHitTol: (n) => { HIT_TOL = n; },
};
// 起動する。platform：端末別の処理（setup・showGroup・reorder・toolTap・syncMode・beforeAltToggle・onOpened・init）
export function startApp(p = {}) {
  platform = { ...platform, ...p };
  platform.setup?.(api); // 端末別の処理が共通コアの部品を受け取る（init より前に、syncMode などから呼ばれることがあるため）
  init();
}
