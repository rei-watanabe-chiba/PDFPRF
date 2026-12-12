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
// 入力中の拡大縮小（Ctrl＋ホイール・Ctrl＋プラス）と手のひら（Space＋ドラッグ）で、入力を確定も取り消しもしない
const startText = async (tool, init = '') => {
  await open(sample); P.setTool(tool);
  const w = pg(0).viewport.width, h = pg(0).viewport.height;
  draw(0, [w * 0.35, h * 0.55], [w * 0.6, h * 0.65]); await nap();
  if (init && S.editor) type(init);
  await nap();
};
const spaceKey = (type, el = document.activeElement) => (el || document.body).dispatchEvent(new KeyboardEvent(type, { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
for (const tool of ['freetext', 'callout', 'proof']) {
  await scenario(`入力中に Ctrl＋ホイールで拡大縮小しても入力が残る ${tool}`, async (bad) => {
    await startText(tool === 'proof' ? 'freetext' : tool);
    if (!S.editor) return bad.push('入力欄が開かない');
    const n = S.annots.length, z = S.zoom, ta = S.editor.ta;
    window.dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: -300, cancelable: true, bubbles: true, clientX: 600, clientY: 400 })); await nap(200);
    if (S.zoom <= z) bad.push('倍率が変わらない');
    if (!S.editor || S.editor.ta !== ta || !ta.isConnected) bad.push('入力欄が閉じた');
    if (S.annots.length !== n) bad.push(`注釈が増減した ${n}→${S.annots.length}`);
    type('追加'); if (S.editor?.ta.value !== '追加') bad.push('そのまま入力できない ' + S.editor?.ta.value);
    key('+', { ctrlKey: true }); await nap(100);
    if (!S.editor) bad.push('Ctrl＋プラスで入力欄が閉じた');
    key('-', { ctrlKey: true }); key('0', { ctrlKey: true }); await nap(100);
    if (S.zoom !== 1 || !S.editor) bad.push('Ctrl＋0で戻らない／閉じた ' + S.zoom);
    key('Enter', { ctrlKey: true }); await nap();
    if (S.annots.length !== n || !S.annots.some((a) => a.text === '追加')) bad.push('確定できない');
  });
}
await scenario('入力中の Space：押しただけなら空白、押したままドラッグなら手のひら（入力は保つ）', async (bad) => {
  await startText('freetext', 'ab');
  const ta = S.editor?.ta; if (!ta) return bad.push('入力欄が開かない');
  spaceKey('keydown', ta); if (ta.value !== 'ab') bad.push('Space を離す前に空白が入った'); spaceKey('keyup', ta);
  if (ta.value !== 'ab ') bad.push(`押しただけで空白が入らない「${ta.value}」`);
  const v = $('#viewer'), n = S.annots.length, y0 = v.scrollTop;
  spaceKey('keydown', ta);
  const pe = (t, y) => new PointerEvent(t, { bubbles: true, cancelable: true, button: 0, buttons: 1, pointerId: 1, clientX: 600, clientY: y });
  v.dispatchEvent(pe('pointerdown', 400)); v.dispatchEvent(pe('pointermove', 300)); v.dispatchEvent(pe('pointerup', 300));
  spaceKey('keyup', ta); await nap();
  if (S.editor?.ta !== ta) bad.push('Space＋ドラッグで入力欄が閉じた');
  if (ta.value !== 'ab ') bad.push(`ドラッグで空白が入った／変わった「${ta.value}」`);
  if (S.annots.length !== n) bad.push('注釈が増減した');
  if (v.scrollTop === y0 && v.scrollHeight > v.clientHeight) bad.push('手のひらで動かない');
  key('Enter', { ctrlKey: true }); await nap();
  if (!S.annots.some((a) => a.text === 'ab')) bad.push('確定後の文字が違う ' + S.annots.map((a) => a.text));
});
await scenario('日本語入力の変換中の Space は横取りしない', async (bad) => {
  await startText('freetext', 'ab');
  const ta = S.editor?.ta; if (!ta) return bad.push('入力欄が開かない');
  const ev = new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true, isComposing: true });
  ta.dispatchEvent(ev);
  if (ev.defaultPrevented) bad.push('変換中の Space を止めた');
  if (S.space) bad.push('変換中の Space で手のひらになった');
  key('Escape'); await nap();
});
// Windows の日本語入力オン：変換中でない Space は keyCode 229（key=Process）で届き、IME が空白を入れるのを止められない。
// 押しただけなら空白のまま、押したままドラッグなら押す前の内容に戻って手のひら
const imeKey = (type, el, extra = {}) => { const ev = new KeyboardEvent(type, { key: 'Process', code: 'Space', keyCode: 229, bubbles: true, cancelable: true, ...extra }); el.dispatchEvent(ev); return ev; };
const imeInsert = (el) => { el.setRangeText(' ', el.selectionStart, el.selectionEnd, 'end'); el.dispatchEvent(new Event('input', { bubbles: true })); };
await scenario('IMEオン（keyCode 229）の Space：押しただけなら空白、押したままドラッグなら手のひら', async (bad) => {
  await startText('freetext', 'ab');
  const ta = S.editor?.ta; if (!ta) return bad.push('入力欄が開かない');
  imeKey('keydown', ta); imeInsert(ta); imeKey('keyup', ta);
  if (ta.value !== 'ab ') bad.push(`押しただけで空白が消えた／変わった「${ta.value}」`);
  const v = $('#viewer'), n = S.annots.length, y0 = v.scrollTop;
  imeKey('keydown', ta); imeInsert(ta);
  if (!S.space) bad.push('IMEオンの Space で手のひらにならない');
  const pe = (t, y) => new PointerEvent(t, { bubbles: true, cancelable: true, button: 0, buttons: 1, pointerId: 1, clientX: 600, clientY: y });
  v.dispatchEvent(pe('pointerdown', 400)); v.dispatchEvent(pe('pointermove', 300));
  imeKey('keydown', ta, { repeat: true }); imeInsert(ta); await nap(30); // 押しっぱなしの繰り返し
  v.dispatchEvent(pe('pointerup', 300)); imeKey('keyup', ta); await nap();
  if (S.editor?.ta !== ta) bad.push('Space＋ドラッグで入力欄が閉じた');
  if (ta.value !== 'ab ') bad.push(`ドラッグ中に IME が入れた空白が残った「${ta.value}」`);
  if (S.annots.length !== n) bad.push('注釈が増減した');
  if (v.scrollTop === y0 && v.scrollHeight > v.clientHeight) bad.push('手のひらで動かない');
  key('Escape'); await nap();
});
await scenario('IMEの変換中（compositionstart〜end）の Space は横取りしない', async (bad) => {
  await startText('freetext', 'ab');
  const ta = S.editor?.ta; if (!ta) return bad.push('入力欄が開かない');
  ta.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
  imeKey('keydown', ta);
  if (S.space || S.spacePend) bad.push('変換中の Space で手のひらになった');
  imeKey('keyup', ta);
  ta.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '' }));
  imeKey('keydown', ta);
  if (!S.space) bad.push('変換が終わったのに Space を拾わない');
  imeKey('keyup', ta); key('Escape'); await nap();
});

