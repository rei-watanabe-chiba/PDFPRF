// 指示の作り替え・スタイル・入力中の割り込み・壊れたファイル
const sample = bytesOf(SAMPLES.sample), form = bytesOf(SAMPLES.form), blank = await makePdf({ text: false }), multi = await makePdf({ pages: 40 });
const make = async (item, place = 'std', mark) => {
  await open(sample); P.setTool('proof'); await level('place', place); await level('item', item); await level('mark', mark || (item === 'ins' ? 'vline' : 'line'));
  if (item === 'del' || item === 'sym') await press(symBtn(item));
  draw(0, charPt(0, 4), item === 'ins' ? charPt(0, 4) : charPt(0, 9)); await nap();
  if (S.editor) { type('abc'); key('Enter', { ctrlKey: true }); } await nap();
};
const target = (which) => which === 'mark' ? S.annots.find((a) => a.type === 'strike' || a.type === 'caret') || S.annots.find((a) => a.type !== 'freetext' && a.link) : S.annots.filter((a) => ['freetext', 'callout', 'symbol'].includes(a.type) && a.text !== 'test').pop();
const pick = async (which) => { P.setTool('select'); key('Escape'); const a = target(which); if (!a) return null; ptr(0, annPt(a)); await nap(); return a; };
// 指示の作り替え：全組み合わせ（印・文字のどちらを選んでも）
for (const [fi, from] of ['del', 'sym', 'edit', 'ins'].entries()) for (const [pi, place] of ['std', 'leader'].entries()) for (const [wi, which] of ['mark', 'note'].entries()) {
  if (!half(fi, pi, wi)) continue;
  await scenario(`作り替え ${from}/${place}/${which}`, async (bad) => {
    await make(from, place);
    if (!(await pick(which))) return bad.push('対象がない');
    const seq = [['item', 'del'], ['item', 'sym'], ['item', 'edit'], ['item', 'ins'], ['mark', 'none'], ['mark', 'vline'], ['side', 'up'], ['item', 'del'], ['mark', 'diag'], ['mark', 'box'], ['mark', 'line'], ['place', place === 'std' ? 'leader' : 'std'], ['item', 'ins'], ['place', place], ['item', from], ['side', 'down']];
    for (const [lv, v] of seq) {
      await level(lv, v); await nap(10);
      if ((lv === 'item' && v === 'ins') || lv === 'item') { if (v === 'del' || v === 'sym') await press(symBtn(v)); if (!S.pMark) await level('mark', v === 'ins' ? 'vline' : 'line'); if (v === 'del' || v === 'sym') await press(symBtn(v)); }
      await nap(10);
      const iv = invariants(); if (iv.length) { bad.push(`${lv}=${v}: ${iv.join()}`); break; }
      if (S.annots.length > 4) { bad.push(`${lv}=${v}: 注釈が増える(${S.annots.map((a) => a.type)})`); break; }
    }
    key('Escape'); key('Escape'); key('Escape'); await nap();
    bad.push(...(await roundtrip()).bad);
    for (let i = 0; i < 60 && S.undo.length; i++) key('z', { ctrlKey: true });
    if (S.annots.length !== 1) bad.push('戻しきって元の1件にならない ' + S.annots.length);
    for (let i = 0; i < 60 && S.redo.length; i++) key('y', { ctrlKey: true });
  });
}
// スタイル：全ボタン×印／文字
for (const [fi, from] of ['del', 'sym', 'edit', 'ins'].entries()) for (const [pi, place] of ['std', 'leader'].entries()) for (const [wi, which] of ['mark', 'note'].entries()) for (const [mi, mark] of (from === 'ins' ? ['vline'] : ['line', 'box']).entries()) {
  if (!half(fi, pi, wi + mi)) continue;
  await scenario(`スタイル ${from}/${place}/${which}/${mark}`, async (bad) => {
    await make(from, place, mark);
    if (!(await pick(which))) return bad.push('対象がない');
    for (const sel of ['#stSize button', '#stFontFamily button', '#stBox button', '#stWidth button', '#stDash button', '#palColor button[data-c]']) {
      const n = $$(sel).length;
      for (let i = 0; i < n; i++) { const b = $$(sel)[i]; if (b && !b.closest('.off')) await press(b); await nap(5); const iv = invariants(); if (iv.length) bad.push(sel + i + ' ' + iv.join()); }
    }
    for (const v of ['0', '55', '999', '', '-5']) { const o = $('#stOpacity'); o.value = v; o.dispatchEvent(new Event('input', { bubbles: true })); o.dispatchEvent(new Event('change', { bubbles: true })); await nap(5); }
    if (S.annots.some((a) => a.opacity != null && !(a.opacity >= 0.1 && a.opacity <= 1))) bad.push('不透明度が範囲外');
    key('Escape'); key('Escape'); await nap();
    bad.push(...(await roundtrip()).bad);
    await pick(which); await press($('#stReset')); await nap();
    bad.push(...(await roundtrip()).bad);
  });
}
// 入力中の割り込み
const interrupts = {
  'ツール切替(選択)': () => P.setTool('select'), 'ツール切替(手のひら)': () => P.setTool('pan'), 'ツール切替(矩形)': () => P.setTool('rect'), '元に戻す': () => key('z', { ctrlKey: true }), 'やり直し': () => key('y', { ctrlKey: true }),
  '書き出し(Ctrl+S)': () => key('s', { ctrlKey: true }), 'Esc': () => key('Escape'), 'Delete': () => key('Delete'), '拡大': () => key('+', { ctrlKey: true }), '倍率変更': () => { const z = $('#zoomSelect'); z.value = '2'; z.dispatchEvent(new Event('change', { bubbles: true })); },
  '別の場所クリック': () => ptr(0, [500, 600]), 'ページタブ': () => press($('#rtabs button[data-t="pages"]')), 'レイヤー非表示': () => press($('#annotList .eye')), 'レイヤー追加': () => press($('#btnAddLayer')), '別のPDFを開く': () => open(blank), '色変更': () => { const c = $('#annotList .lcol'); c.value = '#00aa00'; c.dispatchEvent(new Event('change')); }, '一覧の行クリック': () => press($('#annotList li.item')),
};
for (const [ni, [nm, fn]] of Object.entries(interrupts).entries()) for (const [mi, mode] of ['新規', '既存', '待機', '左パネル', '付箋'].entries()) {
  if (!half(ni, mi)) continue;
  await scenario(`入力中の割り込み ${mode} → ${nm}`, async (bad) => {
    if (mode === '付箋') { await open(sample); P.setTool('note'); draw(0, [300, 500]); await nap(); type('付箋の中身'); }
    else if (mode === '新規') { await open(sample); P.setTool('freetext'); draw(0, [300, 500], [450, 520]); await nap(); type('新規入力'); }
    else {
      await make('ins'); const a = await pick('note');
      if (mode === '既存') { ptr(0, annPt(a)); await nap(); type('追記'); }
      if (mode === '左パネル') { const nt = $('#nextText'); nt.focus(); nt.value = 'パネル入力'; nt.dispatchEvent(new Event('input', { bubbles: true })); }
    }
    await fn(); await nap(80);
    key('Escape'); key('Escape'); await nap(50);
    bad.push(...invariants());
    bad.push(...(await roundtrip()).bad);
    key('z', { ctrlKey: true }); key('y', { ctrlKey: true });
  });
}
// 文字選択やグループ選択を持ったまま別のPDFを開く
await scenario('本文を選択したまま別PDF→マーカー', async (bad) => {
  await open(sample); ptr(0, charPt(0, 2), charPt(0, 12)); await nap(); if (!S.textSel) bad.push('本文が選択できない');
  await open(blank); if (S.textSel) bad.push('前のPDFの本文選択が残る'); P.setTool('highlight'); await nap(); if (S.annots.length) bad.push('開き直した直後にマーカーが勝手に付く ' + S.annots.length);
});
await scenario('複数選択のまま別PDF', async (bad) => {
  await make('ins'); P.setTool('select'); for (const a of S.annots) ptr(0, annPt(a), annPt(a), { ctrl: true }); await nap(); const had = S.picks.size; await open(blank); if (S.picks.size) bad.push(`前のPDFの複数選択が残る ${had}→${S.picks.size}`);
});
await scenario('折りたたみ・描画先を持ったまま別PDF', async (bad) => {
  await open(sample); await press($('#btnAddLayer')); await nap(); key('Enter'); await press($('#annotList .tw')); await open(blank); P.setTool('rect'); draw(0, [100, 100], [200, 200]); await nap(); if (S.annots.length !== 1) bad.push('描けない');
});
// 壊れた入力
for (const [nm, bytes] of Object.entries({ 空: new Uint8Array(0), テキスト: new TextEncoder().encode('hello'), 途中で切れ: sample.slice(0, 200), ヘッダのみ: new TextEncoder().encode('%PDF-1.7\n%%EOF') })) {
  await scenario('壊れたファイル ' + nm, async (bad) => {
    await open(sample); const e0 = window.__errs.length; await P.openBytes(bytes, 'x.pdf'); await nap(300);
    window.__errs.splice(e0); // 読み込み失敗の console.error は想定内
    if (!S.annots.length || !pg(0)) bad.push('開いていたPDFが失われる');
    P.setTool('rect'); draw(0, [300, 500], [380, 560]); await nap(); bad.push(...(await roundtrip()).bad);
  });
}
