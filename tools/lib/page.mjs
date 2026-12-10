// 画面のHTMLを組み立てる（build.mjs と tools/dev.mjs で共通）。
//   packages/core/index.html … 共通の画面（<!--@head--> と <!--@scripts--> の場所に端末別の中身を入れる）
//   apps/<端末>/head.html     … その端末だけの <head> の中身（viewport など）
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

// head・scripts：差し込む文字列。dev のときは呼び出し側が <link>・<script type=module> を渡す
export function composePage(app, { head, scripts }) {
  const tpl = readFileSync(join(root, 'packages/core/index.html'), 'utf8');
  const own = readFileSync(join(root, `apps/${app}/head.html`), 'utf8').trim();
  return tpl.replace('<!--@head-->', () => (own ? own + '\n' : '') + head).replace('<!--@scripts-->', () => scripts);
}
