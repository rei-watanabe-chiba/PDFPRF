// 配布版の自動テスト。使い方: npm test（ビルドしてから全部）／ node tools/test.mjs [名前…]（例: node tools/test.mjs alt regress）
// tools/test/lib.js が共通の道具、tools/test/*.test.js がシナリオ。1ファイルごとに新しい Edge で実行し、失敗があれば終了コード 1
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { root, runPage } from './cdp.mjs';

const dir = join(root, 'tools/test');
const only = process.argv.slice(2);
const files = readdirSync(dir).filter((f) => f.endsWith('.test.js') && (!only.length || only.includes(f.replace('.test.js', '')))).sort();
if (!files.length) { console.log('該当するテストがありません'); process.exit(1); }
const sample = (f) => readFileSync(join(root, 'samples', f)).toString('base64');
const head = `const SAMPLES={sample:"${sample('sample.pdf')}",form:"${sample('sample_form.pdf')}"};\n` + readFileSync(join(dir, 'lib.js'), 'utf8');

let total = 0, ng = 0;
for (const file of files) {
  const t0 = Date.now();
  const { title, result, at } = await runPage(`${head}\n${readFileSync(join(dir, file), 'utf8')}\nwindow.__result = R;`, { timeout: 600000 });
  const failed = result?.failed || [];
  const broken = title === 'TIMEOUT' ? `時間切れ（最後の場所: ${at}）` : !result || result.fatal || !result.total ? result?.fatal || '結果がありません' : '';
  total += result?.total || 0;
  ng += failed.length + (broken ? 1 : 0);
  console.log(`${broken || failed.length ? 'NG' : 'OK'}  ${file.replace('.test.js', '')}  ${result?.total ?? 0}件  ${Math.round((Date.now() - t0) / 1000)}秒`);
  if (broken) console.log('  ' + broken);
  for (const f of failed.slice(0, 20)) console.log(`  × ${f.name}\n      ${f.bad.join('\n      ')}`);
  if (failed.length > 20) console.log(`  …ほか ${failed.length - 20} 件`);
}
console.log(ng ? `\n失敗 ${ng} 件（全 ${total} 件）` : `\nすべて成功（${total} 件）`);
process.exit(ng ? 1 : 0);
