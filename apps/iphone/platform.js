// iPhone 用の端末固有の処理（共通コアは packages/core/app.js。startApp に渡して使う）
// 縦：下の操作バー＋下から出るシート／横：左レール＋左右に開くパネル。画面の形は style.css（body.phone）。
let api, S, $, TOOL_NAME, localPt, onDown, onUp, hitAnnot, clickSelect, setZoom, restore, drawAll, renderProps, setTool, setAltLatch, syncMode, proofTool, isSelTool, markSelection, markType, altDelete, copySelection;
// ---------------------------------------------------------------- スマホ（タッチ）
// 縦：下の操作バー＋下から出るシート／横：左レール＋左右に開くパネル。
// 1本指＝スクロール、2本指＝拡大縮小、描くモード（「Alt固定」ボタン）のときだけ1本指で描く。
// 長押し＝文字の選択（離すと「マーカー・取消線・トル」のバー）。描くモードでの長押し＝その間だけ選択（Alt を押すのと同じ）
const isLand = () => matchMedia('(orientation: landscape)').matches;
function openSheet(which, on = true) {
  const b = document.body.classList;
  if (on && !isLand()) b.remove('sheet-left', 'sheet-right'); // 縦は1枚だけ（横は左右同時に開ける）
  b.toggle('sheet-' + which, on);
}
const sheetOpen = (which) => document.body.classList.contains('sheet-' + which);
// 下の操作バーの校正・注記：選ぶと描くモードに入ってシートを開く。選んでいるものをもう一度押すとシートの開閉
function phoneToolTap(g, curG) {
  if (g.id === curG) { openSheet('left', !sheetOpen('left')); return; }
  setTool(g.tool()); setAltLatch(true); openSheet('left');
}
function hideSelBar() { const b = $('#selBar'); if (b) b.hidden = true; }
// 長押しで選んだ文字に、1タップで指示を付ける
function showSelBar(x, y) {
  const sel = S.textSel; if (!sel) return;
  let bar = $('#selBar');
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'selBar';
    bar.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); });
    bar.addEventListener('click', (e) => {
      const k = e.target.closest('button')?.dataset.k, sel = S.textSel;
      if (!k) return;
      hideSelBar();
      if (!sel) return;
      const p = S.pages[sel.page];
      if (k === 'copy') { copySelection(); return; }
      S.textSel = null;
      if (k === 'torn') altDelete(p, sel); else markSelection(markType(k), p, sel, null);
    });
    document.body.append(bar);
  }
  bar.innerHTML = '<button data-k="highlight">マーカー</button><button data-k="strike">取消線</button><button data-k="torn">トル</button><button data-k="copy">コピー</button>';
  bar.hidden = false;
  const w = bar.offsetWidth || 240;
  bar.style.left = Math.max(6, Math.min(innerWidth - w - 6, x - w / 2)) + 'px';
  bar.style.top = Math.max(50, y - 70) + 'px';
}
function initPhone() {
  const body = document.body, v = $('#viewer');
  body.classList.add('phone');
  api.setHitTol(20);
  const sub = document.createElement('small'); sub.id = 'btnAltSub'; $('#btnAlt').append(sub); // 使っているツール名
  document.addEventListener('gesturestart', (e) => e.preventDefault()); // Safari 全体のピンチ拡大を止める
  // 上のバーへ：元に戻す・やり直し（開く・書き出し・全体表示は下の「ファイル」のメニューから）
  const top = $('#topbar');
  for (const id of ['#btnUndo', '#btnRedo']) top.append($(id));
  // 操作バー：レイヤー（右パネル）と、選択／描くの切り替え（中央）
  const tb = $('#toolbox');
  tb.insertBefore($('#btnAlt'), $('#toolGroups').nextSibling);
  const bl = document.createElement('button');
  bl.id = 'btnLayers'; bl.className = 'tb'; bl.setAttribute('aria-label', 'レイヤー');
  bl.innerHTML = '<svg viewBox="0 0 20 20"><path d="M10 3l7 3.5-7 3.5-7-3.5zM3 10l7 3.5 7-3.5M3 13.5L10 17l7-3.5"/></svg><span class="tl">レイヤー</span>';
  bl.onclick = () => { $('#rtabs button[data-t="layer"]').click(); openSheet('right', !sheetOpen('right')); };
  $('#btnAlt').after(bl);
  // ファイル：開く・書き出し・表示の合わせ方
  const bf = document.createElement('button');
  bf.id = 'btnFile'; bf.className = 'tb'; bf.setAttribute('aria-label', 'ファイル');
  bf.innerHTML = '<svg viewBox="0 0 20 20"><path d="M4 3.5h7l4.5 4.5v8.5H4z"/><path d="M11 3.5V8h4.5"/></svg><span class="tl">ファイル</span>';
  const menu = document.createElement('div');
  menu.id = 'fileMenu'; menu.hidden = true;
  menu.innerHTML = '<button data-k="open">PDFを開く</button><button data-k="export">注釈付きPDFを書き出す</button><button data-k="fitw">ページの幅に合わせる</button><button data-k="fitp">ページ全体を表示</button>';
  const closeMenu = () => { menu.hidden = true; bf.classList.remove('on'); };
  bf.onclick = (e) => {
    e.stopPropagation();
    if (!menu.hidden) return closeMenu();
    const has = !$('#btnFit').disabled; // PDFを開いているか
    menu.querySelector('[data-k=export]').disabled = $('#btnExport').disabled;
    menu.querySelector('[data-k=fitw]').disabled = !has; menu.querySelector('[data-k=fitp]').disabled = !has;
    menu.hidden = false; bf.classList.add('on');
  };
  menu.addEventListener('click', (e) => {
    const k = e.target.closest('button')?.dataset.k;
    if (!k) return;
    closeMenu();
    if (k === 'open') $('#btnOpen').click();
    else if (k === 'export') $('#btnExport').click();
    else if (k === 'fitw') { fitMode = true; fitWidth(true); }
    else if (k === 'fitp') $('#btnFit').click();
  });
  document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !e.target.closest('#fileMenu, #btnFile')) closeMenu(); }, true);
  bl.after(bf);
  document.body.append(menu);
  // シートを閉じる
  for (const [id, which] of [['#left', 'left'], ['#right', 'right']]) {
    const g = document.createElement('div'); g.className = 'sheet-grab';
    g.innerHTML = '<i></i><button type="button">閉じる ✕</button>';
    g.querySelector('button').onclick = () => openSheet(which, false);
    $(id).prepend(g);
  }
  syncMode();
  // 画面の幅が変わったら（横持ち・パネルの開閉）、ページの幅を合わせ直す
  let fitTimer = 0;
  new ResizeObserver(() => { if (fitMode && S.pages.length) { clearTimeout(fitTimer); fitTimer = setTimeout(() => fitWidth(true), 120); } }).observe(v);
  $('#btnFit').addEventListener('click', () => { fitMode = false; });

  // ---- 指の操作
  const ptrs = new Map();
  let mode = 'none', st = null, press = 0, inertiaRaf = 0, pinchRaf = 0;
  const stop = (e) => { e.stopPropagation(); e.stopImmediatePropagation(); };
  const pageOf = (e) => S.pages.find((p) => p.svg && p.svg === e.target.closest?.('svg.overlay'));
  const two = () => { const [a, b] = [...ptrs.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  const stopInertia = () => { cancelAnimationFrame(inertiaRaf); inertiaRaf = 0; };
  // 描きかけ・動かしかけの操作をなかったことにする（2本目の指が付いたとき・長押しで選択に切り替えるとき）
  function cancelDrag() {
    const d = S.drag, n = st?.undoLen;
    S.drag = null; S.textSel = null;
    if (n != null) while (S.undo.length > n) { restore(S.undo, S.redo); S.redo.pop(); }
    if (d?.orig && d.a) Object.assign(d.a, d.orig);
    drawAll(); renderProps();
  }
  function startPinch() {
    clearTimeout(press); stopInertia(); fitMode = false;
    if (mode === 'pass' || mode === 'handed') cancelDrag();
    const t = two();
    mode = 'pinch'; st = { d0: t.d || 1, z0: S.zoom, cx: t.x, cy: t.y };
  }
  v.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    hideSelBar();
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size >= 2) { startPinch(); return stop(e); }
    stopInertia();
    const p = pageOf(e);
    st = { undoLen: S.undo.length, x0: e.clientX, y0: e.clientY, moved: false, e0: e, p };
    // 入力中・ページの外：ふだんどおり
    if (!p || S.editor) { mode = 'pass'; return; }
    const pt = localPt(e, p);
    if (S.altLatch) { // 描くモード：1本指で描く。押したまま動かさなければ、その間だけ選択（既存の注釈を長押し）
      mode = 'pass';
      press = setTimeout(() => {
        if (mode !== 'pass' || st.moved) return;
        const a = hitAnnot(p, pt);
        if (!a) return;
        cancelDrag(); mode = 'ignore';
        clickSelect(a.id, true, false); openSheet('left');
      }, 450);
      return;
    }
    // 選択モード：選択中の注釈・ハンドルは、そのまま動かす／変形する
    const hit = hitAnnot(p, pt);
    if (e.target.closest('[data-handle]') || (hit && hit.id === S.selected)) { mode = 'pass'; return; }
    // それ以外：1本指でスクロール。動かさず押し続けたら長押し（文字の選択）
    mode = 'pan';
    Object.assign(st, { sx: v.scrollLeft, sy: v.scrollTop, vx: 0, vy: 0, lt: performance.now(), lx: e.clientX, ly: e.clientY });
    press = setTimeout(() => { if (mode === 'pan' && !st.moved) { mode = 'handed'; onDown(st.e0, p); } }, 420);
    stop(e);
  }, true);
  v.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' || !ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (mode === 'pinch') {
      if (ptrs.size >= 2 && !pinchRaf) pinchRaf = requestAnimationFrame(() => {
        pinchRaf = 0;
        if (mode !== 'pinch' || ptrs.size < 2) return;
        const t = two();
        v.scrollLeft -= t.x - st.cx; v.scrollTop -= t.y - st.cy; // 2本指の動き＝スクロール
        st.cx = t.x; st.cy = t.y;
        setZoom(st.z0 * t.d / st.d0, { clientX: t.x, clientY: t.y }); // 指の間隔＝拡大縮小
      });
      return stop(e);
    }
    if (mode === 'ignore') return stop(e);
    const moved = Math.hypot(e.clientX - st.x0, e.clientY - st.y0) > 10;
    if (mode === 'pass') { if (moved) st.moved = true; return; }
    if (mode === 'pan') {
      if (moved) { st.moved = true; clearTimeout(press); }
      if (st.moved) {
        v.scrollLeft = st.sx - (e.clientX - st.x0); v.scrollTop = st.sy - (e.clientY - st.y0);
        const now = performance.now(), dt = Math.max(1, now - st.lt);
        st.vx = 0.8 * ((e.clientX - st.lx) / dt) + 0.2 * st.vx; st.vy = 0.8 * ((e.clientY - st.ly) / dt) + 0.2 * st.vy;
        st.lt = now; st.lx = e.clientX; st.ly = e.clientY;
      }
      return stop(e);
    }
  }, true);
  const end = (e) => {
    if (e.pointerType !== 'touch' || !ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId); clearTimeout(press);
    if (mode === 'pinch' || mode === 'ignore') { mode = ptrs.size ? 'ignore' : 'none'; return stop(e); }
    const m = mode; mode = 'none';
    if (m === 'pan') {
      stop(e);
      if (!st.moved && e.type === 'pointerup') { // タップ：注釈を選ぶ／選択を外す
        onDown(st.e0, st.p); onUp();
        if (S.selected && !S.textSel) openSheet('left');
      } else if (st.moved && performance.now() - st.lt < 80) { // 指を離した勢いで少し流す
        let vx = st.vx * 16, vy = st.vy * 16;
        const step = () => {
          vx *= 0.95; vy *= 0.95;
          if (Math.hypot(vx, vy) < 0.3) { inertiaRaf = 0; return; }
          v.scrollLeft -= vx; v.scrollTop -= vy;
          inertiaRaf = requestAnimationFrame(step);
        };
        inertiaRaf = requestAnimationFrame(step);
      }
    } else if (m === 'handed') {
      setTimeout(() => { if (S.textSel) showSelBar(e.clientX, e.clientY); }, 0); // 文字の選択が終わったら指示のバー
    }
  };
  v.addEventListener('pointerup', end, true);
  v.addEventListener('pointercancel', end, true);
  // 文字入力でキーボードが出たら、その分だけ画面を縮める
  if (window.visualViewport) {
    const fit = () => document.documentElement.style.setProperty('--vvh', visualViewport.height + 'px');
    visualViewport.addEventListener('resize', fit); fit();
  }
}

