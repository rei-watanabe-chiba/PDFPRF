// 単一HTML（dist）を file:// で headless Edge に開き、テスト用スクリプトを実行して結果を表示する。
// 使い方: node tools/cdp-test.mjs [テストJS（省略時 tools/smoke.js）]
// テストJSは window.__proof を使い、終わったら document.title = 'RESULT ...' を設定する。
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const test = readFileSync(process.argv[2] || join(root, 'tools/smoke.js'), 'utf8');
const exe = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port = +process.env.CDP_PORT || 9333;

const work = mkdtempSync(join(tmpdir(), 'proof-cdp-'));
const html = join(work, 'test.html');
writeFileSync(html, readFileSync(join(root, 'dist/PDF校正ツール.html'), 'utf8')
  + `\n<script>window.addEventListener('load',()=>setTimeout(async()=>{try{\n${test}\n}catch(e){document.title='RESULT ERR '+e.message}},1500));</script>\n`);

const p = spawn(exe, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${join(work, 'prof')}`, `--remote-debugging-port=${port}`, pathToFileURL(html).href], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 40 && !ws; i++) {
  await sleep(500);
  try { ws = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page' && x.url.startsWith('file:'))?.webSocketDebuggerUrl; } catch { /* 起動待ち */ }
}
if (!ws) { console.log('Edge に接続できませんでした'); p.kill(); process.exit(1); }
const sock = new WebSocket(ws); let id = 0; const pend = new Map(); const logs = [];
sock.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); }
  else if (d.method === 'Runtime.consoleAPICalled') logs.push(d.params.type + ': ' + d.params.args.map((a) => a.value ?? a.description).join(' '));
  else if (d.method === 'Runtime.exceptionThrown') logs.push('EXC: ' + JSON.stringify(d.params.exceptionDetails).slice(0, 400));
};
await new Promise((r) => (sock.onopen = r));
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); sock.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable');
await send('Page.reload'); // コンソールを最初から拾うため読み直す
let title = '';
for (let i = 0; i < 60 && !title.startsWith('RESULT'); i++) {
  await sleep(500);
  title = (await send('Runtime.evaluate', { expression: 'document.title' })).result.value;
}
console.log(title.startsWith('RESULT') ? title : 'TIMEOUT（RESULT が出ませんでした）');
if (logs.length) console.log(logs.join('\n'));
sock.close(); p.kill();
await sleep(500);
try { rmSync(work, { recursive: true, force: true }); } catch { /* Edge がまだ掴んでいる */ }
process.exit(0);
