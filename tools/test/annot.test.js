// 注記の全ツール：作成・選択・移動・ハンドル・削除・書き出し
const PDFS = {
  sample: bytesOf(SAMPLES.sample), rot90: await makePdf({ rot: 90 }), rot180: await makePdf({ rot: 180 }), rot270: await makePdf({ rot: 270 }),
  crop: await makePdf({ box: [100, 100, 400, 500] }), blank: await makePdf({ text: false }), vert: await makePdf({ vertical: true }), tiny: await makePdf({ w: 120, h: 100, text: false }),
};
const reopen = async (n) => { await open(PDFS[n], n + '.pdf'); };
// 注記：全ツール
for (const doc of ['sample', 'rot90', 'rot270', 'crop', 'blank', 'vert']) for (const tool of lite(['freetext', 'callout', 'line', 'rect', 'ellipse', 'arrow', 'ink', 'highlight', 'underline', 'strike', 'note'], (t) => doc === 'sample' || ['callout', 'ink', 'highlight'].includes(t))) {
  await scenario(`注記 ${doc} ${tool}`, async (bad) => {
    await reopen(doc); const before = S.annots.length; P.setTool(tool);
    const w = pg(0).viewport.width, h = pg(0).viewport.height;
    const text = ['highlight', 'underline', 'strike'].includes(tool) && pg(0).chars?.length > 12;
    const a = text ? charPt(0, 2) : [w * 0.35, h * 0.55], b = text ? charPt(0, 12) : [w * 0.6, h * 0.65];
    draw(0, a, b); await nap();
    if (S.editor) { type('テキスト <&"> 😀\n2行目'); key('Enter', { ctrlKey: true }); }
    await nap();
    if (S.annots.length !== before + 1) bad.push(`作成数が違う ${before}→${S.annots.length}`);
    bad.push(...(await roundtrip()).bad);
    const an = S.annots[S.annots.length - 1];
    if (!an || S.annots.length === before) return;
    P.setTool('select');
    const q = annPt(an);
    ptr(0, q); await nap(); if (S.selected !== an.id) bad.push('クリックで選択できない');
    ptr(0, q, [q[0] + 30, q[1] + 20]); await nap();
    for (const hd of $$('[data-handle]').map((x) => x.dataset.handle)) {
      const el = $(`[data-handle="${hd}"]`); if (!el) continue;
      const r = el.getBoundingClientRect(), s = pg(0).svg.getBoundingClientRect(), c = [r.left - s.left + r.width / 2, r.top - s.top + r.height / 2];
      ptr(0, c, [c[0] + 12, c[1] + 9]); await nap();
      ptr(0, [c[0] + 12, c[1] + 9], [c[0] - 200, c[1] - 200]); await nap(); // 反対側へ引き越す
      key('z', { ctrlKey: true }); key('z', { ctrlKey: true });
    }
    bad.push(...(await roundtrip()).bad);
    const cur = S.annots.find((x) => x.id === an.id);
    if (cur) { ptr(0, annPt(cur)); await nap(); key('Delete'); await nap(); if (S.annots.some((x) => x.id === an.id)) bad.push('Deleteで消えない'); }
  });
}
