// ユーザーテスト用の単一HTMLを作る： node tools/usertest.mjs  →  testdata/usertest.html（git管理外）
// 配布版（dist）に、ダミー原稿 testdata/manuscript.pdf を起動時に開くスクリプトと、公開ページ（claude.ai のアーティファクト）
// の制限に合わせた置き換えを足す。アプリ本体は変えない。先に node build.mjs pc で dist を最新にしておくこと
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './lib/page.mjs';

const pdf = readFileSync(join(root, 'testdata/manuscript.pdf')).toString('base64');
const shim = `<script>
(() => {
  // 公開ページでは確認ダイアログが出ず、いつも「キャンセル」になるので、「OK」として進める
  window.confirm = () => true;
  // 公開ページではブラウザの保存ができないので、claude.ai の保存機能（downloads）を使う
  if (window.claude?.use) {
    const ready = window.claude.use('downloads');
    window.showSaveFilePicker = async ({ suggestedName }) => ({
      name: suggestedName,
      createWritable: async () => ({
        write: async (bytes) => {
          try {
            const d = await ready;
            if (!d) throw new Error('unavailable');
            await d.save({ filename: suggestedName, data: new Blob([bytes], { type: 'application/pdf' }) });
          } catch (err) { throw Object.assign(new Error(err.message || err.code), { name: 'AbortError' }); }
        },
        close: async () => {},
      }),
    });
  }
  addEventListener('load', () => {
    const bytes = Uint8Array.from(atob('${pdf}'), (c) => c.charCodeAt(0));
    const start = () => (window.__proof ? window.__proof.openBytes(bytes, 'ダミー原稿.pdf') : setTimeout(start, 50));
    start();
  });
})();
</script>`;
const meta = '<meta name="claude:search" content="PDF校正ツールのユーザーテスト版です。架空の広報紙のダミー原稿が開いた状態で始まり、校正指示や注記を書き込んで操作を試せます。">';
let html = readFileSync(join(root, 'dist/pc/PDF校正ツール.html'), 'utf8');
html = html.replace('<title>PDF校正ツール</title>', () => `<title>PDF校正ツール ユーザーテスト版</title>\n${meta}`);
const end = html.lastIndexOf('</body>');
html = html.slice(0, end) + shim + '\n' + html.slice(end);
// 公開サーバーは置換文字（U+FFFD）そのものを受け付けないので、スクリプト内の同じ意味の書き方にする
html = html.replaceAll('\uFFFD', '\\uFFFD');
writeFileSync(join(root, 'testdata/usertest.html'), html);
console.log('testdata/usertest.html', (html.length / 1048576).toFixed(1) + ' MB');
