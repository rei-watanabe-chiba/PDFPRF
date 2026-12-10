// レイヤー・グループ・複数ページ・ツールバー・フォーム・未書き出しの確認
const sample = bytesOf(SAMPLES.sample), form = bytesOf(SAMPLES.form), multi = await makePdf({ pages: 40 }), blank = await makePdf({ text: false });
const rects = async () => { P.setTool('rect'); draw(0, [200, 400], [260, 440]); await nap(); draw(0, [320, 400], [380, 440]); await nap(); P.setTool('select'); };
await scenario('レイヤー：追加・改名・色・非表示・移動・削除', async (bad) => {
  await open(sample); await rects();
  await press($('#btnAddLayer')); await nap(); const inp = document.activeElement; if (inp.tagName === 'INPUT') { inp.value = '第2<&">'; key('Enter'); } else bad.push('改名欄が出ない'); await nap();
  if (S.layers.length !== 2) bad.push('追加されない'); if (S.layers[1].name !== '第2<&">') bad.push('名前が違う ' + S.layers[1].name);
  P.setTool('rect'); draw(0, [200, 500], [260, 540]); await nap(); if (S.annots.at(-1).layer !== S.layers[1].id) bad.push('描画先でない');
  const dt = new DataTransfer(); const li = $$('#annotList li.item')[0]; li.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt })); const dest = $(`#annotList section[data-layer="${S.layers[1].id}"]`);
  dest.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); $(`#annotList section[data-layer="${S.layers[1].id}"]`).dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); await nap();
  const c = $$('#annotList .lcol')[1]; c.value = '#0000ff'; c.dispatchEvent(new Event('change')); await nap(); if (S.annots.some((a) => a.layer === S.layers[1].id && a.color !== '#0000ff')) bad.push('色が反映されない');
  bad.push(...(await roundtrip(false)).bad, ...(await roundtrip(true)).bad);
  await press($$('#annotList .eye')[1]); await nap(); bad.push(...(await roundtrip(false)).bad.map((m) => '非表示/OCGなし ' + m)); bad.push(...(await roundtrip(true)).bad.map((m) => '非表示/OCG ' + m));
  const { bytes } = await roundtrip(true); await open(bytes); if (S.layers.length !== 2) bad.push('レイヤーが復元されない ' + S.layers.length); else if (S.layers[1].visible !== false) bad.push('非表示が復元されない');
  await press($$('#annotList .del')[1]); await nap(); if (S.layers.length !== 1) bad.push('削除できない'); await press($('#annotList .del')); if (S.layers.length !== 1) bad.push('最後のレイヤーが消えた');
  key('z', { ctrlKey: true }); if (S.layers.length !== 2) bad.push('削除を戻せない');
});
await scenario('改名中に別操作', async (bad) => {
  await open(sample); await press($('#btnAddLayer')); await nap(); document.activeElement.value = ''; key('Enter'); await nap(); if (S.layers.some((l) => !l.name)) bad.push('空のレイヤー名');
  await press($('#btnAddLayer')); await nap(); document.activeElement.value = '校正'; key('Enter'); await nap(); if (new Set(S.layers.map((l) => l.name)).size !== S.layers.length) bad.push('同じ名前のレイヤーができる ' + S.layers.map((l) => l.name));
  P.setTool('rect'); draw(0, [200, 500], [260, 540]); await nap(); const { bytes } = await roundtrip(); const n = S.layers.filter((l) => S.annots.some((a) => a.layer === l.id)).length; await open(bytes);
});
await scenario('グループ化・解除・移動・削除', async (bad) => {
  await open(sample); await rects(); const [a, b] = S.annots.slice(-2); ptr(0, annPt(a)); await nap(); ptr(0, annPt(b), annPt(b), { ctrl: true }); await nap();
  if (!await press($('#btnGroup'))) bad.push('グループ化ボタンがない'); await nap(); if (!a.gid || a.gid !== S.annots.at(-1).gid) bad.push('グループにならない');
  bad.push(...(await roundtrip()).bad); const q = annPt(S.annots.at(-1)); ptr(0, q, [q[0], q[1] + 40]); await nap(); await press($('#btnUngroup')); await nap(); key('z', { ctrlKey: true }); key('Delete'); await nap();
});
await scenario('複数ページ：描画・サムネイル・一覧・倍率', async (bad) => {
  await open(multi); P.setTool('rect'); draw(0, [100, 100], [200, 160]); await nap(); draw(39, [100, 100], [200, 160]); await nap(); if (S.annots.at(-1).page !== 39) bad.push('40ページ目に描けない');
  await press($('#rtabs button[data-t="pages"]')); await nap(500); const th = $$('#thumbs > *'); if (th.length !== 40) bad.push('サムネイル数 ' + th.length); await press(th[39]); await nap(300); if ($('#viewer').scrollTop < 100) bad.push('ページへ移動しない');
  await press($('#rtabs button[data-t="layer"]')); for (const li of $$('#annotList li.pghead')) await press(li); await nap();
  for (const z of ['0.5', '3', '1']) { const s = $('#zoomSelect'); s.value = z; s.dispatchEvent(new Event('change', { bubbles: true })); await nap(600); }
  for (let i = 0; i < 12; i++) await press($('#btnZoomIn')); await nap(500); for (let i = 0; i < 20; i++) await press($('#btnZoomOut')); await nap(500); key('0', { ctrlKey: true }); await nap(300);
  $('#viewer').dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: -100, bubbles: true, cancelable: true })); await nap(500); bad.push(...(await roundtrip()).bad);
  await open(sample); if ($$('#thumbs > *').length !== 3) bad.push('サムネイルが更新されない');
});
await scenario('ツールバー全ボタン・左パネル全ボタン', async (bad) => {
  await open(sample); for (const g of ['pan', 'proof', 'anno', 'sel']) { const b = $(`button.tb[data-g="${g}"]`); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 })); window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0 })); await nap(); }
  P.setTool('freetext'); for (const k of ['text', 'shape', 'marker', 'line', 'note']) { await press($(`#segAnno button[data-v="${k}"]`)); for (const b of ['#segTextForm', '#segShape', '#segLineKind']) for (const x of $$(b + ' button')) if (x.offsetParent) await press(x); await nap(); }
  P.setTool('proof'); await level('place', 'std'); await level('item', 'sym'); await level('mark', 'line'); for (const t of $$('#symGrid button[data-k]').map((x) => x.dataset.k)) { await press($(`#symGrid button[data-k="${t}"]`)); for (const s of $$('#symGrid button[data-sym]').map((x) => x.dataset.sym)) await press($(`#symGrid button[data-sym="${s}"]`)); }
  await press($('#symGrid button[data-k="my"]')); await press($('#btnAddMySym')); await nap(); await press($('#btnFreeSym')); await nap(); for (const d of $$('#symGrid button.del')) await press($('#symGrid button.del'));
  for (const v of ['0', '1', '1000', 'abc', '']) for (const id of ['#insLineH', '#fixSymH']) { const o = $(id); o.value = v; o.dispatchEvent(new Event('change', { bubbles: true })); }
  await press($('#btnExport')); await nap(); await press($('#btnExportCancel')); await press($('#btnExport')); await nap(); await press($('#btnDoExport')); await nap(800);
  await press($('#btnOpen')); if (!fileClicks) bad.push('開くが反応しない'); key('s', { ctrlKey: true }); await nap(500); key('o', { ctrlKey: true });
});
await scenario('空のページの Alt 操作', async (bad) => {
  await open(blank); ptr(0, [200, 200], [200, 200], { alt: true }); await nap(); if (S.editor) { type('a'); key('Enter', { ctrlKey: true }); } P.setTool('select'); ptr(0, [250, 300], [350, 305], { alt: true }); await nap(); if (S.editor) { key('Escape'); } bad.push(...(await roundtrip()).bad);
});
await scenario('本文のコピー', async (bad) => { await open(sample); let got = ''; navigator.clipboard.writeText = async (t) => { got = t; }; const exec = document.execCommand; document.execCommand = () => { got = got || 'exec'; return true; }; ptr(0, charPt(0, 0), charPt(0, 20)); await nap(); key('c', { ctrlKey: true }); await nap(); document.execCommand = exec; if (!got) bad.push('コピーされない'); });
await scenario('極端な操作：ページ外・巨大・微小ドラッグ', async (bad) => {
  await open(sample); const w = pg(0).viewport.width, h = pg(0).viewport.height;
  for (const t of ['freetext', 'callout', 'rect', 'ellipse', 'line', 'arrow', 'ink', 'highlight', 'underline', 'strike', 'note']) { P.setTool(t); draw(0, [w - 5, h - 5], [w + 300, h + 300]); await nap(); if (S.editor) { type('端'); key('Enter', { ctrlKey: true }); } draw(0, [10, 10], [11, 10]); await nap(); if (S.editor) key('Escape'); ptr(0, [-50, -50], [3 * w, 3 * h], { alt: true }); await nap(); if (S.editor) key('Escape'); }
  bad.push(...(await roundtrip()).bad);
});
await scenario('長文・特殊文字・作成者名', async (bad) => {
  const au = $('.authorInput'); au.value = '担当(<&>\\)😀'; au.dispatchEvent(new Event('input', { bubbles: true })); au.dispatchEvent(new Event('change', { bubbles: true }));
  await open(sample); const texts = ['あ'.repeat(3000), '(括弧)\\逆斜線)', '𠮷野家 👨‍👩‍👧', '\n\n先頭改行', '   ', '<script>alert(1)</script>', 'a\tb\r\nc'];
  let y = 100; for (const t of texts) { P.setTool('freetext'); draw(0, [100, y], [300, y + 20]); await nap(); if (S.editor) { type(t); key('Enter', { ctrlKey: true }); } y += 90; await nap(); }
  const rt = await roundtrip(); bad.push(...rt.bad); const r = await P.importPdf(rt.bytes); const x = r.annots.find((a) => a.text?.includes('括弧')); if (x && S.annots.at(-1).author !== x.author) bad.push(`作成者が変わる ${S.annots.at(-1).author}→${x.author}`); au.value = ''; au.dispatchEvent(new Event('input', { bubbles: true })); au.dispatchEvent(new Event('change', { bubbles: true }));
});
await scenario('フォーム：入力→書き出し→再読込', async (bad) => {
  await open(form); await nap(800); const els = $$('#pages input, #pages textarea, #pages select').filter((e) => !e.classList.contains('editor')); R.formControls = els.map((e) => e.tagName + ':' + e.type);
  if (!els.length) return bad.push('入力欄が出ない');
  for (const e of els) { if (e.type === 'checkbox' || e.type === 'radio') e.click(); else if (e.tagName === 'SELECT') { e.selectedIndex = e.options.length - 1; e.dispatchEvent(new Event('change', { bubbles: true })); } else { e.focus(); e.value = '日本語<test>'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); e.blur(); } await nap(); }
  const read = () => $$('#pages input, #pages textarea, #pages select').map((e) => (e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value));
  const before = JSON.stringify(read()); const { bytes } = await P.exportPdf(S.baseBytes, S.annots, S.layers, { fields: S.fields }); await open(bytes); await nap(800); if (JSON.stringify(read()) !== before) bad.push(`値が変わる ${before} → ${JSON.stringify(read())}`);
 
});
await scenario('フォームだけ変更して別のPDFを開くときの確認', async (bad) => {
  await open(form); await nap(800); const e = $$('#pages input[type="text"], #pages textarea').find((x) => !x.classList.contains('editor')); e.focus(); e.value = 'abc'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); e.blur(); await nap();
  let asked = false; window.confirm = () => { asked = true; return false; }; const ev = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(ev); await P.openBytes(sample.slice(), 'n.pdf'); await nap(300); window.confirm = () => true;
  if (!asked) bad.push('フォームの入力だけでは、開き直しの確認が出ず入力が失われる'); if (!ev.defaultPrevented) bad.push('フォームの入力だけでは、閉じるときの確認も出ない');
});
await scenario('削除だけ・全削除後の確認', async (bad) => {
  await open(sample); P.setTool('rect'); draw(0, [200, 400], [260, 440]); const { bytes } = await roundtrip(); await open(bytes); P.setTool('select'); for (const a of [...S.annots]) { S.lastDown = null; key('Escape'); key('Escape'); P.setTool('select'); await nap(450); ptr(0, annPt(a)); await nap(); key('Delete'); await nap(); }
  if (S.annots.length) return bad.push('全削除できない ' + S.annots.map((a) => a.type));
  let asked = false; window.confirm = () => { asked = true; return false; }; await P.openBytes(sample.slice(), 'n.pdf'); await nap(300); window.confirm = () => true; if (!asked) bad.push('注釈を全部削除した状態（未書き出し）は、確認なしで破棄される');
});
