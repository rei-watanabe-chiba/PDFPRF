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

// 案：[見出し, アイコン, 補足]。ツール名は「線引き」で固定（長押しで選ぶと、ツールバーのアイコンと小さい文字が切り替わる）
const PATTERNS = [
  ['1　文字の行に線（取消線と下線）', '<g opacity=".45" stroke-width="1.6"><path d="M3 4h6M11 4h6M3 9.5h5M10 9.5h7M3 15h7M12 15h5"/></g><path d="M2.5 9.5h15M2.5 17.5h15" stroke-width="1.9"/>', '文字の行を薄く描き、2本の線（取消線・下線）だけを濃く。字の絵を使わないので、赤字修正の「字＋線」と区別できる'],
  ['2　定規と線', '<rect x="2.5" y="3.5" width="15" height="6" rx="1"/><path d="M5.5 3.5v2.5M8.5 3.5v3.5M11.5 3.5v2.5M14.5 3.5v3.5"/><path d="M3 14h14M3 17.5h9"/>', '「線を引く」道具＝定規。マーカーの鉛筆形とも重ならない'],
  ['3　「A」に取消線と下線', '<path d="M5 14L10 3.5 15 14M7 10.5h6" stroke-width="1.5"/><path d="M2.5 9.5h15M2.5 17.5h15" stroke-width="1.7"/>', 'ワープロの書式ボタンのイメージ（英字Aなので「字」と別物）。2本線で両方入っていると分かる'],
  ['4　端点のある2本線', '<path d="M3.5 7h13M3.5 15h13"/><rect x="2" y="5.5" width="3" height="3" rx=".5" style="fill:#fff"/><rect x="15" y="5.5" width="3" height="3" rx=".5" style="fill:#fff"/><rect x="2" y="13.5" width="3" height="3" rx=".5" style="fill:#fff"/><rect x="15" y="13.5" width="3" height="3" rx=".5" style="fill:#fff"/>', '線の両端に□ハンドル（線を「引く・直す」感じ）。図形の「線」と見分けにくいのが難点'],
  ['5　「U」と「S」を重ねて太線2本', '<path d="M3 3.5v5a3 3 0 006 0v-5" stroke-width="1.4"/><path d="M17 4.5c-.5-1-1.4-1.4-2.5-1.4-1.5 0-2.6.8-2.6 2 0 2.5 5.4 1.5 5.4 4 0 1.3-1.2 2.2-2.8 2.2-1.3 0-2.3-.6-2.9-1.4" stroke-width="1.4"/><path d="M2.5 11.5h15M2.5 17.5h15" stroke-width="1.9" opacity=".9"/>', '上段に下線の「U」と取消線の「S」、下に線。英字で一目で通じるが細かい'],
  ['6　文字カーソルに下線', '<path d="M8 3.5h4M10 3.5v10M8 13.5h4" stroke-width="1.5"/><path d="M2.5 9.5h4M13.5 9.5h4" stroke-width="1.9"/><path d="M2.5 17.5h15" stroke-width="1.9"/>', '文字を選ぶ「I」カーソルの左右に取消線、その下に下線。文字に対する操作という意味が出る'],
];
const tb = (icon, label, on, grp) => `<button class="tb${on ? ' on' : ''}${grp ? ' grp' : ''}">${svg(icon)}<span class="tl">${label}</span></button>`;
const card = ([t, icon, note]) => `<div class="m-card"><div class="m-cap">${t}</div>
  <div class="m-wrap"><nav id="toolbox" class="m-tool">
    ${tb(ICONS.fix, '修正')}${tb(ICONS.insert, '挿入')}${tb(icon, '線引き', true, true)}${tb(ICONS.note, '付箋')}
  </nav>
  <div id="flyout" class="m-fly"><button>${svg(ICONS.highlight)}<span>マーカー</span><kbd>M</kbd></button><button class="cur">${svg(icon)}<span>線引き</span><kbd>U</kbd></button></div></div>
  <div class="m-big">${svg(icon)}<span>拡大</span>${svg(ICONS.highlight)}<span>マーカー</span></div>
  <div class="m-note">${note}</div></div>`;
// 全ツールの確認表（アイコン・グループ名・ツール名・キー）。GROUPS は src/app.js から読む
const GROUPS = new Function(`return ${appSrc.match(/const GROUPS = (\[[\s\S]*?\n\]);/)[1]}`)();
const NOTE = {
  select: '', direct: '選択とほぼ同じ絵で区別しにくいが、Adobe系の慣例どおり',
  text: '「引出し線」にしてもツールバーの絵は同じ「T」',
  line: '※「線引き」と名前が近く、紛らわしい（案：図形の線は「直線」）', symbol: '絵はテキストの引出し線と似る。ボタン名は「指示」だが、ツール名は「校正指示」',
  fix: '絵は「字＋取消線」。ボタン名は「修正」だが、ツール名は「赤字修正」', insert: '', highlight: '絵は蛍光ペン（鉛筆形）。線引きの絵と形が似ないように', underline: '線引きの絵は赤字修正の「字＋取消線」と重ならないものに', note: '',
};
const rows = GROUPS.flatMap((g) => g.items.map(([id, name, key], i) => `<tr><td>${svg(ICONS[id])}</td><td>${g.items.length > 1 ? (id === 'direct' ? 'ダイレクト' : name) : g.short}</td><td>${name}</td><td>${key.toUpperCase()}</td><td>${g.items.length > 1 ? '長押しで切替' : ''}</td><td>${NOTE[id] || NOTE[g.id] || ''}</td></tr>`)).join('');
const toolbar = GROUPS.map((g) => tb(ICONS[g.items[0][0]], g.items.length > 1 ? (g.items[0][0] === 'direct' ? 'ダイレクト' : g.items[0][1]) : g.short, g.id === 'mark', g.items.length > 1)).join('');
const page = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>線引きツールのアイコン案と、全ツールの文言確認（個別モック）</title>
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
.m-t { border-collapse: collapse; font-size: 12px; background: #fff; } .m-t th, .m-t td { border: 1px solid #c9ced6; padding: 4px 8px; text-align: left; } .m-t th { background: #f1f3f6; }
.m-t svg { width: 22px; height: 22px; fill: none; stroke: #222; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
h2 { font-size: 15px; margin: 24px 0 10px; }
</style></head><body>
<h1>線引きツールのアイコン案と、全ツールの文言確認（個別モック）</h1>
<p class="m-s">ツール名は「線引き」。長押しでマーカーと切り替えると、ツールバーのアイコンと小さい文字も切り替わります（案では、選択中のボタンがその状態）。下に、全ツールのアイコンと文言の一覧も付けました。</p>
<h2>線引きのアイコン案</h2><div class="m-row">${PATTERNS.map(card).join('')}</div>
<h2>全ツールのアイコン・文言の確認（今の状態）</h2>
<div class="m-wrap" style="gap:20px"><nav id="toolbox" class="m-tool">${toolbar}</nav>
<table class="m-t"><tr><th>絵</th><th>ボタンの小さい文字</th><th>ツール名</th><th>キー</th><th></th><th>気づいた点</th></tr>${rows}</table></div>
</body></html>`;
fs.mkdirSync(path.join(root, 'mock-linetool'), { recursive: true });
fs.writeFileSync(path.join(root, 'mock-linetool/index.html'), page);
console.log('mock-linetool/index.html', Math.round(page.length / 1024) + 'KB');
