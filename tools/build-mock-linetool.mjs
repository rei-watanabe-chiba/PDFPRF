// 「下線・取消線」ツールの名前とアイコン案の個別モック： node tools/build-mock-linetool.mjs  →  mock-linetool/index.html（git管理外）
// ツールバーの見た目は src/style.css、既存のアイコンは src/app.js の ICONS をそのまま使う。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
const ICONS = new Function(`return ${appSrc.match(/const ICONS = (\{[\s\S]*?\n\});/)[1]}`)();
const svg = (body) => `<svg viewBox="0 0 20 20">${body}</svg>`;
const T = (body) => `<text x="10" y="14" font-size="12" text-anchor="middle" font-family="Yu Gothic UI,Meiryo,sans-serif" style="fill:currentColor;stroke:none">字</text>${body}`;

// 案ごとの [グループ名（ツールバーの小さい文字）, ツール名, アイコン, 補足]
const NEW = {
  cur: ICONS.underline,
  uS: '<path d="M6 3.5v6.5a4 4 0 008 0V3.5M4 17h12M2.5 10h15" stroke-width="1.4"/>',
  kanji2: T('<path d="M3 9.5h14M3 17h14" stroke-width="1.5"/>').replace('y="14"', 'y="13.5"'),
  kanjiStrike: T('<path d="M3 10h14" stroke-width="1.6"/>'),
  uAndS: '<path d="M2.5 3.5v5.5a2.7 2.7 0 005.4 0V3.5M2 15.5h6.5" stroke-width="1.5"/><path d="M17.3 5c-.6-1-1.6-1.4-2.9-1.4-1.6 0-2.8.9-2.8 2.1 0 2.7 5.8 1.6 5.8 4.4 0 1.4-1.3 2.4-3 2.4-1.4 0-2.5-.6-3.1-1.5M10.5 9.8h8" stroke-width="1.4"/>',
  pen: '<path d="M12.5 3l4.5 4.5-7.5 7.5H5v-4.5z"/><path d="M3 17.5h14"/>',
  kanjiUnder: T('<path d="M3 17h14" stroke-width="1.6"/><path d="M3 9.5h14" stroke-width="1.6" stroke-dasharray="2 2"/>'),
};
const PATTERNS = [
  ['A　現状の下線アイコンのまま', 'マーカー', '下線・取消線', NEW.cur, '名前だけ変える最小の案。アイコンは下線の「U」で、取消線が入っていることは名前で伝える'],
  ['B　「U」に下線と取消線を重ねる', 'マーカー', '下線・取消線', NEW.uS, '今のアイコンの延長。1つの形に両方の線が入る。線が込み合って小さいと潰れやすい'],
  ['C　「字」に取消線と下線', 'マーカー', '下線・取消線', NEW.kanji2, '赤字修正の「字」と同じ描き方で、文字に線が2本。日本語の画面に合い、意味が分かりやすい'],
  ['D　「U」と「S」を並べる', 'マーカー', '下線・取消線', NEW.uAndS, '下線（U）と取消線（S）を並べて「2つとも使える」ことを示す。英字なので一目で伝わる'],
  ['E　鉛筆で線を引く', 'マーカー', '線引き', NEW.pen, '名前を「線引き」にして、下線・取消線に限らない総称に。アイコンは線を引く鉛筆。ただしマーカーのアイコンも鉛筆形なので、並ぶと区別しにくい'],
  ['F　「字」に取消線（選んだ種類で変わる）', 'マーカー', '下線・取消線', NEW.kanjiStrike, '選んでいる種類に合わせてアイコンが変わる案（下線のとき「字＋下線」、取消線のとき「字＋取消線」）。名前は共通'],
];
const tb = (icon, label, on, grp) => `<button class="tb${on ? ' on' : ''}${grp ? ' grp' : ''}">${svg(icon)}<span class="tl">${label}</span></button>`;
const card = ([t, grp, name, icon, note]) => `<div class="m-card"><div class="m-cap">${t}</div>
  <div class="m-wrap"><nav id="toolbox" class="m-tool">
    ${tb(ICONS.fix, '修正')}${tb(ICONS.insert, '挿入')}${tb(icon, grp, true, true)}${tb(ICONS.note, '付箋')}
  </nav>
  <div id="flyout" class="m-fly"><button>${svg(ICONS.highlight)}<span>マーカー</span><kbd>M</kbd></button><button class="cur">${svg(icon)}<span>${name}</span><kbd>U</kbd></button></div></div>
  <div class="m-big">${svg(icon)}<span>左パネルの見出し：<b>${name}</b></span></div>
  <div class="m-note">${note}</div></div>`;
const page = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>下線・取消線ツールの名前とアイコン案（個別モック）</title>
<style>${css}</style>
<style>
html, body { display: block !important; height: auto !important; overflow: auto !important; background: #e5e7eb; }
body { margin: 0; padding: 18px; font-family: "Yu Gothic UI", "Meiryo", sans-serif; color: #222; }
h1 { font-size: 18px; margin: 0 0 4px; } .m-s { margin: 0 0 14px; font-size: 12px; color: #555; }
.m-row { display: flex; flex-wrap: wrap; gap: 18px; align-items: flex-start; }
.m-card { width: 250px; background: #fff; border-radius: 6px; padding: 10px; } .m-cap { font-size: 12px; font-weight: bold; margin-bottom: 8px; min-height: 32px; }
.m-wrap { display: flex; gap: 6px; align-items: flex-start; }
#toolbox.m-tool { height: auto; border-radius: 6px; flex: none; }
#flyout.m-fly { position: static; margin-top: 88px; }
.m-big { display: flex; align-items: center; gap: 10px; margin-top: 10px; font-size: 12px; }
.m-big svg { width: 44px; height: 44px; fill: none; stroke: #222; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; background: #f3f5f8; border-radius: 6px; padding: 4px; }
.m-note { font-size: 11px; color: #555; margin-top: 8px; line-height: 1.5; }
</style></head><body>
<h1>下線・取消線ツールの名前とアイコン案（個別モック）</h1>
<p class="m-s">マーカーとセットのツールに、下線と取消線の両方を入れたため、名前とアイコンの案です。左は実際の縦型ツールバー（このツールを選択中）と、長押しで出る候補、下は拡大したアイコンです。ツールバーの小さい文字（グループ名）は「マーカー」のまま変えていません。</p>
<div class="m-row">${PATTERNS.map(card).join('')}</div>
</body></html>`;
fs.mkdirSync(path.join(root, 'mock-linetool'), { recursive: true });
fs.writeFileSync(path.join(root, 'mock-linetool/index.html'), page);
console.log('mock-linetool/index.html', Math.round(page.length / 1024) + 'KB');