// 指示の文字の距離（挿入以外）：印の枠の中央から。空欄＝自動（読めれば行間に合わせる、読めなければ既定 7pt）
{
  const setv = (id, v) => { const o = $(id); o.value = v; o.dispatchEvent(new Event('change', { bubbles: true })); };
  const where = (doc) => { const p = pg(0); if (p.chars?.length > 12) return [charPt(0, 4), charPt(0, 9)]; const w = p.viewport.width, h = p.viewport.height; return [[w * 0.3, h * 0.4], [w * 0.55, h * 0.4 + 2]]; };
  async function fixTop(doc, item, mark, v) {
    await open(doc); P.setTool('proof'); await level('place', 'std'); await level('item', item); await level('mark', mark);
    setv('#fixSymH', v);
    const [a, b] = where(doc);
    draw(0, a, item === 'ins' ? a : b); await nap();
    type('追加abc'); key('Enter', { ctrlKey: true }); await nap();
    const t = S.annots.find((x) => x.text === '追加abc' && x.rect), m = S.annots.find((x) => x.type === 'strike' || x.type === 'caret');
    if (!t) throw new Error('指示の文字がない ' + JSON.stringify(S.annots.map((a) => [a.type, a.text])));
    return { top: t.rect[3], ref: m?.type === 'caret' ? m.pt[1] : m ? (m.rect[1] + m.rect[3]) / 2 : NaN };
  }
  const near = (x, y) => Math.abs(x - y) < 0.05;
  for (const [name, doc] of [['文字認識なし', blank], ['文字認識あり', plain]]) {
    await scenario(`距離（挿入以外）：${name}で、入れた距離だけ中央から下に置く`, async (bad) => {
      const r10 = await fixTop(doc, 'edit', 'line', '10'), r15 = await fixTop(doc, 'edit', 'line', '15');
      if (!near(r10.top - r15.top, 5)) bad.push(`距離を5増やしても動きが5でない ${r10.top - r15.top}`);
      if (!near(r10.ref - r10.top, r15.ref - r15.top - 5)) bad.push('基準（印の中央）からの差が距離と合わない');
      if (name === '文字認識なし') { const r7 = await fixTop(doc, 'edit', 'line', ''), r7b = await fixTop(doc, 'edit', 'line', '7'); if (!near(r7.ref - r7.top, r7b.ref - r7b.top)) bad.push('空欄（自動）の既定が7ptでない'); }
      setv('#fixSymH', '');
    });
  }
  await scenario('縦線の長さ：文字認識あり＝常に自動（文字の高さ）、なし＝手動（空欄は12pt）', async (bad) => {
    const len = async (doc, v) => { await open(doc); P.setTool('proof'); await level('place', 'std'); await level('item', 'ins'); await level('mark', 'vline'); setv('#insLineH', v); const [a] = where(doc); draw(0, a, a); await nap(); type('追加abc'); key('Enter', { ctrlKey: true }); await nap(); const l = S.annots.find((x) => x.type === 'line'); return l ? Math.abs(l.points[1][1] - l.points[0][1]) : NaN; };
    const b0 = await len(blank, ''), b20 = await len(blank, '20'), p0 = await len(plain, ''), p20 = await len(plain, '20');
    if (!near(b0, 12)) bad.push(`認識なし・自動が12でない ${b0}`);
    if (!near(b20, 20)) bad.push(`認識なしで入れた長さにならない ${b20}`);
    if (!(p0 > 0) || near(p0, 20) || !near(p0, p20)) bad.push(`認識ありが常に文字の高さの自動でない ${p0} ${p20}`);
    setv('#insLineH', '');
  });
}

