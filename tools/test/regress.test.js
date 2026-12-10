// 過去に見つかった不具合が戻っていないか
const sample = bytesOf(SAMPLES.sample), form = bytesOf(SAMPLES.form);
const plain = await makePdf({}), blank = await makePdf({ text: false });
const last = () => S.annots.at(-1);
const addRect = () => { P.setTool('rect'); draw(0, [200, 500], [260, 540]); };

for (const [tool, dy] of [['highlight', 200], ['strike', 200], ['underline', 22]]) {
  await scenario(`複数行の${tool}を1行分・余白へ動かしても、古い位置が残らない`, async (bad) => {
    await open(plain); P.setTool(tool); draw(0, charPt(0, 3), charPt(0, 60)); await nap();
    const a = last(), before = JSON.stringify([a.rect, a.quads]);
    P.setTool('select');
    const q = pg(0).viewport.convertToViewportRectangle(a.quads[0]), m = [(q[0] + q[2]) / 2, tool === 'underline' ? Math.max(q[1], q[3]) - 1 : (q[1] + q[3]) / 2];
    ptr(0, m); await nap(); ptr(0, m, [m[0] + 60, m[1] + dy]); await nap();
    if (JSON.stringify([a.rect, a.quads]) === before) bad.push('動いていない');
    bad.push(...(await roundtrip()).bad);
    key('Escape'); key('z', { ctrlKey: true }); await nap();
    if (JSON.stringify([last().rect, last().quads]) !== before) bad.push('戻すで元の位置に戻らない');
  });
}
for (const [name, doc] of [['別の文章PDF', plain], ['文字のないPDF', blank]]) {
  await scenario(`本文を選択したまま${name}を開く`, async (bad) => {
    await open(sample); P.setTool('select'); ptr(0, charPt(0, 2), charPt(0, 40)); await nap();
    if (!S.textSel) bad.push('本文が選択できない');
    await open(doc); P.setTool('highlight'); await nap();
    if (S.textSel || S.annots.length) bad.push(`前の選択が残る（注釈 ${S.annots.length}件）`);
  });
}

