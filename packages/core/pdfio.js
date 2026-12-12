// PDF の読み込み（既存注釈の取り込み）と書き出し（標準PDF注釈＋レイヤー(OCG)）
// pdf-lib（グローバル PDFLib）を使用。元ページの内容には一切手を加えない。

const { PDFDocument, PDFName, PDFString, PDFHexString, PDFArray, PDFDict, PDFRef } = PDFLib;
const N = (s) => PDFName.of(s);

// ---------------------------------------------------------------- 共通レイアウト
// ---------------------------------------------------------------- 注釈の種類の定義（種類ごとの性質は、ここ1か所）
// label：名称／icon：一覧のアイコン／text：文字を持つ（枠・文字サイズ・書体）／mark：マーカー類（文字にそろえる）／instr：校正の指示の部品
// dash：線種を選べる／width:false：線幅なし／style：線・塗りの既定値（変更は localStorage に保存）。キーは種類名＝ツール名
const RED = '#e60012';
const BOX = { color: RED, width: 1, dash: 'solid', fill: '#ffffff', opacity: 1, font: 'gothic' };
const LN = { color: RED, width: 1, dash: 'solid', opacity: 1 };
export const TYPE_INFO = {
  callout: { label: '引出し指示', icon: 'symbol', text: true, dash: true, style: { ...BOX, fontSize: 10 } },
  freetext: { label: 'テキスト指示', icon: 'text', text: true, dash: true, style: { ...BOX, fontSize: 10 } },
  symbol: { label: '校正記号', icon: 'symbol', text: true, dash: true, style: { ...BOX, fontSize: 7 } },
  note: { label: '付箋', icon: 'note', width: false, style: { color: '#f6c600', opacity: 1 } },
  caret: { label: '挿入', icon: 'insert', instr: true, style: { color: RED, width: 1, opacity: 1 } },
  strike: { label: '取消線', icon: 'fix', mark: true, instr: true, style: { color: RED, width: 1, opacity: 1 } },
  underline: { label: '下線', icon: 'underline', mark: true, instr: true, style: { color: RED, width: 1, opacity: 1 } },
  highlight: { label: 'ハイライト', icon: 'highlight', mark: true, instr: true, width: false, style: { color: '#ffe600', width: 0, opacity: 1 } },
  rect: { label: '矩形', icon: 'rect', dash: true, style: { ...LN, fill: null } },
  ellipse: { label: '楕円', icon: 'ellipse', dash: true, style: { ...LN, fill: null } },
  arrow: { label: '矢印', icon: 'arrow', dash: true, style: LN },
  line: { label: '線', icon: 'line', dash: true, style: LN },
  ink: { label: '手書き', icon: 'ink', dash: true, style: LN },
};
const typesWith = (k) => Object.keys(TYPE_INFO).filter((t) => TYPE_INFO[t][k]);
export const TEXT_TYPES = typesWith('text');
export const MARK_TYPES = typesWith('mark');
export const INSTR_TYPES = typesWith('instr');
export const SUBJ = Object.fromEntries(Object.entries(TYPE_INFO).map(([t, i]) => [t, i.label]));
// レイヤー情報のない注釈（Acrobat で付けた普通のコメントなど）と新規PDFの既定レイヤー
export const DEFAULT_LAYER = '校正';
export const DEFAULT_COLOR = '#e60012';
export const FONT_NAME = 'KozGoPr6N-Medium'; // Acrobat 標準の日本語フォント（非埋め込み）
// 選べるフォント（どちらも Acrobat / Reader の標準フォントなので、受け取った側でも同じ表示になる）
export const FONTS = {
  gothic: { pdf: 'KozGoPr6N-Medium', label: '小塚ゴシック', key: 'KozGo', serif: false },
  mincho: { pdf: 'KozMinPr6N-Regular', label: '小塚明朝', key: 'KozMin', serif: true },
};
export const fontOf = (a) => FONTS[a.font] || FONTS.gothic;
export const LINE_H = 1.25;
// 枠線の実際の太さ（線なし＝ stroke:false、または太さ0）
export const strokeW = (a) => (a.stroke === false ? 0 : (a.width ?? 1));
export const padOf = (a) => 2 + strokeW(a);
// 塗り：色 か null（旧データの true は白）
export const fillOf = (a) => (a.fill === true ? '#ffffff' : a.fill || null);
// 線種 → 破線パターン（pt）
export function dashArray(a) {
  const w = Math.max(a.width ?? 1, 0.5);
  if (a.dash === 'dashed') return [Math.max(3, w * 4), Math.max(2, w * 2.5)];
  if (a.dash === 'dotted') return [Math.max(0.8, w), Math.max(1.5, w * 2)];
  return null;
}

// 半角は 0.5em、それ以外は 1em として幅を数える（書き出すフォントの /W と一致させる）
const charW = (ch) => {
  const c = ch.codePointAt(0);
  return c < 0x7f || (c >= 0xff61 && c <= 0xff9f) ? 0.5 : 1;
};
export const textWidth = (s, fs) => [...s].reduce((w, ch) => w + charW(ch) * fs, 0);

export function wrapText(text, maxW, fs) {
  const lines = [];
  for (const para of (text || '').split('\n')) {
    let line = '', w = 0;
    for (const ch of para) {
      const cw = charW(ch) * fs;
      if (w + cw > maxW && line) { lines.push(line); line = ''; w = 0; }
      line += ch; w += cw;
    }
    lines.push(line);
  }
  return lines;
}

// ---- 回転ページ対応：PDF上の矩形と「画面で見たときの向き」の対応
// 画面で見た 左上・右上・左下・右下 に当たるPDF座標（rot はページの /Rotate）
export function corners(rect, rot = 0) {
  const [x1, y1, x2, y2] = rect;
  switch (((rot % 360) + 360) % 360) {
    case 90: return { tl: [x1, y1], tr: [x1, y2], bl: [x2, y1], br: [x2, y2] };
    case 180: return { tl: [x2, y1], tr: [x1, y1], bl: [x2, y2], br: [x1, y2] };
    case 270: return { tl: [x2, y2], tr: [x2, y1], bl: [x1, y2], br: [x1, y1] };
    default: return { tl: [x1, y2], tr: [x2, y2], bl: [x1, y1], br: [x2, y1] };
  }
}
const sideways = (rot) => (((rot % 360) + 360) % 360) % 180 !== 0;
// 画面向きの幅・高さ
export const boxDims = (a) => {
  const w = a.rect[2] - a.rect[0], h = a.rect[3] - a.rect[1];
  return sideways(a.rot || 0) ? { W: h, H: w } : { W: w, H: h };
};
// 画面向きの左上を固定して幅・高さを設定
function setBoxDims(a, W, H) {
  const [x1, y1, x2, y2] = a.rect;
  switch (((a.rot || 0) % 360 + 360) % 360) {
    case 90: a.rect = [x1, y1, x1 + H, y1 + W]; break;
    case 180: a.rect = [x2 - W, y1, x2, y1 + H]; break;
    case 270: a.rect = [x2 - H, y2 - W, x2, y2]; break;
    default: a.rect = [x1, y2 - H, x1 + W, y2];
  }
}
// ローカル座標（画面向き・左下原点・pt単位）→ PDF座標 の変換行列
export function localMatrix(a) {
  const c = corners(a.rect, a.rot || 0);
  const { W, H } = boxDims(a);
  return [(c.br[0] - c.bl[0]) / W, (c.br[1] - c.bl[1]) / W, (c.tl[0] - c.bl[0]) / H, (c.tl[1] - c.bl[1]) / H, c.bl[0], c.bl[1]];
}