// ページの幅が画面に収まる倍率にする。fitMode の間は、画面の幅が変わる（横持ち・パネルの開閉）たびに合わせ直す。
// ピンチ・「全体表示」で倍率を変えたら fitMode を切る
let fitMode = true;
function fitWidth(keepPos = false) {
  const v = $('#viewer'), p = S.pages[0];
  if (!p) return;
  const ratio = v.scrollHeight ? v.scrollTop / v.scrollHeight : 0;
  const base = p.page.getViewport({ scale: 96 / 72 });
  const side = parseFloat(getComputedStyle($('#pages')).paddingLeft);
  setZoom(Math.floor((v.clientWidth - side * 2) / base.width * 100) / 100);
  v.scrollLeft = 0;
  v.scrollTop = keepPos ? ratio * v.scrollHeight : 0;
}

export default {
  showGroup: (g) => g.id !== 'sel' && g.id !== 'pan', // 選択・手のひらは、操作バーの「選択／描く」とスクロールに任せる
  reorder: false,
  toolTap: (g, curG) => { phoneToolTap(g, curG); return true; },
  syncMode: (m) => {
    $('#btnAltText').textContent = S.altLatch ? '描く' : '選択';
    const sub = $('#btnAltSub');
    if (sub) sub.textContent = S.altLatch ? (TOOL_NAME[S.tool] || m.name) : 'スクロール';
  },
  beforeAltToggle: () => { if (!S.altLatch && (isSelTool(S.tool) || S.tool === 'pan')) { setTool(proofTool()); openSheet('left'); } }, // 描くツールが未選択なら校正から
  onOpened: () => { fitMode = true; fitWidth(); }, // ページの幅を画面に合わせて開く
  setup: (a) => {
    api = a;
    ({ S, $, TOOL_NAME, localPt, onDown, onUp, hitAnnot, clickSelect, setZoom, restore, drawAll, renderProps, setTool, setAltLatch, syncMode, proofTool, isSelTool, markSelection, markType, altDelete, copySelection } = a);
  },
  init: () => initPhone(),
};
