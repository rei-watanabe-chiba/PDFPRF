// 構文・import の確認：node tools/check.mjs（npm run check）。各端末をバンドルするだけで、ファイルは書かない（数秒）。
// app.js などを変えたら毎回実行する（以前の「連結して node --check」の代わり）。
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { root } from './lib/page.mjs';

process.chdir(root);
let ng = 0;
// 既定はPC版だけ（iPhone版は開発保留。確認するときは npm run check -- iphone）
for (const app of process.argv[2] ? [process.argv[2]] : ['pc']) {
  try {
    await build({ entryPoints: [`apps/${app}/main.js`], bundle: true, format: 'iife', write: false, logLevel: 'silent', define: { 'import.meta.url': '""' } });
    console.log(`OK ${app}`);
  } catch (e) { ng++; console.error(`NG ${app}\n${(e.errors || [e]).map((x) => `${x.location ? x.location.file + ':' + x.location.line + ' ' : ''}${x.text || x.message}`).join('\n')}`); }
}
process.exit(ng ? 1 : 0);