// テキスト枠内の各行の位置（ローカル座標：枠の左上から x 右向き / yTop 下向き のベースライン位置）
export function layoutText(a) {
  const { W } = boxDims(a);
  const fs = a.fontSize, pad = padOf(a);
  const lines = wrapText(a.text, Math.max(fs, W - 2 * pad), fs);
  return lines.map((s, i) => {
    const w = textWidth(s, fs);
    const x = a.align === 1 ? (W - w) / 2 : pad;
    return { s, x, yTop: pad + fs * 0.88 + i * fs * LINE_H };
  });
}

// 文章量に合わせて枠の高さ（記号は幅も）を調整。画面で見た上辺は固定
export function fitText(a) {
  if (!TEXT_TYPES.includes(a.type)) return;
  const fs = a.fontSize, pad = padOf(a);
  let { W } = boxDims(a);
  let shift = 0;
  if (a.type === 'symbol' || a.autoW) { // 記号は文字幅に合わせる
    const w = Math.max(...(a.text || ' ').split('\n').map((l) => textWidth(l, fs)), fs);
    const nw = w + 2 * pad + 4;
    shift = a.anchorL ? 0 : a.anchorR ? W - nw : (W - nw) / 2; W = nw; // 中央を保つ（anchorL／anchorR：左端／右端を保つ。挿入記号の脇の文字）
  }
  const n = wrapText(a.text, Math.max(fs, W - 2 * pad), fs).length;
  const ux = corners(a.rect, a.rot || 0);
  const len = Math.hypot(ux.tr[0] - ux.tl[0], ux.tr[1] - ux.tl[1]) || 1;
  const dir = [(ux.tr[0] - ux.tl[0]) / len, (ux.tr[1] - ux.tl[1]) / len];
  setBoxDims(a, W, 2 * pad + fs * (LINE_H * n - 0.1));
  if (shift) a.rect = [a.rect[0] + dir[0] * shift, a.rect[1] + dir[1] * shift, a.rect[2] + dir[0] * shift, a.rect[3] + dir[1] * shift];
}

// 取消線・下線の線分（画面で見て水平になるように）
// vert：縦書き。取消線は列の中心を通る縦線、下線は列の右脇の縦線
export function strikeLine(a, rot = a.rot || 0) {
  const c = corners(a.rect, rot);
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  if (a.vert) {
    if (a.type === 'strike') return [mid(c.tl, c.tr), mid(c.bl, c.br)];
    const { W } = boxDims({ ...a, rot });
    const t = Math.min(0.5, (a.width ?? 1) / 2 / (W || 1));
    const lerp = (p, q) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    return [lerp(c.tr, c.tl), lerp(c.br, c.bl)];
  }
  if (a.type === 'strike') return [mid(c.tl, c.bl), mid(c.tr, c.br)];
  const { H } = boxDims({ ...a, rot });
  const t = Math.min(0.5, (a.width ?? 1) / 2 / (H || 1));
  const lerp = (p, q) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  return [lerp(c.bl, c.tl), lerp(c.br, c.tr)];
}

// 赤字の印の形（画面で見た向きで）：横線（取消線）・斜線（左下→右上）・四角囲み。折れ線のリストで返す
export const FIX_MARKS = { line: '横線', diag: '斜線', box: '四角囲み' };
export function markShapes(a, rot = a.rot || 0) {
  const c = corners(a.rect, rot);
  if (a.mark === 'diag') return [[c.bl, c.tr]];
  if (a.mark === 'box') return [[c.tl, c.tr, c.br, c.bl, c.tl]];
  return [strikeLine(a, rot)];
}

// 挿入記号の形（折れ線の3点：脚・先端・脚）。先端 a.pt が行（列）の境目に触れる。
// 横書き：下付き＝∧（行の下）、down＝上付き＝∨（行の上）。縦書き（vert）：下付き＝列の左に ＞、down＝列の右に ＜
export function caretPoints(a) {
  const [x, y] = a.pt, s = 5, k = a.down ? -1 : 1;
  return a.vert
    ? [[x - k * s * 1.4, y + s], [x, y], [x - k * s * 1.4, y - s]]
    : [[x - s, y - k * s * 1.4], [x, y], [x + s, y - k * s * 1.4]];
}

// 引出し線の接続点（枠の、アンカーに面した辺の中点）
export function calloutJoint(rect, anchor) {
  const [x1, y1, x2, y2] = rect;
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
  const dx = anchor[0] - cx, dy = anchor[1] - cy;
  if (Math.abs(dx) / (x2 - x1) >= Math.abs(dy) / (y2 - y1)) return [dx < 0 ? x1 : x2, cy];
  return [cx, dy < 0 ? y1 : y2];
}

