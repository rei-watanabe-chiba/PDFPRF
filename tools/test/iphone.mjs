// iPhone 版（dist/iphone/index.html）のタッチ操作テスト：npm run test:iphone
// Chromium 系ブラウザでスマホの画面・指の操作を再現して確認する（Safari 固有の挙動は実機で確認すること）。
// ブラウザは環境変数 EDGE（Edge/Chrome の実行ファイル）。省略時は playwright 付属のもの。
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { root } from '../lib/page.mjs';

const file = join(root, 'dist/iphone/index.html');
if (!existsSync(file)) { console.error('dist/iphone/index.html がありません（npm run build:iphone）'); process.exit(1); }
const exe = process.env.EDGE || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const fails = [];
const check = (name, ok, info = '') => { if (!ok) fails.push(`${name} ${info}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: exe, args: process.platform === 'win32' ? [] : ['--no-sandbox'] });
async function open(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => fails.push('pageerror ' + e.message));
  await p.goto(pathToFileURL(file).href);
  const bytes = (await import('node:fs')).readFileSync(join(root, 'samples/sample.pdf')).toString('base64');
  await p.evaluate(async (b) => { await window.__proof.openBytes(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)), 'sample.pdf'); }, bytes);
  await sleep(1500);
  const c = await ctx.newCDPSession(p);
  const T = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
  const st = () => p.evaluate(() => ({ zoom: __proof.S.zoom, top: Math.round(document.querySelector('#viewer').scrollTop), n: __proof.S.annots.length, sel: __proof.S.selected, textSel: !!__proof.S.textSel, bar: !!document.querySelector('#selBar') && !document.querySelector('#selBar').hidden, cls: document.body.className, latch: __proof.S.altLatch, tool: __proof.S.tool }));
  return { ctx, p, T, st };
}

// ---- 縦持ち
{
  const { ctx, p, T, st } = await open(390, 844);
  const s0 = await st();
  check('起動：iPhone の画面になる', s0.cls.includes('phone'), s0.cls);
  check('起動：幅に合わせて開く', s0.zoom < 0.7, 'zoom=' + s0.zoom);
  check('下の操作バーは5つ', await p.evaluate(() => [...document.querySelectorAll('#toolbox > *, #toolGroups > *')].filter((e) => e.matches('button') && getComputedStyle(e).display !== 'none').length) === 5);
  await p.tap('#btnFile'); await sleep(200);
  check('ファイルのメニューが開く', await p.evaluate(() => { const m = document.querySelector('#fileMenu'); return !m.hidden && m.getBoundingClientRect().bottom <= innerHeight && !m.querySelector('[data-k=open]').disabled; }));
  await p.tap('#btnFile'); await sleep(200);
  check('下の操作バーが見える', await p.evaluate(() => { const r = document.querySelector('#btnAlt').getBoundingClientRect(); return r.bottom <= innerHeight && r.top > innerHeight * 0.8; }));
  // 1本指でスクロール（描かない）
  await T('touchStart', [[200, 500]]); for (let y = 500; y >= 300; y -= 20) { await T('touchMove', [[200, y]]); await sleep(16); } await T('touchEnd', []);
  await sleep(300);
  const s1 = await st();
  check('1本指でスクロール', s1.top > 100, 'top=' + s1.top);
  check('スクロールで注釈は増えない', s1.n === s0.n);
  // 2本指で拡大
  await T('touchStart', [[150, 400], [250, 400]]);
  for (let i = 1; i <= 10; i++) { await T('touchMove', [[150 - i * 8, 400], [250 + i * 8, 400]]); await sleep(30); } await T('touchEnd', []);
  await sleep(400);
  check('2本指で拡大', (await st()).zoom > s0.zoom * 1.5, 'zoom=' + (await st()).zoom);
  // 長押しで文字選択→バー→取消線
  await p.evaluate(() => document.querySelector('#btnFit').click()); await sleep(500);
  await p.evaluate(() => { document.querySelector('#viewer').scrollTop = 0; });
  const z = (await st()).zoom;
  const y = await p.evaluate(() => { const r = __proof.S.pages[0].el.getBoundingClientRect(); return r.top + r.height * 0.145; });
  await T('touchStart', [[100, y]]); await sleep(650);
  for (let i = 1; i <= 8; i++) { await T('touchMove', [[100 + i * 14, y]]); await sleep(20); } await T('touchEnd', []); await sleep(300);
  const s2 = await st();
  check('長押しで文字を選ぶ', s2.textSel, JSON.stringify(s2));
  check('選択後に指示のバーが出る', s2.bar);
  const n2 = s2.n;
  if (s2.bar) { await p.tap('#selBar button[data-k=strike]'); await sleep(300); check('バーの取消線で注釈が増える', (await st()).n === n2 + 1); }
  // 注釈をタップで選択→シート
  const r = await p.evaluate(() => { const e = document.querySelector('.page svg .annot'); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
  await T('touchStart', [[r.x, r.y]]); await sleep(60); await T('touchEnd', []); await sleep(400);
  const s3 = await st();
  check('注釈のタップで選択し、シートが開く', !!s3.sel && s3.cls.includes('sheet-left'), JSON.stringify(s3));
  // 描くモード：矩形を描く／2本目の指で取り消し
  await p.evaluate(() => { __proof.setTool('rect'); });
  await p.tap('#btnAlt'); await sleep(300);
  check('描くモードに入る', (await st()).latch);
  const box = await p.evaluate(() => { const r = __proof.S.pages[0].el.getBoundingClientRect(); return { x: r.left, y: r.top, h: r.height }; });
  const n3 = (await st()).n;
  await T('touchStart', [[box.x + 60, box.y + box.h * 0.5]]); for (let i = 1; i <= 8; i++) { await T('touchMove', [[box.x + 60 + i * 15, box.y + box.h * 0.5 + i * 8]]); await sleep(20); } await T('touchEnd', []); await sleep(300);
  check('描くモードで1本指で描ける', (await st()).n === n3 + 1);
  const n4 = (await st()).n;
  await T('touchStart', [[box.x + 60, box.y + box.h * 0.7]]); for (let i = 1; i <= 5; i++) { await T('touchMove', [[box.x + 60 + i * 15, box.y + box.h * 0.7 + i * 8]]); await sleep(20); }
  await T('touchStart', [[box.x + 135, box.y + box.h * 0.7 + 40], [box.x + 200, box.y + box.h * 0.7]]); await sleep(100); await T('touchEnd', []); await sleep(300);
  check('2本目の指で描きかけを取り消す', (await st()).n === n4, `${n4} -> ${(await st()).n}`);
  await ctx.close();
}
// ---- 横持ち：左右のパネルが開く
{
  const { ctx, p, st } = await open(844, 390);
  await p.tap('#toolGroups button[data-g=proof]'); await sleep(200);
  await p.tap('#btnLayers'); await sleep(300);
  const s = await st();
  check('横持ち：左右のパネルが同時に開く', s.cls.includes('sheet-left') && s.cls.includes('sheet-right'), s.cls);
  await sleep(600);
  check('横持ち：PDFの幅が残る', await p.evaluate(() => document.querySelector('#viewer').clientWidth > 250));
  check('横持ち：パネルを開いてもページが横に切れない', await p.evaluate(() => { const v = document.querySelector('#viewer'); return __proof.S.pages[0].el.getBoundingClientRect().width <= v.clientWidth + 1; }));
  check('横持ち：上のバーが入りきる', await p.evaluate(() => { const t = document.querySelector('#topbar'); return t.scrollWidth <= t.clientWidth; }));
  await p.tap('#toolGroups button[data-g=proof]'); await sleep(300); // 左パネルを閉じる
  await p.tap('#btnLayers'); await sleep(600);
  check('横持ち：パネルを閉じるとページが広がる', await p.evaluate(() => { const v = document.querySelector('#viewer'); return __proof.S.pages[0].el.getBoundingClientRect().width >= v.clientWidth * 0.8; }));
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `NG iphone ${fails.length}件\n  ${fails.join('\n  ')}` : 'OK iphone 18件');
process.exit(fails.length ? 1 : 0);