await scenario('距離：選んだ指示で自動の値（整数）が入り、前後に調整できる。戻すで元に戻る', async (bad) => {
  const near = (x, y) => Math.abs(x - y) < 0.05;
  const p = () => pg(0);
  for (const [item, mark] of [['edit', 'line']]) {
    await open(plain); P.setTool('proof'); await level('place', 'std'); await level('item', item); await level('mark', mark);
    const o = $('#fixSymH'); o.value = ''; o.dispatchEvent(new Event('change', { bubbles: true }));
    const a = charPt(0, 4), b = charPt(0, 9);
    draw(0, a, item === 'ins' ? a : b); await nap(); type('追加abc'); key('Enter', { ctrlKey: true }); await nap();
    const m = S.annots.find((x) => x.type === 'strike' || x.type === 'caret'), t = S.annots.find((x) => x.text === '追加abc' && x.rect);
    if (!m || !t) { bad.push(`${item}: 指示ができない`); continue; }
    P.setTool('select'); ptr(0, annPt(m)); await nap();
    const inp = $('#selDist');
    if (!inp) { bad.push(`${item}: 距離の欄が出ない`); continue; }
    const d0 = +inp.value, top0 = t.rect[3];
    if (!Number.isInteger(d0)) bad.push(`${item}: 自動の値が整数でない ${d0}`);
    let prev = d0;
    for (const dd of [1, -1]) {
      const cur = S.annots.find((x) => x.id === t.id).rect[3];
      const i2 = $('#selDist'); i2.value = String(d0 + dd); i2.dispatchEvent(new Event('change', { bubbles: true })); await nap();
      const now = S.annots.find((x) => x.id === t.id).rect[3];
      if (!near(cur - now, d0 + dd - prev)) bad.push(`${item}: 距離を${d0 + dd - prev}変えても文字がそれだけ動かない（${cur - now}）`);
      prev = d0 + dd;
      if (+$('#selDist').value !== d0 + dd) bad.push(`${item}: 欄の値が反映されない ${$('#selDist').value}`);
    }
    key('z', { ctrlKey: true }); key('z', { ctrlKey: true }); await nap();
    if (!near(S.annots.find((x) => x.id === t.id).rect[3], top0)) bad.push(`${item}: 戻すで元に戻らない`);
    key('Escape'); key('Escape');
  }
});

