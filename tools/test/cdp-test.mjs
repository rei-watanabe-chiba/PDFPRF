// 単一HTML（dist）を file:// で headless Edge に開き、テスト用スクリプトを実行して結果を表示する。
// 使い方: node tools/test/cdp-test.mjs [テストJS（省略時 tools/test/smoke.js）]
// テストJSは window.__proof を使い、終わったら document.title = 'RESULT ...' を設定する。
// 全機能の自動テストは npm test（tools/test/run.mjs）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root, runPage } from './cdp.mjs';

const { title, logs } = await runPage(readFileSync(process.argv[2] || join(root, 'tools/test/smoke.js'), 'utf8'));
console.log(title === 'TIMEOUT' ? 'TIMEOUT（RESULT が出ませんでした）' : title);
if (logs.length) console.log(logs.join('\n'));
process.exit(title === 'TIMEOUT' || /^RESULT (NG|ERR)/.test(title) ? 1 : 0);