// 矢印の頭（先端 tip、向きは from→tip）
export function arrowHead(from, tip, w) {
  const L = Math.max(7, w * 4.5);
  const dx = tip[0] - from[0], dy = tip[1] - from[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const bx = tip[0] - ux * L, by = tip[1] - uy * L;
  return [[bx - uy * L * 0.45, by + ux * L * 0.45], tip, [bx + uy * L * 0.45, by - ux * L * 0.45]];
}

// 引出し線の先端の丸（塗り）の半径。矢印だと校正記号の「→」と紛れるため丸にしている
export const calloutDotR = (w) => Math.max(2, w * 1.8);

export const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const rgbToHex = (a) =>
  '#' + a.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');


// PDF日付 "D:YYYYMMDDHHmmSS+09'00'" → ミリ秒
function pdfDate(s) {
  const m = /D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?(\d\d)?([Z+-])?(\d\d)?'?(\d\d)?/.exec(s || '');
  if (!m) return Date.now();
  const [, y, mo = '01', d = '01', h = '00', mi = '00', se = '00', z, oh = '00', om = '00'] = m;
  const tz = !z || z === 'Z' ? 'Z' : `${z}${oh}:${om}`;
  const t = Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${se}${tz}`);
  return Number.isNaN(t) ? Date.now() : t;
}

// ---------------------------------------------------------------- 読み込み
// 対応形式の注釈をモデルに取り込み、元PDFからは取り除く（書き出し時に作り直すため）。
// 返信付きの注釈や未対応の注釈はそのまま元PDFに残す。
// opts.readText(pageIndexes) : 指定ページの「入力と署名」の文字を返す関数（app.js が pdf.js で実装）
export async function importPdf(bytes, opts = {}) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const ctx = doc.context;
  const L = (o) => (o instanceof PDFRef ? ctx.lookup(o) : o);
  const nums = (o) => { o = L(o); return o instanceof PDFArray ? o.asArray().map((x) => L(x).asNumber()) : null; };
  const name = (d, k) => { const v = d.lookup(N(k)); return v instanceof PDFName ? v.decodeText() : null; };
  const text = (d, k) => { const v = d.lookup(N(k)); return v && v.decodeText ? v.decodeText() : ''; };

  const annots = [], layers = [], layerByName = new Map(), removedOcgs = new Set();
  const getLayer = (lname, color, visible = true) => {
    if (!layerByName.has(lname)) {
      const ly = { id: 'L' + (layers.length + 1), name: lname, color, visible };
      layers.push(ly); layerByName.set(lname, ly);
    }
    return layerByName.get(lname);
  };
  let changed = false;

  // 既定で非表示のレイヤー
  const offOcgs = new Set();
  const ocp0 = doc.catalog.lookup(N('OCProperties'));
  const D0 = ocp0 instanceof PDFDict && ocp0.lookup(N('D'));
  const off0 = D0 instanceof PDFDict && D0.lookup(N('OFF'));
  if (off0 instanceof PDFArray) off0.asArray().forEach((r) => offOcgs.add(String(r)));

  // このツールが保存したレイヤーの一覧：順番・名前・色・表示状態（注釈のない空のレイヤーも）を復元する
  const saved = doc.catalog.lookup(N('ProofLayers'));
  if (saved instanceof PDFArray) {
    for (const item of saved.asArray()) {
      const d = L(item);
      if (!(d instanceof PDFDict)) continue;
      const lname = text(d, 'Name');
      if (lname) getLayer(lname, text(d, 'Color') || DEFAULT_COLOR, text(d, 'Visible') !== 'off');
    }
  }

  // 返信 (IRT) 関係にある注釈は対象外
  const irtTargets = new Set();
  for (const page of doc.getPages()) {
    const arr = page.node.lookup(N('Annots'));
    if (!(arr instanceof PDFArray)) continue;
    // 返信(Reply)だけを対象外にする。グループ(RT=Group)のメンバーと親は取り込む
    for (const o of arr.asArray()) { const d = L(o); const irt = d instanceof PDFDict && d.get(N('IRT')); if (irt && name(d, 'RT') !== 'Group') irtTargets.add(String(irt)); }
  }

  doc.getPages().forEach((page, pi) => {
    const arr = page.node.lookup(N('Annots'));
    if (!(arr instanceof PDFArray)) return;
    const keep = [], removed = new Set();
    const items = arr.asArray().map((o) => ({ o, d: L(o) }));
    const refToId = new Map(), pendG = [];
    for (const { o, d } of items) {
      if (!(d instanceof PDFDict)) { keep.push(o); continue; }
      const st = name(d, 'Subtype');
      if ((d.get(N('IRT')) && name(d, 'RT') !== 'Group') || (o instanceof PDFRef && irtTargets.has(String(o)))) { keep.push(o); continue; }
      const a = toModel(d, st, pi);
      if (!a) { keep.push(o); continue; }
      a.rot = ((page.getRotation().angle % 360) + 360) % 360;
      // 斜線・四角囲み（/ProofMark 付きの Square／Line／Ink）は、赤字の印（strike）に戻す
      const pm = text(d, 'ProofMark'), pv = text(d, 'ProofVert') === '1';
      if (pm === 'box' || pm === 'diag' || (pv && (pm === 'line' || pm === 'under'))) {
        const ty = pm === 'under' ? 'underline' : 'strike';
        if (pm === 'box' || pm === 'diag') a.mark = pm;
        if (pv) a.vert = true;
        const qn = nums(d.get(N('ProofQuads'))), quads = [];
        for (let k = 0; qn && k + 4 <= qn.length; k += 4) quads.push(qn.slice(k, k + 4));
        const fromQuads = () => {
          Object.assign(a, { type: ty, rect: [Math.min(...quads.map((x) => x[0])), Math.min(...quads.map((x) => x[1])), Math.max(...quads.map((x) => x[2])), Math.max(...quads.map((x) => x[3]))], ...(quads.length > 1 ? { quads } : {}) });
          delete a.strokes; delete a.points;
        };
        if (a.type === 'rect') { a.type = ty; delete a.fill; }
        else if ((a.type === 'line' || a.type === 'ink') && quads.length) fromQuads();
        else if (a.type === 'line' && a.points) {
          const xs = a.points.map((q) => q[0]), ys = a.points.map((q) => q[1]);
          Object.assign(a, { type: ty, rect: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }); delete a.points;
        } else { delete a.mark; delete a.vert; }
      }
      // レイヤー
      // /OC は OCG そのもの、または OCMD（複数の OCG をまとめたもの。先頭の OCG を使う）
      let ocRef = d.get(N('OC'));
      let oc = L(ocRef);
      if (oc instanceof PDFDict && name(oc, 'Type') === 'OCMD') {
        const g = oc.get(N('OCGs')); ocRef = g instanceof PDFArray ? g.get(0) : g; oc = L(ocRef);
      }
      // レイヤー名：PDFレイヤー(OCG) → このツールの独自キー /ProofLayer → どちらもなければ既定の1レイヤー
      let lname = text(d, 'ProofLayer'), visible = true;
      if (oc instanceof PDFDict) {
        lname = text(oc, 'Name') || lname;
        if (ocRef instanceof PDFRef) { removedOcgs.add(String(ocRef)); visible = !offOcgs.has(String(ocRef)); }
      }
      const layer = getLayer(lname || DEFAULT_LAYER, lname ? a.color : DEFAULT_COLOR, visible);
      if (oc instanceof PDFDict && ocRef instanceof PDFRef) layer.visible = visible; // PDFレイヤーの表示状態を優先する
      a.layer = layer.id;
      // グループ：このツールの /ProofGroup、なければ標準の /IRT（RT=Group）の親
      const pg = text(d, 'ProofGroup');
      if (o instanceof PDFRef) refToId.set(String(o), a.id);
      if (pg) a.gid = pg;
      else if (d.get(N('IRT'))) pendG.push([a, String(d.get(N('IRT')))]);
      annots.push(a);
      removed.add(o instanceof PDFRef ? String(o) : o);
    }
    for (const [a, ref] of pendG) { const id = refToId.get(ref); if (id) a.gid = id; }
    // 取り除いた注釈のポップアップも削除
    const finalKeep = keep.filter((o) => {
      const d = L(o);
      if (d instanceof PDFDict && name(d, 'Subtype') === 'Popup') {
        const p = d.get(N('Parent'));
        return !(p && removed.has(p instanceof PDFRef ? String(p) : p));
      }
      return true;
    });
    if (removed.size) { page.node.set(N('Annots'), ctx.obj(finalKeep)); changed = true; }
  });

  // 取り込んだ注釈が使っていた OCG を OCProperties から除去
  if (removedOcgs.size) {
    const ocp = doc.catalog.lookup(N('OCProperties'));
    if (ocp instanceof PDFDict) {
      const strip = (arr) => {
        if (!(arr instanceof PDFArray)) return;
        for (let i = arr.size() - 1; i >= 0; i--) {
          const v = arr.get(i);
          if (v instanceof PDFRef && removedOcgs.has(String(v))) arr.remove(i);
          else if (L(v) instanceof PDFArray) strip(L(v));
        }
      };
      strip(ocp.lookup(N('OCGs')));
      const D = ocp.lookup(N('D'));
      if (D instanceof PDFDict) ['Order', 'ON', 'OFF', 'RBGroups', 'Locked'].forEach((k) => strip(D.lookup(N(k))));
      const ocgs = ocp.lookup(N('OCGs'));
      if (!(ocgs instanceof PDFArray) || ocgs.size() === 0) doc.catalog.delete(N('OCProperties'));
    }
  }

  // Acrobat「入力と署名」の文字（ページ内容に焼き込まれている）を取り出し、ページからは消す
  const fillSign = await extractFillSign(doc, opts.readText);
  if (fillSign.boxes.length) changed = true;
  if (fillSign.boxes.length) {
    const ly = getLayer(DEFAULT_LAYER, DEFAULT_COLOR); // 入力と署名の文字も、ほかの注釈と同じ既定のレイヤーへ
    for (const b of fillSign.boxes) {
      const a = {
        id: 'proof-fs-' + Math.random().toString(36).slice(2, 10), type: 'freetext', page: b.page, layer: ly.id,
        color: b.color, width: 0, opacity: 1, author: '', text: b.text, fontSize: b.fontSize, align: 0, fill: null, dash: 'solid',
        rot: b.rot, created: Date.now(), modified: Date.now(),
      };
      // 元の文字と同じ位置に来るよう、左端は余白(2pt)分だけ左へ。幅は文字が折り返さない大きさに
      const w = Math.max(...b.text.split('\n').map((l) => textWidth(l, b.fontSize))) + 2 * padOf(a) + 1;
      a.rect = [b.bbox[0] - padOf(a), b.bbox[1], Math.max(b.bbox[2], b.bbox[0] - padOf(a) + w), b.bbox[3]];
      fitText(a);
      annots.push(a);
    }
  }

  // グループを整える：1件だけのものは解除、親（gid と同じ id）がなければ先頭を親にする
  const gm = new Map();
  for (const a of annots) if (a.gid) (gm.get(a.gid) || gm.set(a.gid, []).get(a.gid)).push(a);
  for (const [gid, m] of gm) {
    if (m.length < 2) delete m[0].gid;
    else {
      if (!m.some((x) => x.id === gid)) m.forEach((x) => { x.gid = m[0].id; });
      m.forEach((x) => { x.layer = m[0].layer; });
    }
  }

  const baseBytes = changed ? await doc.save({ updateFieldAppearances: false }) : bytes;
  return { baseBytes, annots, layers, fillSign };

  function toModel(d, st, page) {
    const rect = nums(d.get(N('Rect')));
    if (!rect) return null;
    const r = [Math.min(rect[0], rect[2]), Math.min(rect[1], rect[3]), Math.max(rect[0], rect[2]), Math.max(rect[1], rect[3])];
    const c = nums(d.get(N('C')));
    const bs = d.lookup(N('BS'));
    let width = bs instanceof PDFDict && bs.lookup(N('W')) ? bs.lookup(N('W')).asNumber() : 1;
    const border = nums(d.get(N('Border')));
    if (!(bs instanceof PDFDict) && border && border.length >= 3) width = border[2];
    const ca = d.lookup(N('CA'));
    const nm = text(d, 'NM');
    // 線種：/BS /S /D（破線）。点と線の比で点線/破線を見分ける
    let dash = 'solid';
    if (bs instanceof PDFDict && bs.lookup(N('S'))?.decodeText?.() === 'D') {
      const dd = nums(bs.get(N('D'))) || [3];
      dash = dd[0] <= Math.max(width, 0.8) * 1.2 ? 'dotted' : 'dashed';
    }
    const ic = nums(d.get(N('IC')));
    const a = {
      id: nm || 'imp-' + Math.random().toString(36).slice(2, 10),
      page, color: c && c.length === 3 ? rgbToHex(c) : '#e60012', width,
      opacity: ca ? ca.asNumber() : 1, author: text(d, 'T'), text: text(d, 'Contents'), dash,
      created: pdfDate(text(d, 'CreationDate')), modified: pdfDate(text(d, 'M')),
    };
    const inset = (w) => [r[0] + w / 2, r[1] + w / 2, r[2] - w / 2, r[3] - w / 2];
    switch (st) {
      case 'Square': return { ...a, type: 'rect', rect: inset(width), fill: ic && ic.length === 3 ? rgbToHex(ic) : null };
      case 'Circle': return { ...a, type: 'ellipse', rect: inset(width), fill: ic && ic.length === 3 ? rgbToHex(ic) : null };
      case 'Line': {
        const l = nums(d.get(N('L'))); if (!l) return null;
        const le = d.lookup(N('LE'));
        const ends = le instanceof PDFArray ? le.asArray().map((x) => L(x).decodeText?.() || '') : [];
        const arrow = ends.some((e) => e && e !== 'None');
        const pts = ends[0] && ends[0] !== 'None' && (!ends[1] || ends[1] === 'None')
          ? [[l[2], l[3]], [l[0], l[1]]] : [[l[0], l[1]], [l[2], l[3]]];
        return { ...a, type: arrow ? 'arrow' : 'line', points: pts };
      }
      case 'Ink': {
        const il = d.lookup(N('InkList')); if (!(il instanceof PDFArray)) return null;
        const strokes = il.asArray().map((s) => { const n = nums(s) || []; const p = []; for (let i = 0; i + 1 < n.length; i += 2) p.push([n[i], n[i + 1]]); return p; });
        return { ...a, type: 'ink', strokes };
      }
      case 'Highlight': case 'StrikeOut': case 'Underline': {
        const q = nums(d.get(N('QuadPoints')));
        // 4点（8数）ごとに1行。複数行なら行ごとの枠（quads）として取り込む
        const quads = [];
        for (let k = 0; q && k + 8 <= q.length; k += 8) {
          const xs = [0, 2, 4, 6].map((i) => q[k + i]), ys = [1, 3, 5, 7].map((i) => q[k + i]);
          quads.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
        }
        const rr = quads.length ? [Math.min(...quads.map((x) => x[0])), Math.min(...quads.map((x) => x[1])), Math.max(...quads.map((x) => x[2])), Math.max(...quads.map((x) => x[3]))] : r;
        return { ...a, type: { Highlight: 'highlight', StrikeOut: 'strike', Underline: 'underline' }[st], rect: rr, ...(quads.length > 1 ? { quads } : {}) };
      }
      case 'Caret': {
        const down = text(d, 'ProofCaret') === 'Down';
        return { ...a, type: 'caret', pt: [(r[0] + r[2]) / 2, down ? r[1] : r[3]], ...(down ? { down: true } : {}) };
      }
      case 'PolyLine': {
        // このツールの上付き・縦書きの挿入記号（/ProofCaret 付き）。ほかの折れ線は取り込まない
        const pk = text(d, 'ProofCaret'), v = nums(d.get(N('Vertices')));
        if (!pk || !v || v.length < 6) return null;
        return { ...a, type: 'caret', pt: [v[2], v[3]], ...(pk === 'Up' || pk === 'VRight' ? { down: true } : {}), ...(pk[0] === 'V' ? { vert: true } : {}) };
      }
      case 'Text': return { ...a, type: 'note', pt: [r[0], r[3]] };
      case 'FreeText': {
        const da = text(d, 'DA') || '';
        const ds = text(d, 'DS') || '';
        const fsm = da.match(/([\d.]+)\s+Tf/) || ds.match(/font[^;]*?([\d.]+)pt/);
        const col = da.match(/([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg/);
        const dsc = ds.match(/color:\s*(#[0-9a-fA-F]{6})/);
        const q = d.lookup(N('Q'));
        const m = {
          ...a, fontSize: fsm ? +fsm[1] : 10, align: q ? q.asNumber() : 0,
          font: /KozMin|Mincho|明朝/i.test(da + ds + (text(d, 'RC') || '')) ? 'mincho' : 'gothic',
          color: col ? rgbToHex([+col[1], +col[2], +col[3]]) : dsc ? dsc[1] : a.color,
          fill: c && c.length === 3 ? rgbToHex(c) : null, width: bs instanceof PDFDict || border ? width : 1,
        };
        const cl = nums(d.get(N('CL')));
        const own = text(d, 'ProofType'); // このツールが記録した種類
        if (text(d, 'ProofAutoW')) m.autoW = true;
        if (name(d, 'IT') === 'FreeTextCallout' && cl && cl.length >= 4) {
          const rd = nums(d.get(N('RD'))) || [0, 0, 0, 0];
          return { ...m, type: 'callout', anchor: [cl[0], cl[1]], rect: [r[0] + rd[0], r[1] + rd[1], r[2] - rd[2], r[3] - rd[3]] };
        }
        const type = own === 'freetext' || own === 'symbol' ? own : nm.startsWith('proof-sym') || m.align === 1 ? 'symbol' : 'freetext';
        return { ...m, type, rect: r };
      }
      default: return null;
    }
  }
}

// ---------------------------------------------------------------- 書き出し
// opts.ocg = true のとき、レイヤーを PDFレイヤー(OCG) として書き出す。
//   Acrobat はレイヤーに属する注釈を編集できない（選択・文字編集が効かない）ことがあるため既定は false。
// opts.ocg = false のとき、注釈は通常のコメントとして書き出し、レイヤー名は独自キー /ProofLayer に残す
//   （このツールで開き直すとレイヤーが復元される）。非表示レイヤーの注釈は書き出さない。
export async function exportPdf(baseBytes, annots0, layers, opts = {}) {
  const useOcg = !!opts.ocg;
  const visibleIds = new Set(layers.filter((l) => l.visible).map((l) => l.id));
  const annots = useOcg ? annots0 : annots0.filter((a) => visibleIds.has(a.layer));
  const skipped = annots0.length - annots.length;
  const layerName = new Map(layers.map((l) => [l.id, l.name]));
  const doc = await PDFDocument.load(baseBytes, { updateMetadata: false });
  const ctx = doc.context;
  const pages = doc.getPages();
  const f = (n) => +(+n).toFixed(3);
  const rgbS = (h) => hexToRgb(h).map(f).join(' ');

  // 日本語フォント（非埋め込み CID フォント。Acrobat/Reader は標準で表示可能）。使うものだけ作る
  const fontRefs = {};
  const fontRefFor = (fo) => (fontRefs[fo.pdf] ||= ctx.register(ctx.obj({
    Type: 'Font', Subtype: 'Type0', BaseFont: fo.pdf, Encoding: 'UniJIS-UTF16-H',
    DescendantFonts: [ctx.obj({
      Type: 'Font', Subtype: 'CIDFontType0', BaseFont: fo.pdf,
      CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('Japan1'), Supplement: 6 },
      FontDescriptor: ctx.register(ctx.obj({
        Type: 'FontDescriptor', FontName: fo.pdf, Flags: fo.serif ? 6 : 4,
        FontBBox: fo.serif ? [-437, -340, 1147, 1317] : [-538, -374, 1254, 1418],
        ItalicAngle: 0, Ascent: 880, Descent: -120, CapHeight: 742, StemV: fo.serif ? 70 : 116,
      })),
      DW: 1000, W: [1, 95, 500, 327, 389, 500],
    })],
  })));
  const hex16 = (s) => {
    let h = '';
    for (let i = 0; i < s.length; i++) h += s.charCodeAt(i).toString(16).padStart(4, '0');
    return '<' + h + '>';
  };

  // レイヤー → OCG
  const used = new Set(annots.map((a) => a.layer));
  const ocgRef = new Map();
  const ocgList = [];
  for (const ly of layers) {
    if (!useOcg || !used.has(ly.id)) continue;
    const ref = ctx.register(ctx.obj({
      Type: 'OCG', Name: PDFHexString.fromText(ly.name),
      Usage: { View: { ViewState: ly.visible ? 'ON' : 'OFF' }, Print: { PrintState: ly.visible ? 'ON' : 'OFF' } },
    }));
    ocgRef.set(ly.id, ref); ocgList.push([ref, ly.visible]);
  }
  if (ocgList.length) {
    let ocp = doc.catalog.lookup(N('OCProperties'));
    if (!(ocp instanceof PDFDict)) { ocp = ctx.obj({}); doc.catalog.set(N('OCProperties'), ocp); }
    const arrOf = (dict, k) => {
      let a = dict.lookup(N(k));
      if (!(a instanceof PDFArray)) { a = ctx.obj([]); dict.set(N(k), a); }
      return a;
    };
    let D = ocp.lookup(N('D'));
    if (!(D instanceof PDFDict)) { D = ctx.obj({}); ocp.set(N('D'), D); }
    const ocgs = arrOf(ocp, 'OCGs'), order = arrOf(D, 'Order'), on = arrOf(D, 'ON'), off = arrOf(D, 'OFF');
    for (const [ref, vis] of ocgList) { ocgs.push(ref); order.push(ref); (vis ? on : off).push(ref); }
  }

  const ap = (bbox, ops, resources = {}) =>
    ctx.register(ctx.stream(ops, { Type: 'XObject', Subtype: 'Form', BBox: bbox.map(f), Resources: resources }));

  const textOps = (a) => {
    const { H } = boxDims(a);
    let s = `q ${localMatrix(a).map(f).join(' ')} cm BT /F1 ${f(a.fontSize)} Tf ${rgbS(a.color)} rg\n`;
    for (const ln of layoutText(a)) if (ln.s) s += `1 0 0 1 ${f(ln.x)} ${f(H - ln.yTop)} Tm ${hex16(ln.s)} Tj\n`;
    return s + 'ET Q\n';
  };
  const boxOps = (a) => {
    const [x1, y1, x2, y2] = a.rect, w = a.width ?? 1;
    let s = '';
    const fc = fillOf(a), da = dashArray(a);
    if (fc) s += `${rgbS(fc)} rg ${f(x1)} ${f(y1)} ${f(x2 - x1)} ${f(y2 - y1)} re f\n`;
    if (w > 0) s += `${da ? `[${da.map(f).join(' ')}] 0 d ` : ''}${f(w)} w ${rgbS(a.color)} RG ${f(x1 + w / 2)} ${f(y1 + w / 2)} ${f(x2 - x1 - w)} ${f(y2 - y1 - w)} re S\n`;
    return s;
  };
  const richText = (a) => {
    const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const fn = fontOf(a).pdf;
    const ps = (a.text || '').split('\n').map((l) => `<p dir="ltr"><span style="font-family:${fn}">${esc(l) || '&#160;'}</span></p>`).join('');
    return `<?xml version="1.0"?><body xmlns="http://www.w3.org/1999/xhtml" xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/" xfa:APIVersion="Acrobat:11.0.0" xfa:spec="2.0.2" style="font-size:${a.fontSize}pt;text-align:${a.align === 1 ? 'center' : 'left'};color:${a.color.toUpperCase()};font-weight:normal;font-style:normal;font-family:${fn};font-stretch:normal">${ps}</body>`;
  };
  const bboxOf = (pts, pad) => [
    Math.min(...pts.map((p) => p[0])) - pad, Math.min(...pts.map((p) => p[1])) - pad,
    Math.max(...pts.map((p) => p[0])) + pad, Math.max(...pts.map((p) => p[1])) + pad,
  ];
  const dotOps = ([x, y], r) => { const k = r * 0.5523; return `${f(x + r)} ${f(y)} m ${f(x + r)} ${f(y + k)} ${f(x + k)} ${f(y + r)} ${f(x)} ${f(y + r)} c ${f(x - k)} ${f(y + r)} ${f(x - r)} ${f(y + k)} ${f(x - r)} ${f(y)} c ${f(x - r)} ${f(y - k)} ${f(x - k)} ${f(y - r)} ${f(x)} ${f(y - r)} c ${f(x + k)} ${f(y - r)} ${f(x + r)} ${f(y - k)} ${f(x + r)} ${f(y)} c`; };
  const poly = (pts) => pts.map((p, i) => `${f(p[0])} ${f(p[1])} ${i ? 'l' : 'm'}`).join(' ');

  const groupRef = new Map(), groupKids = [];
  for (const a0 of annots) {
    const page = pages[a0.page];
    if (!page) continue;
    const pageRot = ((page.getRotation().angle % 360) + 360) % 360;
    const a = { ...a0, rot: pageRot };
    if (a.stroke === false) a.width = 0; // 線なし（矩形・楕円・テキスト枠）
    const w = a.width ?? 1, col = rgbS(a.color);
    const da = dashArray(a), fillC = fillOf(a);
    const bs = da ? { W: f(w), S: 'D', D: da.map(f) } : { W: f(w), S: 'S' };
    const dop = da ? `[${da.map(f).join(' ')}] 0 d ${a.dash === 'dotted' ? '0 J ' : ''}` : '';
    const d = {
      Type: 'Annot', F: 4, P: page.ref,
      NM: PDFString.of(a.type === 'symbol' && !a.id.startsWith('proof-sym') ? 'proof-sym-' + a.id : a.id),
      T: PDFHexString.fromText(a.author || ''),
      Subj: PDFHexString.fromText(SUBJ[a.type] || ''),
      Contents: PDFHexString.fromText(a.text || ''),
      M: PDFString.fromDate(new Date(a.modified || Date.now())),
      CreationDate: PDFString.fromDate(new Date(a.created || Date.now())),
      C: hexToRgb(a.color).map(f), CA: a.opacity ?? 1,
    };
    if (ocgRef.has(a.layer)) d.OC = ocgRef.get(a.layer);
    if (layerName.has(a.layer)) d.ProofLayer = PDFHexString.fromText(layerName.get(a.layer));
    let rect, ops, res = {};
    switch (a.type) {
      case 'rect': case 'ellipse': {
        const [x1, y1, x2, y2] = a.rect;
        d.Subtype = a.type === 'rect' ? 'Square' : 'Circle';
        d.BS = bs;
        rect = [x1 - w / 2, y1 - w / 2, x2 + w / 2, y2 + w / 2];
        if (fillC) d.IC = hexToRgb(fillC).map(f);
        const paint = fillC ? (w > 0 ? 'B' : 'f') : (w > 0 ? 'S' : 'n');
        const pre = `${fillC ? rgbS(fillC) + ' rg ' : ''}${f(w)} w ${col} RG ${dop}`;
        if (a.type === 'rect') ops = `${pre}${f(x1)} ${f(y1)} ${f(x2 - x1)} ${f(y2 - y1)} re ${paint}`;
        else {
          const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, rx = (x2 - x1) / 2, ry = (y2 - y1) / 2, k = 0.5523;
          ops = `${pre}${f(cx + rx)} ${f(cy)} m ` +
            `${f(cx + rx)} ${f(cy + ry * k)} ${f(cx + rx * k)} ${f(cy + ry)} ${f(cx)} ${f(cy + ry)} c ` +
            `${f(cx - rx * k)} ${f(cy + ry)} ${f(cx - rx)} ${f(cy + ry * k)} ${f(cx - rx)} ${f(cy)} c ` +
            `${f(cx - rx)} ${f(cy - ry * k)} ${f(cx - rx * k)} ${f(cy - ry)} ${f(cx)} ${f(cy - ry)} c ` +
            `${f(cx + rx * k)} ${f(cy - ry)} ${f(cx + rx)} ${f(cy - ry * k)} ${f(cx + rx)} ${f(cy)} c ${paint}`;
        }
        break;
      }
      case 'line': case 'arrow': {
        const [p0, p1] = a.points;
        d.Subtype = 'Line';
        d.L = [...p0, ...p1].map(f);
        d.LE = ['None', a.type === 'arrow' ? 'OpenArrow' : 'None'];
        d.BS = bs;
        rect = bboxOf(a.points, Math.max(8, w * 5));
        ops = `1 J 1 j ${f(w)} w ${col} RG ${dop}${poly(a.points)} S`;
        if (a.type === 'arrow') ops += ` [] 0 d 1 J ${poly(arrowHead(p0, p1, w))} S`;
        break;
      }
      case 'ink': {
        d.Subtype = 'Ink';
        d.InkList = a.strokes.map((s) => s.flat().map(f));
        d.BS = bs;
        rect = bboxOf(a.strokes.flat(), w + 1);
        ops = `1 J 1 j ${f(w)} w ${col} RG ${dop}` + a.strokes.map((s) => poly(s.length > 1 ? s : [s[0], s[0]]) + ' S').join(' ');
        break;
      }
      case 'highlight': case 'strike': case 'underline': {
        const [x1, y1, x2, y2] = a.rect;
        d.Subtype = { highlight: 'Highlight', strike: 'StrikeOut', underline: 'Underline' }[a.type];
        // 文字の選択から作ったものは行ごとの枠（quads）。QuadPoints に1行ずつ並べる
        const qs = a.quads?.length ? a.quads : [a.rect];
        if ((a.type === 'strike' && (a.mark === 'diag' || a.mark === 'box' || a.vert)) || (a.type === 'underline' && a.vert)) {
          // 斜線・四角囲み・縦書きの線：標準の Line／Square（複数行は Ink）として書き出し、/ProofMark（縦書きは /ProofVert も）で元の形に戻せるようにする
          // （標準の取消線・下線は横書き用の描き方しかないため、縦書きは線注釈にする）
          d.ProofMark = PDFString.of(a.mark || (a.type === 'underline' ? 'under' : 'line'));
          if (a.vert) d.ProofVert = PDFString.of('1');
          d.Subj = PDFHexString.fromText(a.mark ? FIX_MARKS[a.mark] : a.type === 'underline' ? '縦書きの下線' : '縦書きの取消線');
          const shapes = qs.flatMap((q) => markShapes({ ...a, rect: q }, pageRot));
          if (qs.length === 1 && a.mark === 'box') {
            const [bx1, by1, bx2, by2] = qs[0];
            d.Subtype = 'Square'; d.BS = bs;
            rect = [bx1 - w / 2, by1 - w / 2, bx2 + w / 2, by2 + w / 2];
            ops = `${f(w)} w ${col} RG ${f(bx1)} ${f(by1)} ${f(bx2 - bx1)} ${f(by2 - by1)} re S`;
          } else if (qs.length === 1) {
            d.Subtype = 'Line'; d.L = shapes[0].flat().map(f); d.LE = ['None', 'None']; d.BS = bs;
            if (a.vert) d.ProofQuads = qs.flat().map(f); // 縦線は幅がないので、元の枠を覚えておく
            rect = bboxOf(shapes[0], Math.max(2, w * 2));
            ops = `1 J ${f(w)} w ${col} RG ${poly(shapes[0])} S`;
          } else {
            d.Subtype = 'Ink'; d.InkList = shapes.map((s) => s.flat().map(f)); d.BS = bs;
            d.ProofQuads = qs.flat().map(f);
            rect = bboxOf(shapes.flat(), w + 1);
            ops = `1 J 1 j ${f(w)} w ${col} RG ` + shapes.map((s) => poly(s) + ' S').join(' ');
          }
          break;
        }
        d.QuadPoints = qs.flatMap((q) => { const c = corners(q, pageRot); return [...c.tl, ...c.tr, ...c.bl, ...c.br]; }).map(f);
        if (a.type !== 'highlight') d.BS = bs; // 取消線・下線の線幅
        rect = [x1, y1, x2, y2];
        if (a.type === 'highlight') {
          // 乗算＋半透明：乗算に対応しないビューアでも下の文字が透けるように
          const al = f(0.4 * (a.opacity ?? 1));
          res = { ExtGState: { G: { Type: 'ExtGState', BM: 'Multiply', CA: al, ca: al } } };
          ops = `/G gs ${col} rg ` + qs.map((q) => `${f(q[0])} ${f(q[1])} ${f(q[2] - q[0])} ${f(q[3] - q[1])} re`).join(' ') + ' f';
        } else {
          ops = `${f(w)} w ${col} RG ` + qs.map((q) => poly(strikeLine({ ...a, rect: q }, pageRot)) + ' S').join(' ');
        }
        break;
      }
      case 'caret': {
        const [x, y] = a.pt, s = 5;
        if (!a.vert && !a.down) {
          // 下付きの∧（横書き）：Acrobat の標準の挿入記号（Caret）
          d.Subtype = 'Caret';
          d.Sy = 'None';
          rect = [x - s - w, y - s * 1.4 - w, x + s + w, y + w];
          ops = `1 j ${f(w)} w ${col} RG ${f(x - s)} ${f(y - s * 1.4)} m ${f(x)} ${f(y)} l ${f(x + s)} ${f(y - s * 1.4)} l S`;
        } else {
          // 上付き・縦書き：Caret は下付きの∧しか表せないので、標準の PolyLine（折れ線）にし、/ProofCaret で元の形に戻せるようにする
          const pts = caretPoints(a);
          d.Subtype = 'PolyLine';
          d.Vertices = pts.flat().map(f);
          d.LE = ['None', 'None'];
          d.BS = bs;
          d.Subj = PDFHexString.fromText('挿入記号');
          d.ProofCaret = PDFString.of(a.vert ? (a.down ? 'VRight' : 'VLeft') : 'Up');
          rect = bboxOf(pts, w + 1);
          ops = `1 J 1 j ${f(w)} w ${col} RG ${poly(pts)} S`;
        }
        break;
      }
      case 'note': {
        const [x, y] = a.pt, s = 18;
        d.Subtype = 'Text';
        d.Name = 'Comment';
        d.Open = false;
        d.F = 28; // Print | NoZoom | NoRotate
        rect = [x, y - s, x + s, y];
        ops = `${col} rg 0.6 w 0 0 0 RG ${f(x + 1)} ${f(y - s + 4)} ${f(s - 2)} ${f(s - 5)} re B ` +
          `${f(x + 4)} ${f(y - s + 4)} m ${f(x + 3)} ${f(y - s)} l ${f(x + 8)} ${f(y - s + 4)} l f ` +
          `1 1 1 RG 1 w ${f(x + 4)} ${f(y - 5)} m ${f(x + s - 4)} ${f(y - 5)} l S ${f(x + 4)} ${f(y - 9)} m ${f(x + s - 4)} ${f(y - 9)} l S`;
        break;
      }
      case 'freetext': case 'symbol': case 'callout': {
        d.Subtype = 'FreeText';
        d.ProofType = PDFString.of(a.type);
        if (a.autoW) d.ProofAutoW = PDFString.of('on');
        const fo = fontOf(a);
        d.DA = PDFString.of(`/${fo.key} ${f(a.fontSize)} Tf ${col} rg`);
        d.DS = PDFString.of(`font: ${f(a.fontSize)}pt ${fo.pdf}; text-align:${a.align === 1 ? 'center' : 'left'}; color:${a.color.toUpperCase()}`);
        d.RC = PDFHexString.fromText(richText(a));
        d.Q = a.align === 1 ? 1 : 0;
        if (pageRot) d.Rotate = pageRot;
        d.BS = bs;
        if (fillC) d.C = hexToRgb(fillC).map(f); else delete d.C;
        res = { Font: { F1: fontRefFor(fo) } };
        ops = 'q ' + boxOps(a) + textOps(a) + 'Q';
        rect = a.rect.slice();
        if (a.type === 'callout') {
          const j = calloutJoint(a.rect, a.anchor);
          const lw = Math.max(w, 0.75);
          d.IT = 'FreeTextCallout';
          d.CL = [...a.anchor, ...j].map(f);
          d.LE = 'Circle';
          const outer = bboxOf([a.anchor, [a.rect[0], a.rect[1]], [a.rect[2], a.rect[3]]], 0);
          const pad = Math.max(8, lw * 5);
          rect = [Math.min(outer[0], a.anchor[0] - pad), Math.min(outer[1], a.anchor[1] - pad), Math.max(outer[2], a.anchor[0] + pad), Math.max(outer[3], a.anchor[1] + pad)];
          d.RD = [a.rect[0] - rect[0], a.rect[1] - rect[1], rect[2] - a.rect[2], rect[3] - a.rect[3]].map(f);
          ops = `q 1 J 1 j ${f(lw)} w ${col} RG ${poly([j, a.anchor])} S ${col} rg ${dotOps(a.anchor, calloutDotR(lw))} f Q ` + ops;
        }
        break;
      }
      default: continue;
    }
    d.Rect = rect.map(f);
    d.AP = { N: ap(rect, ops, res) };
    // グループ：標準の返信グループ（/IRT＋/RT /Group）と、このツール用の /ProofGroup
    if (a.gid) d.ProofGroup = PDFString.of(a.gid);
    const annotDict = ctx.obj(d);
    const ref = ctx.register(annotDict);
    if (a.gid) { if (a.id === a.gid) groupRef.set(a.gid, ref); else groupKids.push([annotDict, a.gid]); }
    let arr = page.node.lookup(N('Annots'));
    if (!(arr instanceof PDFArray)) { arr = ctx.obj([]); page.node.set(N('Annots'), arr); }
    arr.push(ref);
  }
  for (const [od, gid] of groupKids) {
    const pr = groupRef.get(gid);
    if (pr) { od.set(N('IRT'), pr); od.set(N('RT'), N('Group')); }
  }
  // レイヤーの一覧を保存する（開き直したときに順番・色・空のレイヤーも戻せるように）
  doc.catalog.set(N('ProofLayers'), ctx.obj(layers.map((l) => ctx.obj({
    Name: PDFHexString.fromText(l.name), Color: PDFString.of(l.color), Visible: PDFString.of(l.visible ? 'on' : 'off'),
  }))));
  if (opts.fields?.size) applyFields(doc, opts.fields, fontRefFor(FONTS.gothic), hex16);
  return { bytes: await doc.save({ updateFieldAppearances: false }), count: annots.length, skipped };
}

