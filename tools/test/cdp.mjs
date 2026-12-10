// 配布版（単一HTML）を headless Edge に開いてテスト用スクリプトを実行する共通処理。
// ポートは Edge に空いている番号を選ばせる（番号を決め打ちすると、残っていた前回の画面につながって古い結果を返すため）。
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EDGES = [process.env.EDGE, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'];

// test：ページ内で実行する本体（async 関数の中に入る）。終わったら document.title を 'RESULT…' にする（しなければここで付ける）
// 返り値 { title, result（window.__result）, logs（コンソール）, at（最後に実行していた場所）}
export async function runPage(test, { timeout = 60000, onLog } = {}) {
  const exe = EDGES.find((x) => x && existsSync(x));
  if (!exe) throw new Error('Edge が見つかりません。環境変数 EDGE に実行ファイルのパスを指定してください');
  const work = mkdtempSync(join(tmpdir(), 'proof-cdp-'));
  const profile = join(work, 'prof');
  const html = join(work, 'test.html');
  // 読み込み前から例外と console.error を集める
  const pre = `<script>window.__errs=[];addEventListener('error',e=>__errs.push('error: '+(e.error?.stack||e.message)));addEventListener('unhandledrejection',e=>__errs.push('reject: '+(e.reason?.stack||e.reason)));{const ce=console.error;console.error=(...a)=>{__errs.push('console.error: '+a.map(x=>x?.stack||x).join(' '));ce(...a)}}</script>`;
  const body = test.replace(/<\/script/gi, '<\\/script'); // テスト内の文字列でスクリプトが途切れないように
  const src = readFileSync(join(root, 'dist/pc/PDF校正ツール.html'), 'utf8').replace(/<meta charset="utf-8">/i, (m) => m + pre);
  writeFileSync(html, `${src}\n<script>window.addEventListener('load',()=>setTimeout(async()=>{try{\n${body}\n}catch(e){window.__result={fatal:String(e.stack||e)};document.title='RESULT ERR '+e.message}if(!document.title.startsWith('RESULT'))document.title='RESULT'},1500));</script>\n`);

  const p = spawn(exe, ['--headless=new', '--disable-gpu', ...(process.platform === 'win32' ? [] : ['--no-sandbox']), '--no-first-run', '--window-size=1400,950', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
  const logs = [];
  let sock;
  try {
    let port;
    for (let i = 0; i < 80 && !port; i++) {
      await sleep(250);
      try { port = +readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { /* 起動待ち */ }
    }
    if (!port) throw new Error('Edge を起動できませんでした');
    let ws;
    for (let i = 0; i < 40 && !ws; i++) {
      try { ws = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page')?.webSocketDebuggerUrl; } catch { /* 起動待ち */ }
      if (!ws) await sleep(250);
    }
    sock = new WebSocket(ws);
    let id = 0; const pend = new Map();
    sock.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result); pend.delete(d.id); }
      else if (d.method === 'Runtime.consoleAPICalled') { const line = d.params.type + ': ' + d.params.args.map((a) => a.value ?? a.description).join(' '); logs.push(line); onLog?.(line); }
      else if (d.method === 'Runtime.exceptionThrown') logs.push('EXC: ' + JSON.stringify(d.params.exceptionDetails).slice(0, 400));
    };
    await new Promise((r) => (sock.onopen = r));
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); sock.send(JSON.stringify({ id: i, method, params })); });
    // 画面が固まると応答がなくなるので、待つ時間を区切る
    const ev = (x) => Promise.race([send('Runtime.evaluate', { expression: x, returnByValue: true }).then((r) => r?.result?.value), sleep(10000).then(() => undefined)]);
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setFocusEmulationEnabled', { enabled: true }); // 画面がなくても、実際の操作と同じくフォーカスの移動が起きるように
    await send('Page.navigate', { url: pathToFileURL(html).href });
    let title = '', at = '';
    const t0 = Date.now();
    while (!title.startsWith('RESULT') && Date.now() - t0 < timeout) {
      await sleep(500);
      title = (await ev('document.title')) || '';
      at = (await ev('window.__at || ""')) || at;
    }
    const result = title.startsWith('RESULT') ? JSON.parse((await ev('JSON.stringify(window.__result ?? null)')) || 'null') : null;
    await Promise.race([send('Browser.close'), sleep(3000)]);
    return { title: title.startsWith('RESULT') ? title : 'TIMEOUT', result, logs, at };
  } finally {
    sock?.close();
    await sleep(500);
    // 起動した Edge が残らないように、子プロセスごと終了する
    if (p.exitCode === null) {
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' });
      else p.kill();
    }
    await sleep(500);
    try { rmSync(work, { recursive: true, force: true }); } catch { /* Edge がまだ掴んでいる */ }
  }
}
