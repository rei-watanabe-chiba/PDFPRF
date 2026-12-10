// 自動テストの共通の道具（tools/test.mjs が各 *.test.js の前に付ける）。SAMPLES は samples/ のPDF
const P = window.__proof, S = P.S;
window.confirm = () => true; window.prompt = () => '自由入力テスト'; window.showSaveFilePicker = undefined;
let downloads = 0; HTMLAnchorElement.prototype.click = function () { downloads++; };
let fileClicks = 0; const _ic = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type === 'file' || this.type === 'color') { fileClicks++; return; } _ic.call(this); };
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
// 組み合わせの間引き：通常は代表だけ（寸法は ページの形×少数の操作、操作の論理は sample だけで全組み合わせ）、--full（FULL）で全件
const lite = (items, keep) => (FULL ? items : items.filter(keep));
const half = (i, j = 0, k = 0) => FULL || (i + j + k) % 2 === 0; // 添字の偶奇で半分に（各軸の値が、ほかの軸のどの値とも組み合わさる）
const nap = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const bytesOf = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
async function open(bytes, name = 't.pdf') { if (S.editor) key('Escape'); await P.openBytes(bytes.slice(), name); await nap(250); P.setTool('select'); }
const pg = (i = 0) => S.pages[i];
function ptr(i, a, b = a, o = {}) {
  const svg = pg(i).svg, r = () => svg.getBoundingClientRect();
  const mk = (type, q) => new PointerEvent(type, { bubbles: true, cancelable: true, button: o.button || 0, buttons: 1, pointerId: 1, altKey: !!o.alt, ctrlKey: !!o.ctrl, shiftKey: !!o.shift, clientX: r().left + q[0], clientY: r().top + q[1] });
  svg.dispatchEvent(mk('pointerdown', a));
  if (a[0] !== b[0] || a[1] !== b[1]) { window.dispatchEvent(mk('pointermove', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])); window.dispatchEvent(mk('pointermove', b)); }
  window.dispatchEvent(mk('pointerup', b));
  (document.querySelector('#viewer')).dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
}
// 描く操作（Alt を押しながら）
const draw = (i, a, b = a) => ptr(i, a, b, { alt: true });
const dbl = (i, q) => { const svg = pg(i).svg, r = svg.getBoundingClientRect(); svg.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, clientX: r.left + q[0], clientY: r.top + q[1] })); };
function key(k, o = {}) {
  const t = document.activeElement || document.body;
  const code = k === ' ' ? 'Space' : k.length === 1 ? 'Key' + k.toUpperCase() : k;
  t.dispatchEvent(new KeyboardEvent('keydown', { key: k, code, bubbles: true, cancelable: true, ...o }));
  (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keyup', { key: k, code, bubbles: true, ...o }));
}
function type(text) {
  const t = document.activeElement;
  if (!t || !/^(TEXTAREA|INPUT)$/.test(t.tagName) || t.type === 'checkbox') return false;
  t.value += text; t.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
  return true;
}
const press = async (el) => { if (!el || el.disabled) return false; const e = new MouseEvent('mousedown', { bubbles: true, cancelable: true }); el.dispatchEvent(e);
  if (!e.defaultPrevented) { if (el.matches('button,input,select,textarea')) el.focus(); else document.activeElement?.blur?.(); await nap(20); } if (!el.isConnected) return false; el.click(); return true; };
const btnLv = (lv, v) => press($(`#secProof button[data-lv="${lv}"][data-v="${v}"]`));
// 'item' は指示の内容の指定：ins＝挿入記号＋テキスト、edit＝取り消し＋テキスト（どちらも入力欄の文字入力）、del＝体裁グループの「トル」、sym＝体裁グループの「全角アキ」
const symBtn = (v) => $(v === 'sym' ? '#symGrid button[data-sym="全角アキ"]' : '#symGrid button[data-sym]');
const level = async (lv, v) => {
  if (lv !== 'item') return btnLv(lv, v);
  const caret = S.pMark === 'none' || S.pMark === 'vline';
  if (v === 'ins' && !caret) await btnLv('mark', 'none');
  else if (v !== 'ins' && (!S.pMark || caret)) await btnLv('mark', 'line');
  const a = S.annots.find((x) => x.id === S.selected);
  const inst = a && (a.link || a.type === 'strike' || a.type === 'caret');
  if (v === 'del' || v === 'sym') {
    await press($('#symCats button[data-k="体裁"]'));
    await press(symBtn(v));
  } else if (S.pItem !== 'text' || inst) { // 文字入力へ：入力欄を打ち直す（空にして入力イベント）
    const nt = $('#nextText'); nt.focus(); nt.value = ''; nt.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' })); nt.blur();
  }
};
// 画面座標：n 番目の文字の中心
function charPt(i, n) { const p = pg(i), c = p.chars[n]; const r = p.viewport.convertToViewportRectangle([c.x1, c.y1, c.x2, c.y2]); return [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]; }
function annPt(a) {
  const p = pg(a.page), V = (q) => p.viewport.convertToViewportPoint(q[0], q[1]);
  if (a.type === 'line' || a.type === 'arrow') { const [m, n] = a.points.map(V); return [(m[0] + n[0]) / 2, (m[1] + n[1]) / 2]; }
  if (a.type === 'ink') return V(a.strokes[0][0]);
  if (a.pt) return V(a.pt);
  const [x1, y1, x2, y2] = a.quads?.[0] || a.rect;
  if (a.type === 'rect') return V([x1, (y1 + y2) / 2]);
  if (a.type === 'ellipse') return V([x1, (y1 + y2) / 2]);
  return V([(x1 + x2) / 2, (y1 + y2) / 2]);
}
function invariants() {
  const bad = [], ids = new Set(S.annots.map((a) => a.id));
  if (ids.size !== S.annots.length) bad.push('id重複');
  for (const a of S.annots) {
    if (!S.layers.some((l) => l.id === a.layer)) bad.push(`レイヤー不明 ${a.type}`);
        if (a.gid && S.annots.filter((x) => x.gid === a.gid).length < 2) bad.push(`1件だけのグループ ${a.type}`);
    for (const k of ['rect', 'pt', 'anchor', 'points', 'strokes', 'quads']) if (a[k] && !a[k].flat(3).every(Number.isFinite)) bad.push(`数値異常 ${a.type}.${k}`);
    if (['freetext', 'callout', 'symbol'].includes(a.type) && !a.text && S.editor?.id !== a.id) bad.push(`空の${a.type}が残る`);
  }
  const n = $$('textarea.editor').length;
  if (n > 1 || (!S.editor && n)) bad.push('入力欄の残り ' + n);
  for (const a of S.annots) if (a.quads?.length) {
    const u = [Math.min(...a.quads.map((q) => q[0])), Math.min(...a.quads.map((q) => q[1])), Math.max(...a.quads.map((q) => q[2])), Math.max(...a.quads.map((q) => q[3]))];
    if (u.some((v, i) => Math.abs(v - a.rect[i]) > 0.5)) bad.push(`行ごとの枠と全体の枠がずれる ${a.type}`);
  }
  if (new Set(S.layers.map((l) => l.name)).size !== S.layers.length) bad.push('同じ名前のレイヤー');
  if (S.editor && !ids.has(S.editor.id)) bad.push('消えた注釈の入力欄');
  if (S.selected && !ids.has(S.selected)) bad.push('消えた注釈を選択');
  return bad;
}
const sig = (a) => `${a.type}|${(a.text || '').replace(/\r\n?/g, '\n')}|${a.page}`;
const bbox = (a) => { const v = a.rect || (a.points && [...a.points[0], ...a.points[1]]) || a.pt || a.anchor || a.strokes[0].flat(); return v; };
async function roundtrip(ocg = false) {
  const bad = [];
  const visible = S.annots.filter((a) => ocg || S.layers.find((l) => l.id === a.layer)?.visible);
  const { bytes } = await P.exportPdf(S.baseBytes, S.annots, S.layers, { ocg, fields: S.fields });
  const res = await P.importPdf(bytes.slice());
  const x = visible.map(sig).sort(), y = res.annots.map(sig).sort();
  if (x.join('\n') !== y.join('\n')) bad.push(`再読込で不一致 出力${x.length}:読込${y.length} 失:${JSON.stringify(x.filter((s) => !y.includes(s)).slice(0, 4))} 増:${JSON.stringify(y.filter((s) => !x.includes(s)).slice(0, 4))}`);
  else {
    const grp = (l) => l.filter((a) => a.gid).map(sig).sort().join();
    if (grp(visible) !== grp(res.annots)) bad.push('再読込でグループが変わる');
    for (const a of visible) {
      const c = res.annots.filter((b) => sig(b) === sig(a));
      const d = Math.min(...c.map((b) => { const m = bbox(a), n = bbox(b); return m.length === n.length ? Math.max(...m.map((v, i) => Math.abs(v - n[i]))) : 0; }));
      if (d > 3) bad.push(`再読込で位置ずれ ${a.type} ${d.toFixed(1)}pt`);
      const b = c[0];
      for (const k of ['color', 'fontSize', 'font', 'dash']) if (c.length === 1 && a[k] != null && b[k] != null && a[k] !== b[k]) bad.push(`再読込で${k}が変わる ${a.type} ${a[k]}→${b[k]}`);
      if (c.length === 1 && a.type !== 'highlight' && a.width != null && b.width != null && a.stroke !== false && Math.abs(a.width - b.width) > 0.01) bad.push(`再読込で線幅が変わる ${a.type} ${a.width}→${b.width}`);
    }
  }
  return { bytes, bad: [...new Set(bad)] };
}
const R = (window.__result = { total: 0, failed: [], });
async function scenario(name, fn) {
  window.__at = name; R.total++; 
  const from = window.__errs.length, bad = [];
  try { await Promise.race([fn(bad), new Promise((_, rej) => setTimeout(() => rej(new Error('シナリオが時間切れ')), 20000))]); await nap(); bad.push(...invariants()); }
  catch (e) { bad.push('例外: ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' / ')); }
  bad.push(...window.__errs.slice(from).map((s) => s.split('\n').slice(0, 3).join(' / ')));
  if (bad.length) R.failed.push({ name, bad: [...new Set(bad)].slice(0, 6) });
}
// ---- テスト用PDF
async function makePdf({ rot = 0, w = 595, h = 842, box = null, text = true, pages = 1, vertical = false } = {}) {
  const d = await PDFLib.PDFDocument.create(); const f = await d.embedFont(PDFLib.StandardFonts.Helvetica);
  for (let n = 0; n < pages; n++) {
    const p = d.addPage([w, h]);
    if (box) { p.setMediaBox(...box); p.setCropBox(...box); }
    const [ox, oy] = box ? box : [0, 0];
    if (text && !vertical) for (let i = 0; i < 8; i++) p.drawText('The quick brown fox jumps over the lazy dog.', { x: ox + 40, y: oy + Math.min(h, 842) - 80 - i * 22, size: 12, font: f });
    if (vertical) for (let c = 0; c < 3; c++) for (let i = 0; i < 12; i++) p.drawText('ABCDEFGHIJKL'[i], { x: ox + 300 - c * 30, y: oy + 700 - i * 14, size: 14, font: f });
    if (rot) p.setRotation(PDFLib.degrees(rot));
  }
  return new Uint8Array(await d.save());
}