// 編集したフォームフィールドの値を書き込む。
// 日本語を含む見た目（外観）はここでは作らず、古い外観を消して NeedAppearances を立てる：
// Acrobat などのビューアが開くときに入力値から表示を作り直す。
function applyFields(doc, fields, fontRef, hex16) {
  const ctx = doc.context;
  const f = (n) => +(+n).toFixed(3);
  const { PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList, PDFBool } = PDFLib;
  const form = doc.getForm();
  for (const [name, { kind, value }] of fields) {
    const field = form.getFieldMaybe(name);
    if (!field) continue;
    const af = field.acroField;
    const widgets = af.getWidgets();
    try {
      if (field instanceof PDFTextField) {
        const text = String(value ?? '');
        af.setValue(PDFHexString.fromText(text));
        // 日本語でも表示されるよう、日本語フォントで外観を作る（Acrobat は NeedAppearances で作り直す）
        const da = af.getDefaultAppearance?.() || '';
        const fs0 = +(da.match(/([\d.]+)\s+Tf/)?.[1] || 0);
        const rgb = da.match(/([\d.]+\s+[\d.]+\s+[\d.]+)\s+rg/)?.[1];
        const gray = da.match(/([\d.]+)\s+g\b/)?.[1];
        const col = rgb ? `${rgb} rg` : gray ? `${gray} g` : '0 g';
        const q = af.dict.lookup(N('Q'))?.asNumber?.() || 0;
        const multi = field.isMultiline();
        for (const w of widgets) {
          const { width: W, height: H } = w.getRectangle();
          const size = fs0 || (multi ? 10 : Math.max(4, Math.min(H * 0.7, 12)));
          const pad = 2;
          const lines = multi ? wrapText(text, W - 2 * pad, size) : [text.replace(/\n/g, ' ')];
          let ops = `/Tx BMC q 1 1 ${f(W - 2)} ${f(H - 2)} re W n BT /KozF ${f(size)} Tf ${col}\n`;
          lines.forEach((ln, i) => {
            if (!ln) return;
            const tw = textWidth(ln, size);
            const x = q === 1 ? (W - tw) / 2 : q === 2 ? W - pad - tw : pad;
            const y = multi ? H - pad - size * 0.88 - i * size * LINE_H : (H - size) / 2 + size * 0.15;
            ops += `1 0 0 1 ${f(x)} ${f(y)} Tm ${hex16(ln)} Tj\n`;
          });
          ops += 'ET Q EMC';
          const ap = ctx.register(ctx.stream(ops, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, f(W), f(H)], Resources: { Font: { KozF: fontRef } } }));
          w.dict.set(N('AP'), ctx.obj({ N: ap }));
        }
      } else if (field instanceof PDFCheckBox || field instanceof PDFRadioGroup) {
        // チェック状態は各ウィジェットが持つ外観の状態名で切り替える
        const v = value && value !== 'Off' ? value : 'Off';
        af.dict.set(N('V'), N(v));
        for (const w of widgets) {
          const on = w.getOnValue();
          w.setAppearanceState(on && on.decodeText() === v ? on : N('Off'));
        }
      } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
        const vals = [].concat(value ?? []);
        af.dict.set(N('V'), vals.length > 1 ? ctx.obj(vals.map((v) => PDFHexString.fromText(v))) : PDFHexString.fromText(vals[0] ?? ''));
        af.dict.delete(N('I'));
        widgets.forEach((w) => w.dict.delete(N('AP')));
      }
    } catch (err) {
      console.warn('フィールドに書き込めませんでした', name, err);
    }
  }
  form.acroForm.dict.set(N('NeedAppearances'), PDFBool.True);
}

