// ランダム操作（乱数の種つき）：例外か不整合が出たら、直前の操作列を記録する
const docs = [bytesOf(SAMPLES.sample), await makePdf({ pages: 3 }), await makePdf({ text: false }), await makePdf({ rot: 90 }), await makePdf({ vertical: true })];
const found = {};
window.__errs.length = 0;
for (let seed = 1; seed <= 40; seed++) {
  let x = seed * 2654435761 >>> 0; const rnd = (n) => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x % n; };
  const trail = []; window.__at = 'seed ' + seed; 
  await open(docs[seed % docs.length]); window.__errs.length = 0;
  const pt = () => { const p = pg(0), w = p.viewport.width, h = p.viewport.height; const own = S.annots.filter((a) => a.page === 0); if (own.length && rnd(3) === 0) return annPt(own[rnd(own.length)]).map((v) => v + rnd(5) - 2); if (p.chars?.length && rnd(2)) return charPt(0, rnd(p.chars.length)); return [10 + rnd(Math.max(1, w - 20)), 10 + rnd(Math.max(1, Math.min(h, 700) - 20))]; };
  const acts = [
    async () => { const t = ['select', 'pan', 'proof', 'freetext', 'callout', 'line', 'rect', 'ellipse', 'arrow', 'ink', 'highlight', 'underline', 'strike', 'note'][rnd(14)]; P.setTool(t); return 'tool ' + t; },
    async () => { const bs = $$('#secProof button').filter((b) => b.offsetParent && !b.disabled && !b.closest('.off') && !['btnFreeSym', 'btnAddMySym'].includes(b.id)); if (!bs.length) return 'x'; const b = bs[rnd(bs.length)]; await press(b); return 'proof ' + (b.dataset.lv || '') + '=' + (b.dataset.v || b.textContent); },
    async () => { const bs = $$('#secStyle button').filter((b) => b.offsetParent && !b.disabled && !b.closest('.off') && !b.dataset.plus); if (!bs.length) return 'x'; const b = bs[rnd(bs.length)]; await press(b); return 'style ' + (b.dataset.v || b.dataset.c || b.id); },
    async () => { const a = pt(); ptr(0, a); return 'click ' + a.map(Math.round); },
    async () => { const a = pt(); ptr(0, a); return 'click ' + a.map(Math.round); },
    async () => { const a = pt(), b = pt(); ptr(0, a, b); return `drag ${a.map(Math.round)}>${b.map(Math.round)}`; },
    async () => { const a = pt(), b = rnd(2) ? a : pt(), o = [{ alt: true }, { ctrl: true }, { shift: true }][rnd(3)]; ptr(0, a, b, o); return `${Object.keys(o)} ${a.map(Math.round)}>${b.map(Math.round)}`; },
    async () => { const t = ['a', 'トル', 'あい', '\n', ' '][rnd(5)]; return type(t) ? 'type ' + JSON.stringify(t) : 'x'; },
    async () => { const [k, o] = [['Escape'], ['Delete'], ['Backspace'], ['Enter'], ['Enter', { ctrlKey: true }], ['z', { ctrlKey: true }], ['y', { ctrlKey: true }], ['z', { ctrlKey: true }]][rnd(8)]; key(k, o); return 'key ' + k + (o ? '+ctrl' : ''); },
    async () => { const ls = $$('#annotList li.item, #annotList .gtw, #annotList li.pghead, #annotList h3'); if (!ls.length) return 'x'; const i = rnd(ls.length); await press(ls[i]); return 'list ' + i; },
    async () => { const bs = $$('#propBody button, #txBtns button, #nextChips button').filter((b) => b.offsetParent && !b.disabled); if (!bs.length) return 'x'; const b = bs[rnd(bs.length)]; await press(b); return 'btn ' + (b.id || b.textContent); },
    async () => { const nt = $('#nextText'); if (!nt.offsetParent) return 'x'; nt.focus(); nt.value += 'p'; nt.dispatchEvent(new Event('input', { bubbles: true })); return 'panel type'; },
    async () => { const hs = $$('[data-handle]'); if (!hs.length) return 'x'; const el = hs[rnd(hs.length)], r = el.getBoundingClientRect(), s = pg(0).svg.getBoundingClientRect(), c = [r.left - s.left + 4, r.top - s.top + 4], d = pt(); ptr(0, c, d); return 'handle ' + el.dataset.handle; },
    async () => { const r = rnd(5); if (r === 0) await press($('#btnAddLayer')); else { const el = $$(['#annotList .eye', '#annotList .del', '#annotList .tw', '#annotList h3'][r - 1]); if (!el.length) return 'x'; await press(el[rnd(el.length)]); } return 'layer ' + r; },
    async () => { const a = pt(); dbl(0, a); return 'dblclick ' + a.map(Math.round); },
  ];
  for (let step = 0; step < 100; step++) {
    let what;
    try { what = await acts[rnd(acts.length)](); } catch (e) { what = 'threw'; window.__errs.push('throw: ' + (e.stack || e)); }
    if (what !== 'x') trail.push(what);
    await nap(4);
    const bad = [...invariants(), ...window.__errs.map((s) => s.split('\n').slice(0, 2).join(' / ').replace(/file:\S+?html/g, ''))];
    if (!bad.length && step % 33 === 32 && !S.editor) bad.push(...(await roundtrip(true)).bad);
    if (bad.length) { const k = bad[0].replace(/\d+/g, '#').slice(0, 90); if (!found[k]) found[k] = { seed, step, bad: bad.slice(0, 3), trail: trail.slice(-12), count: 1 }; else found[k].count++; break; }
  }
  R.total = seed; R.failed = Object.values(found).map((v) => ({ name: `seed ${v.seed} の ${v.step} 手目（同じ症状 ${v.count} 件）`, bad: [...v.bad, '直前の操作: ' + v.trail.join(' / ')] }));
}