// テキスト「なし」：下線・マーカーなどと同じ扱いで、印だけを置く。挿入とは同時に選べない
await scenario('テキスト「なし」：取消線は文字なしで置け、挿入とは同時に選べない', async (bad) => {
  await open(plain); P.setTool('proof'); await level('mark', 'line'); await level('place', 'none');
  if (S.pPlace !== 'none') bad.push('なしを選べない');
  const n0 = S.annots.length;
  draw(0, charPt(0, 4), charPt(0, 9)); await nap();
  const add = S.annots.slice(n0);
  if (!add.some((x) => x.type === 'strike')) bad.push('印が置かれない');
  if (add.some((x) => x.type === 'freetext' || x.type === 'callout')) bad.push('文字が置かれてしまう');
  if (S.editor) bad.push('入力状態になる');
  if (!$('#secProof button[data-lv="mark"][data-v="none"]').disabled || !$('#secProof button[data-lv="mark"][data-v="vline"]').disabled) bad.push('なしのとき挿入が選べてしまう');
  await level('place', 'std'); await level('mark', 'none');
  if (!$('#secProof button[data-lv="place"][data-v="none"]').disabled) bad.push('挿入のときなしが選べてしまう');
});

// 下線・マーカー：指示の文字なし（テキストは「なし」だけ）。文字をなぞって付ける
await scenario('下線・マーカー：なぞった文字に付き、指示の文字は入らない', async (bad) => {
  for (const [mark, type] of [['under', 'underline'], ['hl', 'highlight']]) {
    await open(plain); P.setTool('proof'); await level('mark', mark);
    if (S.pPlace !== 'none') bad.push(`${mark}: テキストが「なし」にならない`);
    if (!$('#secProof button[data-lv="place"][data-v="std"]').disabled) bad.push(`${mark}: 標準が選べてしまう`);
    const n0 = S.annots.length;
    draw(0, charPt(0, 4), charPt(0, 9)); await nap();
    const add = S.annots.slice(n0);
    if (!add.some((x) => x.type === type)) bad.push(`${mark}: ${type} が付かない ${JSON.stringify(add.map((x) => x.type))}`);
    if (add.some((x) => x.type === 'freetext' || x.type === 'callout')) bad.push(`${mark}: 文字が置かれてしまう`);
    if (S.editor) bad.push(`${mark}: 入力状態になる`);
  }
});

