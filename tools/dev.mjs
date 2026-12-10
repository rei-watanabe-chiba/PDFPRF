// 開発サーバー：node tools/dev.mjs [ポート]（npm run dev。既定 8766）
//   http://localhost:8766/pc/?src=../samples/sample.pdf      … PC 版
//   http://localhost:8766/iphone/?src=../samples/sample.pdf  … iPhone 版（Chrome の開発者ツールでスマホ表示にすると同じ画面）
// ビルドなしで、packages/・apps/ の変更がそのまま反映される（ブラウザを再読み込み）。HTML は端末ごとにその場で組み立てる。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { composePage, root } from './lib/page.mjs';

const port = +(process.argv[2] || process.env.PORT || 8766);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.pdf': 'application/pdf', '.json': 'application/json', '.svg': 'image/svg+xml' };
const APPS = ['pc', 'iphone'];

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const path = decodeURIComponent(url.pathname);
    const app = APPS.find((a) => path === `/${a}` || path === `/${a}/` || path === `/${a}/index.html`);
    if (path === `/pc` || path === `/iphone`) { res.writeHead(301, { Location: path + '/' + url.search }); return res.end(); }
    if (app) {
      const html = composePage(app, {
        head: `<link rel="stylesheet" href="/packages/core/style.css">\n<link rel="stylesheet" href="/apps/${app}/style.css">`,
        scripts: `<script src="/node_modules/pdf-lib/dist/pdf-lib.min.js"></script>\n<script type="module" src="/apps/${app}/main.js"></script>`,
      });
      res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store' });
      return res.end(html);
    }
    const pwa = path.match(/^\/iphone\/([\w.-]+\.(?:png|webmanifest))$/); // ホーム画面用のアイコン・設定
    if (pwa) { res.writeHead(200, { 'Content-Type': pwa[1].endsWith('.png') ? 'image/png' : 'application/manifest+json' }); return res.end(await readFile(join(root, 'apps/iphone/pwa', pwa[1]))); }
    if (path === '/') { res.writeHead(200, { 'Content-Type': TYPES['.html'] }); return res.end('<meta charset="utf-8"><a href="/pc/">PC版</a> / <a href="/iphone/">iPhone版</a>'); }
    const file = join(root, normalize(path));
    if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch {
    res.writeHead(404); res.end('not found');
  }
}).listen(port, () => console.log(`http://localhost:${port}/pc/  http://localhost:${port}/iphone/`));