// 未書き出しの確認。開き直しと閉じるときの両方で、確認が出るかどうかを返す
async function asks() {
  let asked = false; window.confirm = () => { asked = true; return false; };
  const ev = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(ev);
  await P.openBytes(plain.slice(), 'n.pdf'); await nap(200);
  window.confirm = () => true;
  if (asked !== ev.defaultPrevented) throw new Error(`開き直し ${asked} と閉じる ${ev.defaultPrevented} の確認が食い違う`);
  return asked;
}
await scenario('開いただけ・選んだだけでは確認しない', async (bad) => {
  await open(sample); if (await asks()) bad.push('開いただけで確認が出る');
  await open(sample); P.setTool('select'); ptr(0, annPt(S.annots[0])); await nap(); key('Escape'); key('Escape');
  if (await asks()) bad.push('注釈を選んだだけで確認が出る');
});
await scenario('追加して元に戻したら確認しない／追加したら確認する', async (bad) => {
  await open(sample); addRect(); await nap(); if (!P.hasUnsaved()) bad.push('追加が未書き出しにならない');
  key('z', { ctrlKey: true }); await nap(); if (await asks()) bad.push('戻したのに確認が出る');
  await open(sample); addRect(); await nap(); if (!(await asks())) bad.push('追加したのに確認が出ない');
});
await scenario('注釈を全部削除した状態で確認する', async (bad) => {
  await open(sample); P.setTool('select'); ptr(0, annPt(S.annots[0])); await nap(); key('Delete'); await nap();
  if (S.annots.length) bad.push('削除できない'); if (!(await asks())) bad.push('確認が出ない');
});
await scenario('フォームに入力しただけで確認する', async (bad) => {
  await open(form); await nap(800);
  const e = $$('#pages textarea, #pages input[type="text"]').find((x) => !x.classList.contains('editor'));
  e.focus(); e.value = 'abc'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); e.blur(); await nap();
  if (!(await asks())) bad.push('確認が出ない');
});
await scenario('書き出したあとは確認しない', async (bad) => {
  await open(sample); addRect(); await nap(); key('s', { ctrlKey: true }); await nap(800);
  if (!downloads) bad.push('書き出されない'); if (await asks()) bad.push('書き出したのに確認が出る');
});
for (const tool of ['strike', 'underline']) {
  await scenario(`${tool} の線幅が開き直しても変わらない`, async (bad) => {
    await open(sample); P.setTool(tool); draw(0, charPt(0, 2), charPt(0, 12)); await nap(); P.setTool('select');
    ptr(0, annPt(last())); await nap(); await press($('#stWidth button[data-v="2.5"]'));
    const { bytes } = await roundtrip(); await open(bytes); const a = S.annots.find((x) => x.type === tool);
    if (a?.width !== 2.5) bad.push('線幅 ' + a?.width);
  });
}
await scenario('同じ名前のレイヤーは番号を足す', async (bad) => {
  await open(sample); await press($('#btnAddLayer')); await nap(); document.activeElement.value = '校正'; key('Enter'); await nap();
  if (S.layers[1].name !== '校正 (2)') bad.push('名前 ' + S.layers[1].name);
  S.layers[1].name = 'レイヤー3'; await press($('#btnAddLayer')); await nap(); key('Enter'); await nap();
  if (S.layers[2].name !== 'レイヤー3 (2)') bad.push('自動の名前 ' + S.layers[2].name);
  addRect(); await nap(); bad.push(...(await roundtrip()).bad);
});
await scenario('レイヤーの順番・色・表示状態・空のレイヤーが復元される', async (bad) => {
  await open(sample);
  for (let i = 0; i < 2; i++) { await press($('#btnAddLayer')); await nap(); key('Enter'); await nap(); }
  addRect(); await nap();
  // 先に出てくる注釈を後ろのレイヤーに置く
  S.annots[0].layer = S.layers[2].id; last().layer = S.layers[0].id; S.layers[1].visible = false; S.layers[1].color = '#123456';
  const want = JSON.stringify(S.layers.map((l) => [l.name, l.color, l.visible]));
  for (const ocg of [false, true]) {
    const { bytes } = await P.exportPdf(S.baseBytes, S.annots, S.layers, { ocg, fields: S.fields });
    const got = JSON.stringify((await P.importPdf(bytes)).layers.map((l) => [l.name, l.color, l.visible]));
    if (got !== want) bad.push(`ocg=${ocg} ${want} → ${got}`);
  }
});
await scenario('指示の文字の種類と幅の合わせ方が開き直しても変わらない', async (bad) => {
  await open(sample); P.setTool('proof'); await level('place', 'std'); await level('item', 'edit'); await level('mark', 'line');
  draw(0, charPt(0, 4), charPt(0, 9)); await nap(); type('修正'); key('Enter', { ctrlKey: true }); await nap();
  const brief = (l) => JSON.stringify(l.filter((a) => a.text === '修正').map((a) => [a.type, !!a.autoW, a.align]));
  const want = brief(S.annots), { bytes } = await roundtrip(); await open(bytes);
  if (brief(S.annots) !== want) bad.push(`${want} → ${brief(S.annots)}`);
});
for (const [name, mode] of [['標準', 'std'], ['引出し線', 'leader']]) {
  await scenario(`挿入の状態でも、文字を Alt+ドラッグすれば指示になる（${name}）`, async (bad) => {
    await open(sample); P.setTool('proof'); await level('place', mode); await level('item', 'ins'); await level('mark', 'none');
    draw(0, charPt(0, 4)); await nap(); if (S.editor) { type('ins'); key('Enter', { ctrlKey: true }); await nap(); }
    if (S.tool !== 'insert') bad.push('挿入の状態にならない ' + S.tool);
    const n = S.annots.length; draw(0, charPt(0, 60), charPt(0, 70)); await nap();
    const added = S.annots.slice(n);
    if (!added.some((a) => a.type === 'strike') || added.some((a) => a.type === 'caret')) bad.push('追加されたもの ' + added.map((a) => a.type));
  });
}
await scenario('指示の状態でも、文字の Alt+クリックは挿入記号', async (bad) => {
  await open(sample); P.setTool('proof'); await level('place', 'std'); await level('item', 'del'); await level('mark', 'line'); await press($('#symGrid button[data-sym]'));
  draw(0, charPt(0, 4), charPt(0, 10)); await nap(); if (S.editor) { key('Escape'); await nap(); }
  if (S.tool !== 'symbol') bad.push('指示の状態にならない ' + S.tool);
  const n = S.annots.length; draw(0, charPt(0, 60)); await nap(); if (S.editor) { type('ins'); key('Enter', { ctrlKey: true }); await nap(); }
  const added = S.annots.slice(n);
  if (!added.some((a) => a.type === 'caret')) bad.push('追加されたもの ' + added.map((a) => a.type));
});
// 校正の指示（印＋文字）は分けられない1組：グループ解除の表示なし／一部だけ選んでも削除は全体
await scenario('指示は分けられない（解除なし・一部を選んでも削除は全体）', async (bad) => {
  await open(sample); P.setTool('proof'); await level('place', 'leader'); await level('item', 'del'); await level('mark', 'line'); await press(symBtn('del'));
  draw(0, charPt(0, 4), charPt(0, 10)); await nap(); if (S.editor) { key('Escape'); await nap(); }
  const mark = S.annots.find((a) => a.type === 'strike'), note = mark && S.annots.find((a) => a.id !== mark.id && a.gid === mark.gid);
  if (!mark || !note) return bad.push('指示が作られない');
  P.setTool('select'); key('Escape'); ptr(0, annPt(mark)); await nap();
  if ($('#btnUngroup')) bad.push('指示にグループ解除が出ている');
  if (!/1組/.test($('#propBody').textContent)) bad.push('指示の表示になっていない');
  S.selected = note.id; S.single = true; key('Delete'); await nap();
  if (S.annots.some((a) => a.id === mark.id || a.id === note.id)) bad.push('一部だけ残った ' + S.annots.map((a) => a.type));
});