// ---------------------------------------------------------------- Acrobat「入力と署名」
// 入力と署名で書いた文字は注釈ではなく、ページ内容に
//   /ADBE_FillSign BMC q /Fm0 Do Q EMC
// として描かれ、Fm0 の中に文字ごとのフォームXObject（/ADBE_FillSign << /Subtype /text ... >>）がある。
// 文字だけのページについて、各文字の枠・色・文字サイズを返し、ページ内容からその描画を取り除く。
// 文字そのもの（日本語フォントの解読が必要）は pdf.js のテキスト抽出で別途取り出す（app.js）。
// チェックマークや署名など文字以外を含むページは、消してしまわないよう対象外にする。
async function extractFillSign(doc, readText) {
  const { PDFStream, decodePDFRawStream, PDFRawStream } = PDFLib;
  const ctx = doc.context;
  const L = (o) => (o instanceof PDFRef ? ctx.lookup(o) : o);
  const nums = (o) => { o = L(o); return o instanceof PDFArray ? o.asArray().map((x) => L(x).asNumber()) : null; };
  const streamText = (st) => {
    const data = st instanceof PDFRawStream ? decodePDFRawStream(st).decode() : st.getContents();
    let t = '';
    for (let i = 0; i < data.length; i++) t += String.fromCharCode(data[i]);
    return t;
  };
  const mul = (m, n) => [ // m を n の内側で適用（n・m）
    m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3],
    m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
    m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5],
  ];
  const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const fsData = (st) => { const v = st.dict.lookup(N('ADBE_FillSign')); return v instanceof PDFDict ? v : null; };

  const boxes = [];
  let skippedPages = 0, removedAny = false;
  const found = []; // ページごとの { pi, page, xo, items, wrappers }
  doc.getPages().forEach((page, pi) => {
    const res = page.node.Resources();
    const xo = res && res.lookup(N('XObject'));
    if (!(xo instanceof PDFDict)) return;
    const items = [];
    let onlyText = true;
    const walk = (st, parentM) => {
      const m = mul(nums(st.dict.get(N('Matrix'))) || [1, 0, 0, 1, 0, 0], parentM);
      const data = fsData(st);
      const sub = data && data.lookup(N('Subtype'));
      const subName = sub instanceof PDFName ? sub.decodeText() : '';
      if (subName === 'text') {
        const bb = nums(st.dict.get(N('BBox')));
        const [x1, y1] = apply(m, bb[0], bb[1]), [x2, y2] = apply(m, bb[2], bb[3]);
        const fc = nums(data.get(N('FieldColor')));
        const content = streamText(st);
        const fsz = content.match(/([\d.]+)\s+Tf/);
        const col = content.match(/([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg/);
        items.push({
          page: pi, bbox: [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)],
          fontSize: fsz ? +fsz[1] : 12,
          color: col ? rgbToHex([+col[1], +col[2], +col[3]]) : fc && fc.length === 3 ? rgbToHex(fc) : '#000000',
        });
        return;
      }
      if (subName && subName !== 'page' && subName !== 'fields') { onlyText = false; return; }
      const r = st.dict.lookup(N('Resources'));
      const sx = r instanceof PDFDict && r.lookup(N('XObject'));
      if (sx instanceof PDFDict) for (const [, v] of sx.entries()) { const c = L(v); if (c instanceof PDFStream) walk(c, m); }
    };
    const wrappers = [];
    for (const [k, v] of xo.entries()) {
      const st = L(v);
      if (st instanceof PDFStream && fsData(st)) { wrappers.push(k); walk(st, [1, 0, 0, 1, 0, 0]); }
    }
    if (!wrappers.length) return;
    if (!onlyText || !items.length) { skippedPages++; return; }
    found.push({ pi, page, xo, items, wrappers });
  });
  if (!found.length) return { boxes, skippedPages };

  // 文字の読み取り（pdf.js）。読めなかった文字があるページは消さずにそのまま残す
  let texts = [];
  try { texts = readText ? await readText(found.map((f) => f.pi)) : []; } catch (err) { console.warn(err); }
  for (const { pi, page, xo, items, wrappers } of found) {
    const rot = ((page.getRotation().angle % 360) + 360) % 360;
    const pageTexts = texts.filter((t) => t.page === pi);
    for (const it of items) {
      const [x1, y1, x2, y2] = it.bbox, tol = 2;
      const mine = pageTexts.filter((t) => !t.used && t.x >= x1 - tol && t.x <= x2 + tol && t.y >= y1 - tol && t.y <= y2 + tol);
      mine.forEach((t) => { t.used = true; });
      mine.sort((a, b) => b.y - a.y || a.x - b.x);
      const lines = [];
      let lastY = null;
      for (const t of mine) {
        if (lastY === null || Math.abs(t.y - lastY) > it.fontSize * 0.5) lines.push('');
        lines[lines.length - 1] += t.str;
        lastY = t.y;
      }
      it.text = lines.join('\n').replace(/\s+$/, '');
      it.rot = rot;
    }
    if (items.some((it) => !it.text)) { skippedPages++; continue; }

    // ページ内容から /ADBE_FillSign BMC ... EMC を取り除く
    const c = page.node.Contents();
    const parts = c instanceof PDFArray ? c.asArray().map(L) : [L(c)];
    const text = parts.map(streamText).join('\n');
    const cleaned = text.replace(/\/ADBE_FillSign\s+BMC[\s\S]*?EMC/g, '');
    if (cleaned === text) { skippedPages++; return; }
    const out = new Uint8Array(cleaned.length);
    for (let i = 0; i < cleaned.length; i++) out[i] = cleaned.charCodeAt(i) & 0xff;
    page.node.set(N('Contents'), ctx.register(ctx.flateStream(out)));
    wrappers.forEach((k) => xo.delete(k));
    boxes.push(...items);
    removedAny = true;
  }
  if (removedAny && skippedPages === 0) doc.catalog.delete(N('ADBE_FillSignInfo'));
  return { boxes, skippedPages };
}