// 右クリックの指示：選択 → 右クリックで示し方 → 未確定の「テキスト」ボタン（ホバー）→ 直書き／引出し線／テキストなし
const rpt = (i, pt) => { const r = pg(i).svg.getBoundingClientRect(); return { clientX: r.left + pt[0], clientY: r.top + pt[1] }; };
const ctxAt = (i, pt) => pg(i).svg.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, ...rpt(i, pt) }));
const hoverAt = async (i, pt) => { pg(i).svg.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, buttons: 0, ...rpt(i, pt) })); await nap(40); };
const tbdBtn = () => { const e = document.querySelector('#tbdBtn'); return e && !e.hidden ? e : null; };
const commitText = async (t) => { type(t); key('Enter', { ctrlKey: true }); await nap(); };
async function pickMark(kind, i0, i1) {
  P.setTool('select'); ptr(0, charPt(0, i0), charPt(0, i1)); await nap();
  ctxAt(0, charPt(0, Math.round((i0 + i1) / 2))); await nap();
  const m = document.querySelector('#ctxMenu');
  if (!m) return null;
  m.querySelector(`[data-k="${kind}"]`).click(); await nap();
  return last();
}
await scenario('右クリック：文字を選択 → 取消線を設置 → ホバーのボタンで直書き → 入力 → 元に戻すで未確定に戻る', async (bad) => {
  await open(plain);
  const a = await pickMark('strike', 4, 9);
  if (!a) return bad.push('右クリックのメニューが出ない');
  if (a.type !== 'strike' || !a.tbd) bad.push(`未確定の取消線にならない ${JSON.stringify([a.type, a.tbd])}`);
  if (S.annots.some((x) => x.type === 'freetext' || x.type === 'callout')) bad.push('設置しただけで文字が置かれる');
  await hoverAt(0, charPt(0, 6));
  const b = tbdBtn();
  if (!b) return bad.push('ホバーしてもボタンが出ない');
  b.querySelector('.main').click(); await nap();
  if (!S.editor) bad.push('直書きを選んでも入力にならない');
  const note = S.annots.find((x) => x.type === 'freetext');
  if (!note || note.link !== a.id) bad.push('直書きの文字が印に結び付かない');
  if (a.tbd) bad.push('選んだのに未確定のまま');
  await commitText('令和7年');
  if (S.annots.find((x) => x.type === 'freetext')?.text !== '令和7年') bad.push('入力した文字が入らない');
  bad.push(...(await roundtrip()).bad);
  key('z', { ctrlKey: true }); await nap();
  if (S.annots.length !== 1 || !S.annots[0].tbd) bad.push(`元に戻す1回で、方式と文字がまとめて戻り未確定になるはず ${JSON.stringify(S.annots.map((x) => [x.type, x.tbd]))}`);
  key('z', { ctrlKey: true }); await nap();
  if (S.annots.length) bad.push('もう1回で設置が消えるはず');
});
await scenario('右クリック：空のまま閉じると未確定に戻る／テキストなしで確定／引出し線', async (bad) => {
  await open(plain);
  const a = await pickMark('strike', 4, 9);
  if (!a) return bad.push('右クリックのメニューが出ない');
  await hoverAt(0, charPt(0, 6)); tbdBtn()?.querySelector('.main').click(); await nap();
  const u = S.undo.length;
  key('Escape'); await nap();
  if (S.annots.length !== 1 || !S.annots[0].tbd || S.annots[0].link) bad.push('空で閉じても未確定に戻らない');
  if (S.undo.length !== u - 1) bad.push('空で閉じたのに元に戻す履歴が増える');
  await hoverAt(0, charPt(0, 6));
  tbdBtn()?.querySelector('.more').click(); tbdBtn()?.querySelector('.menu [data-k="lead"]').click(); await nap();
  if (!S.annots.some((x) => x.type === 'callout' && x.link === a.id)) bad.push('引出し線が付かない');
  await commitText('要確認');
  key('z', { ctrlKey: true }); await nap();
  await hoverAt(0, charPt(0, 6));
  tbdBtn()?.querySelector('.more').click(); tbdBtn()?.querySelector('.menu [data-k="none"]').click(); await nap();
  if (S.annots.length !== 1 || S.annots[0].tbd || !S.annots[0].noText) bad.push('テキストなしで確定しない');
  await hoverAt(0, charPt(0, 6));
  if (tbdBtn()) bad.push('確定したのにボタンが出る');
  bad.push(...(await roundtrip()).bad);
});
await scenario('右クリック：下線・囲み・マーカーも同じ流れ。オブジェクトパネルからテキストを追加できる', async (bad) => {
  for (const [kind, type] of [['ul', 'underline'], ['box', 'strike'], ['hl', 'highlight']]) {
    await open(plain);
    const a = await pickMark(kind, 4, 9);
    if (a?.type !== type || !a.tbd) { bad.push(`${kind}: ${type} の未確定にならない`); continue; }
    const btn = document.querySelector('.addNote [data-add="in"]');
    if (!btn) { bad.push(`${kind}: オブジェクトパネルに「テキストを追加」が出ない`); continue; }
    btn.click(); await nap();
    if (!S.editor || !S.annots.some((x) => x.type === 'freetext' && x.link === a.id)) bad.push(`${kind}: 追加しても入力にならない`);
    await commitText('赤');
    bad.push(...(await roundtrip()).bad);
  }
});
await scenario('右クリック：文字の上で挿入記号（そのまま入力、空なら取り消し）。選択の外の右クリックは選択をやめる', async (bad) => {
  await open(plain); P.setTool('select');
  ctxAt(0, charPt(0, 8)); await nap();
  const m = document.querySelector('#ctxMenu');
  if (!m || m.querySelectorAll('button').length !== 1) return bad.push('挿入記号だけのメニューが出ない');
  m.querySelector('[data-k="caret"]').click(); await nap();
  if (!S.editor || !S.annots.some((x) => x.type === 'caret')) bad.push('挿入記号が置かれて入力にならない');
  key('Escape'); await nap();
  if (S.annots.length) bad.push('空で閉じても挿入記号が残る');
  ptr(0, charPt(0, 4), charPt(0, 9)); await nap();
  ctxAt(0, charPt(0, 30)); await nap();
  if (S.textSel) bad.push('選択の外を右クリックしても選択が残る');
  document.querySelector('#ctxMenu')?.remove();
});

