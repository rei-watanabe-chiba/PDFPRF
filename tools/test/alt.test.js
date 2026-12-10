// Alt を押している間（または「Alt固定」）だけ描く
const sample = bytesOf(SAMPLES.sample), blank = await makePdf({ text: false });
const A = { alt: true };
const count = () => S.annots.length;
const fresh = async (tool, doc = sample) => { await open(doc); if ($('#btnAlt').classList.contains('on')) $('#btnAlt').click(); P.setTool(tool); };
const spot = () => [pg(0).viewport.width * 0.35, pg(0).viewport.height * 0.6];
const kdown = (k, o = {}) => { const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }); (document.activeElement || document.body).dispatchEvent(e); return e.defaultPrevented; };
const kup = (k) => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true }));
const look = () => pg(0).svg.classList.contains('drawing');
for (const tool of ['freetext', 'callout', 'line', 'rect', 'ellipse', 'arrow', 'ink', 'highlight', 'underline', 'strike', 'note']) {
  await scenario('Altなしは描かない・Altで描く ' + tool, async (bad) => {
    await fresh(tool); const s = spot(), e = [s[0] + 120, s[1] + 40], n = count();
    ptr(0, s, e); await nap(); if (S.editor) key('Escape'); if (count() !== n) bad.push('Altなしで描かれた');
    ptr(0, s, e, A); await nap(); if (S.editor) { type('x'); key('Enter', { ctrlKey: true }); } await nap(); if (count() !== n + 1) bad.push(`Altで作成 ${n}→${count()}`);
    const m = count(); ptr(0, [s[0], s[1] + 90], [e[0], e[1] + 90], { alt: true, shift: true }); ptr(0, [s[0], s[1] + 90], [e[0], e[1] + 90], { alt: true, ctrl: true }); await nap(); if (count() !== m) bad.push('Alt+Shift/Ctrlで描かれた');
    $('#btnAlt').click(); ptr(0, [s[0], s[1] + 120], [e[0], e[1] + 120]); await nap(); if (S.editor) { type('y'); key('Enter', { ctrlKey: true }); } await nap(); if (count() !== m + 1) bad.push(`固定で作成 ${m}→${count()}`);
    const k = count(); ptr(0, [s[0], s[1] + 160], [e[0], e[1] + 160], A); await nap(); if (S.editor) key('Escape'); if (count() !== k) bad.push('固定中の Alt で描かれた');
    $('#btnAlt').click();
  });
}
await scenario('文字をAltでなぞる／文字のない所は範囲', async (bad) => {
  for (const tool of ['highlight', 'underline', 'strike']) {
    await fresh(tool); const n = count(); ptr(0, charPt(0, 2), charPt(0, 12), A); await nap(); if (count() !== n + 1) bad.push(tool + ' なぞり');
    const h = pg(0).viewport.height; ptr(0, [200, h * 0.7], [300, h * 0.7 + 30], A); await nap(); if (count() !== n + 2) bad.push(tool + ' 余白の範囲');
    await fresh(tool, blank); ptr(0, [100, 100], [220, 130], A); await nap(); if (count() !== 1) bad.push(tool + ' 文字なしPDF');
  }
});
await scenario('選択・校正途中の Alt クリック／ドラッグ', async (bad) => {
  for (const tool of ['select', 'proof']) {
    S.pItem = null; S.pMark = null; await fresh(tool); ptr(0, charPt(0, 4), charPt(0, 4), A); await nap(); if (S.annots.filter((a) => a.type === 'caret').length !== 1) bad.push(tool + ' 挿入'); if (S.editor) { type('ins'); key('Enter', { ctrlKey: true }); }
    S.pItem = null; S.pMark = null; await fresh(tool); ptr(0, charPt(0, 4), charPt(0, 12), A); await nap(); if (!S.annots.some((a) => a.type === 'strike')) bad.push(tool + ' 削除');
  }
});
await scenario('校正の組み合わせ（Alt固定）', async (bad) => {
  for (const place of ['std', 'leader']) for (const item of ['del', 'sym', 'edit', 'ins']) {
    await fresh('proof'); await level('place', place); await level('item', item); await level('mark', item === 'ins' ? 'vline' : 'line'); if (item === 'del' || item === 'sym') await press($('#symGrid button[data-sym]'));
    $('#btnAlt').click(); const n = count(); ptr(0, charPt(0, 4), item === 'ins' ? charPt(0, 4) : charPt(0, 12)); await nap(); if (S.editor) { type('abc'); key('Enter', { ctrlKey: true }); } await nap(); if (count() <= n) bad.push(`${place}/${item} 作られない`); $('#btnAlt').click();
  }
});
await scenario('待機状態で Alt を押す', async (bad) => {
  await fresh('select'); ptr(0, annPt(S.annots[0])); await nap(); if (!S.editor?.standby) bad.push('待機にならない');
  P.setTool('select'); ptr(0, annPt(S.annots[0])); await nap(); const prevented = kdown('Alt', { altKey: true }); if (!prevented) bad.push('Alt の既定動作（メニューへの移動）が止まらない'); kup('Alt');
});
await scenario('待機状態で Alt の見た目', async (bad) => {
  await fresh('rect'); ptr(0, spot(), [spot()[0] + 80, spot()[1] + 40], A); await nap();
  await fresh('freetext'); ptr(0, spot(), [spot()[0] + 150, spot()[1] + 20], A); await nap(); type('t'); key('Enter', { ctrlKey: true }); await nap(); ptr(0, annPt(S.annots.at(-1))); await nap(); if (!S.editor?.standby) bad.push('待機にならない');
  kdown('Alt', { altKey: true }); if (!look()) bad.push('Alt を押しても十字カーソルにならない'); kup('Alt'); if (look()) bad.push('Alt を離しても十字のまま');
});
await scenario('入力中に Alt を押す', async (bad) => {
  await fresh('freetext'); ptr(0, spot(), [spot()[0] + 150, spot()[1] + 20], A); await nap(); type('abc');
  if (!kdown('Alt', { altKey: true })) bad.push('入力中の Alt でメニューへ移る'); kup('Alt'); if (!S.editor) bad.push('入力が閉じる');
});
await scenario('Alt+ドラッグ後の書き出し', async (bad) => { await fresh('rect'); ptr(0, spot(), [spot()[0] + 80, spot()[1] + 40], A); await nap(); bad.push(...(await roundtrip()).bad); });
