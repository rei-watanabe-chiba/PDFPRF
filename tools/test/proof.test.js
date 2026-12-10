// 校正：位置・項目・示し方の全組み合わせ（回転・切り抜き・文字なし・縦書き・小さいページ）
const PDFS = {
  sample: bytesOf(SAMPLES.sample), rot90: await makePdf({ rot: 90 }), rot180: await makePdf({ rot: 180 }), rot270: await makePdf({ rot: 270 }),
  crop: await makePdf({ box: [100, 100, 400, 500] }), blank: await makePdf({ text: false }), vert: await makePdf({ vertical: true }), tiny: await makePdf({ w: 120, h: 100, text: false }),
};
const target = (kind) => {
  const p = pg(0);
  if (p.chars?.length > 12) { const a = charPt(0, 4), b = charPt(0, 9); return [a, b]; }
  const w = p.viewport.width, h = p.viewport.height;
  return [[w * 0.3, h * 0.4], [w * 0.55, h * 0.4 + (kind === 'area' ? 30 : 2)]];
};
const reopen = async (n) => { await open(PDFS[n], n + '.pdf'); };
// 校正：全組み合わせ
for (const doc of Object.keys(PDFS)) {
  for (const place of ['std', 'leader']) for (const item of ['del', 'sym', 'edit', 'ins']) {
    const marks = item === 'ins' ? ['none', 'vline'] : ['line', 'diag', 'box'];
    for (const mark of marks) for (const side of item === 'ins' ? ['down', 'up'] : [null]) {
      // 通常：sample は全組み合わせ、ほかのページの形（回転・切り抜き・縦書き・文字なし・小さい）は代表の4通りだけ
      const rep = (place === 'std' && item === 'del' && mark === 'line') || (place === 'leader' && item === 'edit' && mark === 'box') || (place === 'std' && item === 'ins' && mark === 'vline' && side === 'up') || (place === 'leader' && item === 'ins' && mark === 'none' && side === 'down');
      if (!FULL && doc !== 'sample' && !rep) continue;
      await scenario(`校正 ${doc} ${place}/${item}/${mark}${side ? '/' + side : ''}`, async (bad) => {
        await reopen(doc); P.setTool('proof');
        await level('place', place); await level('item', item); await level('mark', mark); if (side) await level('side', side);
        if (item === 'del' || item === 'sym') await press(symBtn(item));
        const [a, b] = target();
        const before = S.annots.length;
        draw(0, a, item === 'ins' ? a : b);
        await nap();
        if (item === 'ins' || item === 'edit') { if (!type('追加abc')) bad.push('入力欄にフォーカスがない'); key('Enter', { ctrlKey: true }); }
        await nap();
        if (S.annots.length === before) bad.push('指示が作られない');
        const rt = await roundtrip(); bad.push(...rt.bad);
        const n = S.annots.length;
        for (let i = 0; i < 10 && S.undo.length; i++) key('z', { ctrlKey: true });
        if (S.annots.length !== before) bad.push(`戻すで元に戻らない ${before}→${S.annots.length}`);
        for (let i = 0; i < 10 && S.redo.length; i++) key('y', { ctrlKey: true });
        if (S.annots.length !== n) bad.push(`やり直しで復元しない ${n}→${S.annots.length}`);
        // 指示箇所を選んで打つ → 削除
        const m = S.annots.find((x) => x.type === 'strike' || x.type === 'caret') || S.annots.find((x) => x.link);
        P.setTool('select');
        if (m) { ptr(0, annPt(m)); await nap(); type('Z'); await nap(); key('Escape'); key('Escape'); await nap(); }
        bad.push(...invariants());
      });
    }
  }
}