// 注釈の重なりは自動で避けない：隣の印に長い直書きを重ねても、右へずらさず印の中央に置く
await scenario('直書き：他の注釈と重なっても、右へずらさず決まった位置に置く', async (bad) => {
  await open(plain);
  for (const [i0, i1, mid] of [[4, 9, 6], [15, 19, 17]]) {
    // 1つ目の直書きが近くにあるので、ドラッグではなく選択を直接作って右クリックする（注釈の上のドラッグは注釈の移動になるため）
    P.setTool('select'); S.textSel = { page: 0, i0, i1 }; ctxAt(0, charPt(0, mid)); await nap();
    document.querySelector('#ctxMenu [data-k="strike"]')?.click(); await nap();
    const a = S.annots.filter((x) => x.type === 'strike').at(-1); if (!a?.tbd) return bad.push('印が置けない');
    await hoverAt(0, charPt(0, mid)); tbdBtn()?.querySelector('.main').click(); await nap();
    await commitText('あいうえおかきくけこさしすせそ');
    const t = S.annots.filter((x) => x.type === 'freetext').at(-1), q = a.quads?.[0] || a.rect;
    const dx = Math.abs((t.rect[0] + t.rect[2]) / 2 - (q[0] + q[2]) / 2);
    if (dx > 1.5) bad.push(`直書きが印の中央からずれる（${dx.toFixed(1)}pt）`);
    key('Escape'); await nap();
  }
});
