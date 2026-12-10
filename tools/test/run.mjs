// 配布版の自動テスト。
//   npm test                         ビルド＋通常（代表の組み合わせ。並列で約1分）
//   npm run test:full                ビルド＋全組み合わせ（--full。区切り・main に入れる前）
//   npm run test:smoke               alt・regress・document だけ（約30秒。日常の確認）
//   node tools/test/run.mjs [名前…] [--full] [-j N]   例: node tools/test/run.mjs proof convert
// tools/test/lib.js が共通の道具、tools/test/*.test.js がシナリオ。1ファイルごとに別の Edge で、-j 本まで並列に実行する。
// 出力は最小限：スイートごとに1行＋失敗は同じ原因ごとに1行にまとめる。詳細は tools/test/last-failures.txt（失敗時のみ作る）
import { readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { cpus } from 'node:os';
import { root, runPage } from './cdp.mjs';

const dir = join(root, 'tools/test');
const args = process.argv.slice(2);
const full = args.includes('--full');
const ji = args.indexOf('-j');
const jobs = Math.max(1, ji >= 0 ? +args[ji + 1] || 1 : Math.min(4, cpus().length));
const only = args.filter((a, i) => !a.startsWith('-') && args[i - 1] !== '-j');
// 時間のかかるものから始める（並列の待ちを短くする）
const order = ['proof', 'convert', 'annot', 'random', 'alt', 'document', 'regress'];
const files = readdirSync(dir).filter((f) => f.endsWith('.test.js') && (!only.length || only.includes(f.replace('.test.js', '')))).sort((a, b) => order.indexOf(a.replace('.test.js', '')) - order.indexOf(b.replace('.test.js', '')));
if (!files.length) { console.log('該当するテストがありません'); process.exit(1); }
const sample = (f) => readFileSync(join(root, 'samples', f)).toString('base64');
const head = `const FULL=${full};const SAMPLES={sample:"${sample('sample.pdf')}",form:"${sample('sample_form.pdf')}"};\n` + readFileSync(join(dir, 'lib.js'), 'utf8');

const run = async (file) => {
  const t0 = Date.now();
  const { title, result, at } = await runPage(`${head}\n${readFileSync(join(dir, file), 'utf8')}\nwindow.__result = R;`, { timeout: 600000 });
  const failed = result?.failed || [];
  const broken = title === 'TIMEOUT' ? `時間切れ（最後の場所: ${at}）` : !result || result.fatal || !result.total ? result?.fatal || '結果がありません' : '';
  return { name: file.replace('.test.js', ''), total: result?.total || 0, failed, broken, sec: Math.round((Date.now() - t0) / 1000) };
};
const t0 = Date.now(), results = [], queue = [...files];
await Promise.all(Array.from({ length: Math.min(jobs, files.length) }, async () => { while (queue.length) results.push(await run(queue.shift())); }));
results.sort((a, b) => files.indexOf(a.name + '.test.js') - files.indexOf(b.name + '.test.js'));

// 失敗は「同じ原因」（数字を除いた最初の1行）ごとにまとめる。詳細は last-failures.txt へ
const groups = new Map(), detail = [];
let total = 0, ng = 0;
for (const r of results) {
  total += r.total; ng += r.failed.length + (r.broken ? 1 : 0);
  if (r.broken) { const k = `${r.name}: ${r.broken}`; groups.set(k, { n: 1, eg: r.name }); detail.push(k); }
  for (const f of r.failed) {
    const msg = f.bad[0].replace(/\d+/g, 'N').slice(0, 160), k = `${r.name}: ${msg}`;
    const g = groups.get(k) || { n: 0, eg: f.name, raw: f.bad[0].slice(0, 200) };
    g.n++; groups.set(k, g);
    detail.push(`[${r.name}] ${f.name}\n    ${f.bad.join('\n    ')}`);
  }
}
const mode = full ? '全組み合わせ' : '代表';
console.log(results.map((r) => `${r.broken || r.failed.length ? 'NG' : 'OK'} ${r.name} ${r.total}件 ${r.sec}秒`).join(' | '));
if (ng) {
  for (const [k, g] of [...groups].slice(0, 8)) console.log(`× ${g.n > 1 ? '×' + g.n + ' ' : ''}${g.raw && !k.includes('N') ? g.raw : k}（例: ${g.eg}）`);
  if (groups.size > 8) console.log(`…ほか ${groups.size - 8} 種類`);
  writeFileSync(join(dir, 'last-failures.txt'), detail.join('\n') + '\n');
  console.log(`失敗 ${ng} 件／全 ${total} 件（${mode}、${Math.round((Date.now() - t0) / 1000)}秒）。詳細: tools/test/last-failures.txt`);
} else {
  rmSync(join(dir, 'last-failures.txt'), { force: true });
  console.log(`すべて成功 ${total} 件（${mode}、${Math.round((Date.now() - t0) / 1000)}秒）`);
}
process.exit(ng ? 1 : 0);
