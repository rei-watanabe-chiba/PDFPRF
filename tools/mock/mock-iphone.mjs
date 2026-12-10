// iPhone 版のレイアウト・操作の案（個別モック）： node tools/mock/mock-iphone.mjs  →  mock/iphone/index.html（git管理外）
// 全体モック（tools/mock/mock.mjs）とは別のアーティファクト。案が決まって実装したら削除してよい。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// ---- 部品 -------------------------------------------------------------
const lines = [
  '第3章　校正の流れ',
  '原稿を受け取ったら、まず全体を<span class="st">ざっと</span><i class="tr">トル</i>読み、',
  '誤字脱字を<span class="mk">確認します。</span>次に表記<span class="cr">∧<i>の</i></span>',
  '揺れを揃え、体裁の指示を入れます。',
  '指示は赤字で、元の文字の近くに書き込み',
  'ます。迷ったときは「要確認」と記します。',
  '最後に全体をもう一度通して読み、見落と',
  'しがないかを確かめてから、書き出します。',
];
const page = (extra = '') => `<div class="pg">${lines.map((l, i) => `<div class="ln${i === 0 ? ' h' : ''}">${l}</div>`).join('')}${extra}</div>`;

const top = (title = '原稿_第3校.pdf') => `<div class="top"><span class="b">‹</span><span class="ti">${title}<small>3 / 12</small></span><span class="b">↶</span><span class="b">↷</span><span class="b">⬆</span></div>`;

// dock: 描く の状態と、いま選んでいるツール名
const dock = ({ draw = false, tool = '校正', on = '' } = {}) => `<div class="dock">
  <button class="${on === '校正' ? 'on' : ''}">✎<small>校正</small></button>
  <button class="${on === '注記' ? 'on' : ''}">▭<small>注記</small></button>
  <button class="mode ${draw ? 'live' : ''}"><b>${draw ? '描く' : '選択'}</b><small>${draw ? tool : 'スクロール'}</small></button>
  <button class="${on === 'レイヤー' ? 'on' : ''}">☰<small>レイヤー</small></button>
  <button>⋯<small>ファイル</small></button>
</div>`;

const grab = (title, right = '') => `<div class="grab"></div><div class="sh">${title}<span>${right}</span></div>`;
const chips = (arr, on) => arr.map((c, i) => `<button class="chip${i === on ? ' on' : ''}">${c}</button>`).join('');
const seg = (arr, on) => `<div class="seg">${arr.map((c, i) => `<button class="${i === on ? 'on' : ''}">${c}</button>`).join('')}</div>`;

const proofSheet = () => `<div class="sheet half">${grab('校正ツール', '✕')}
  <div class="r"><label>示し方</label>${seg(['なし', '囲み', '線'], 0)}</div>
  <div class="r"><label>入れ方</label>${seg(['直書き', '引出し線'], 0)}</div>
  <div class="tabs">${chips(['修正', '体裁', '削除', '挿入', '登録'], 1)}</div>
  <div class="grid">${chips(['アキ', 'ツメ', '改行', '字下げ', '行頭そろえ', '行末そろえ', '段落', '小文字'], 0)}</div>
</div>`;

const propSheet = () => `<div class="sheet half">${grab('選択中：取消線＋トル', '🗑')}
  <div class="r"><label>色</label><div class="sw"><i style="background:#d22"></i><i style="background:#1d5fd1"></i><i style="background:#171"></i><i style="background:#222"></i></div></div>
  <div class="r"><label>太さ</label>${seg(['細', '中', '太'], 1)}</div>
  <div class="r col"><label>内容（赤字）</label><div class="ta">トル</div></div>
  <div class="r"><button class="small">複製</button><button class="small">最前面</button><button class="small">コメント</button></div>
</div>`;

const layerSheet = () => `<div class="sheet half">${grab('レイヤー', '✕')}
  <div class="ly on"><span>👁</span>校正（赤）<small>12件</small></div>
  <div class="ly"><span>👁</span>確認（青）<small>3件</small></div>
  <div class="ly off"><span>⊘</span>前回の指摘<small>8件</small></div>
  <div class="r"><button class="small">＋ レイヤー追加</button></div>
</div>`;

const phone = (cls, inner, cap, note) => `<figure class="fg"><div class="phone ${cls}"><div class="sb"><span>9:41</span><span>●●● ▮</span></div>${inner}<div class="hi"></div></div><figcaption><b>${cap}</b>${note}</figcaption></figure>`;

// ---- 縦持ち -----------------------------------------------------------
const P = [
  phone('', `${top()}<div class="view">${page()}</div>${dock()}`,
    'P1　開いた直後（選択・スクロール）',
    '1本指＝スクロール、2本指＝拡大縮小。注釈をタップで選択。下の中央ボタンが「選択／描く」の切り替え（今のAlt固定ボタン）。'),
  phone('', `${top()}<div class="view">${page('<div class="sel"></div>')}<div class="selt"></div><div class="bar"><button>取消線</button><button>トル</button><button>マーカー</button><button>挿入記号</button></div></div>${dock()}`,
    'P2　長押しで文字を選ぶ',
    '本文を長押し→そのままなぞると文字選択（ふだんの選択モード）。離すと上に「取消線・トル…」のバーが出て、1タップで校正指示になる（デスクトップの Alt＋ドラッグ相当）。'),
  phone('draw', `${top()}<div class="view up">${page()}</div><div class="toast">描く：校正 ― 1本指で指示、2本指でスクロール</div>${proofSheet()}${dock({ draw: true, on: '校正' })}`,
    'P3　描くモード＋校正パネル',
    '校正ボタンで下からパネルが半分の高さで出る（上へ引くと全画面、下へ引くと細く）。パネルを出すと、PDFは対象が見える位置へ自動で上にずれる。描くモード中は青い枠。'),
  phone('draw', `${top()}<div class="view">${page('<div class="loupe"><div class="lz">ざっと<i></i></div></div><div class="finger"></div>')}</div>${dock({ draw: true, on: '校正' })}`,
    'P4　描いている最中（ルーペ）',
    '指で隠れる所を、指の少し上に出す拡大ルーペで見せる。指を離した位置に確定。位置がずれたら、あとから選択して動かせる。'),
  phone('', `${top()}<div class="view up">${page('<div class="sel"></div>')}</div>${propSheet()}${dock()}`,
    'P5　注釈をタップ（選択）',
    '選ぶと下に「選択中」のシートが出る。色・太さ・内容の入力と、削除（🗑）。内容欄を押すとキーボードが出て、シートごと上に持ち上がる。'),
  phone('', `${top()}<div class="view up">${page()}</div>${layerSheet()}${dock({ on: 'レイヤー' })}`,
    'P6　レイヤー',
    '表示の切り替え・追加。一覧はシートの中で縦にスクロール。'),
];

// ---- 横持ち -----------------------------------------------------------
const rail = (draw, tool) => `<div class="rail"><button>✎</button><button>▭</button><button>☰</button><i></i><button class="mode ${draw ? 'live' : ''}">${draw ? '描' : '選'}</button></div>`;
const L = [
  phone('land draw', `<div class="lw">${rail(true)}<div class="lp"><h5>校正ツール</h5>${seg(['なし', '囲み', '線'], 0)}<div class="tabs">${chips(['修正', '体裁', '削除'], 1)}</div><div class="grid">${chips(['アキ', 'ツメ', '改行', '字下げ'], 0)}</div></div><div class="vw">${page()}</div><div class="rt">▸</div></div>`,
    'L1　横持ち：ツールパネルが展開',
    '左にレール（校正・注記・レイヤー・選択/描く）。レールのボタンで左パネルが開き、PDFはその右に広く残る。右はたたんだ状態。'),
  phone('land', `<div class="lw">${rail(false)}<div class="lp"><h5>レイヤー</h5><div class="ly on"><span>👁</span>校正<small>12</small></div><div class="ly"><span>👁</span>確認<small>3</small></div></div><div class="vw s">${page('<div class="sel"></div>')}</div><div class="rp"><h5>選択中</h5>${seg(['細', '中', '太'], 1)}<div class="ta">トル</div><button class="small">🗑 削除</button></div></div>`,
    'L2　横持ち：左右とも展開',
    'レイヤー＋選択中の注釈の設定を同時に出せる。PDFの幅が足りなければ、左右どちらかを自動でたたむ。'),
];

const gest = `<table>
<tr><th></th><th>選択モード（ふだん）</th><th>描くモード（ボタンが青）</th></tr>
<tr><td>1本指で動かす</td><td>スクロール</td><td><b>描く</b>（選んだツールで）</td></tr>
<tr><td>2本指</td><td colspan="2">拡大縮小・スクロール（どちらのモードでも）。描きかけの線は取り消して、点を残さない</td></tr>
<tr><td>タップ</td><td>注釈を選択（指の太さを見込んで約44px以内）</td><td>ツール固有（挿入記号を置く、など）。既存の注釈の上でも新しく描く</td></tr>
<tr><td>長押し（約0.4秒）</td><td>本文：文字選択→指示バー ／ 注釈：選択＋メニュー</td><td>既存の注釈：その間だけ選択（Alt を押すのと同じ）</td></tr>
<tr><td>選択中の注釈をドラッグ</td><td colspan="2">移動・ハンドルで拡大縮小（ここだけ指が画面のスクロールにならない）</td></tr>
<tr><td>切り替えボタン</td><td colspan="2">タップで 選択⇔描く。<b>長押しで「1回描いたら選択に戻る」</b>（単発）に変更</td></tr>
</table>`;

const css = `
*{box-sizing:border-box} body{margin:0;padding:18px;background:#e5e7eb;font-family:-apple-system,"Hiragino Sans","Yu Gothic UI",sans-serif;color:#222}
h1{font-size:19px;margin:0 0 4px} h2{font-size:15px;margin:26px 0 8px} .s{font-size:12px;color:#555;margin:0 0 10px;line-height:1.6}
.row{display:flex;flex-wrap:wrap;gap:22px;align-items:flex-start} .fg{margin:0;width:300px} .fg:has(.land){width:640px}
figcaption{font-size:11.5px;line-height:1.55;color:#444;margin-top:8px} figcaption b{display:block;font-size:12.5px;color:#111;margin-bottom:2px}
.phone{position:relative;width:300px;height:620px;border:8px solid #14161a;border-radius:38px;background:#8a9099;overflow:hidden;font-size:11px;display:flex;flex-direction:column}
.phone.land{width:640px;height:310px;border-radius:30px}
.sb{height:24px;background:#fff;display:flex;justify-content:space-between;padding:6px 18px 0;font-size:10px;font-weight:700;flex:none}
.land .sb{display:none}
.hi{position:absolute;bottom:4px;left:50%;width:90px;height:4px;margin-left:-45px;border-radius:2px;background:#111;z-index:9}
.top{height:40px;background:#fff;border-bottom:1px solid #d5d9de;display:flex;align-items:center;padding:0 6px;gap:2px;flex:none}
.top .ti{flex:1;font-weight:700;font-size:11.5px;padding-left:4px;display:flex;flex-direction:column;line-height:1.2} .top small{font-weight:400;color:#777;font-size:9.5px}
.b{width:30px;text-align:center;font-size:15px;color:#1d5fd1}
.view{flex:1;overflow:hidden;position:relative;padding:16px 0 0;transition:none} .view.up .pg{margin-top:-24px}.view.up{padding-top:0}
.pg{width:238px;margin:0 auto;background:#fff;padding:16px 14px;box-shadow:0 1px 6px #0006;min-height:340px;position:relative}
.ln{font-size:9.5px;line-height:19px;white-space:nowrap;position:relative} .ln.h{font-weight:700;font-size:11px;margin-bottom:6px}
.st{text-decoration:line-through;text-decoration-color:#d22;text-decoration-thickness:1.5px} .tr{color:#d22;font-size:8px;font-style:normal;margin-left:1px;position:relative;top:-7px}
.mk{background:#ffe55c} .cr{color:#d22;position:relative;font-weight:700} .cr i{position:absolute;top:-9px;left:-2px;font-size:8px;font-style:normal;white-space:nowrap}
.sel{position:absolute;left:78px;top:52px;width:62px;height:18px;border:1px dashed #1d5fd1}
.sel::before,.sel::after{content:"";position:absolute;width:7px;height:7px;background:#fff;border:1.5px solid #1d5fd1}.sel::before{left:-4px;top:-4px}.sel::after{right:-4px;bottom:-4px}
.selt{position:absolute;left:62px;top:64px;width:86px;height:16px;background:#7aa8f088;z-index:2}.bar{position:absolute;left:40px;top:34px;display:flex;background:#2f3338;border-radius:8px;box-shadow:0 2px 8px #0005;z-index:3}
.bar button{background:none;border:0;color:#fff;font-size:10px;padding:7px 8px;border-right:1px solid #ffffff22} .bar button:last-child{border:0}
.dock{height:62px;background:#2f3338;display:flex;justify-content:space-around;align-items:center;padding:0 4px 10px;flex:none;position:relative;z-index:6}
.dock button{background:none;border:0;color:#d7dbe0;font-size:16px;display:flex;flex-direction:column;align-items:center;gap:0;width:48px;line-height:1.1} .dock small{font-size:8.5px}
.dock button.on{color:#7fb0ff}
.dock .mode{width:62px;height:46px;border-radius:12px;background:#fff;color:#222;margin-top:-4px;border:2px solid #cfd4da} .dock .mode b{font-size:14px}.dock .mode small{font-size:8.5px;color:#666}
.dock .mode.live{background:#1d5fd1;color:#fff;border-color:#9ec0ff} .dock .mode.live small{color:#dbe7fb}
.phone.draw::after{content:"";position:absolute;inset:0;border:3px solid #1d5fd1;border-radius:30px;pointer-events:none;z-index:8}
.toast{position:absolute;top:70px;left:50%;transform:translateX(-50%);background:#000b;color:#fff;font-size:9.5px;padding:5px 9px;border-radius:7px;white-space:nowrap;z-index:5}
.sheet{position:absolute;left:0;right:0;bottom:62px;background:#fff;border-radius:14px 14px 0 0;box-shadow:0 -3px 12px #0004;padding:0 10px 10px;z-index:5;max-height:300px;overflow:hidden}
.grab{width:36px;height:4px;border-radius:2px;background:#c4c9cf;margin:6px auto 4px}
.sh{display:flex;justify-content:space-between;font-weight:700;font-size:12px;padding:2px 2px 6px}
.r{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:7px 0}.r.col{flex-direction:column;align-items:stretch;gap:3px}.r label{font-size:10.5px;color:#555}
.seg{display:flex}.seg button{border:1px solid #c9ced5;background:#fff;font-size:10.5px;padding:7px 11px;margin-left:-1px}.seg button.on{background:#dbe7fb;color:#1d5fd1;font-weight:700;border-color:#8fb0ea}
.tabs{display:flex;gap:4px;margin:8px 0;overflow:hidden}.chip{border:1px solid #c9ced5;background:#fafbfc;border-radius:16px;font-size:10.5px;padding:7px 11px;white-space:nowrap}.chip.on{background:#dbe7fb;color:#1d5fd1;border-color:#8fb0ea;font-weight:700}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}.grid .chip{border-radius:7px;text-align:center;padding:10px 2px}
.sw{display:flex;gap:10px}.sw i{width:26px;height:26px;border-radius:50%;display:block;border:2px solid #fff;box-shadow:0 0 0 1px #aaa}.sw i:first-child{box-shadow:0 0 0 2px #1d5fd1}
.ta{border:1px solid #c9ced5;border-radius:6px;padding:8px;font-size:12px;min-height:36px;background:#fff}
.small{border:1px solid #c9ced5;background:#fff;border-radius:6px;font-size:10.5px;padding:7px 10px}
.ly{display:flex;align-items:center;gap:8px;padding:11px 4px;border-bottom:1px solid #eceef1;font-size:11.5px}.ly small{margin-left:auto;color:#888}.ly.off{color:#999}
.loupe{position:absolute;left:62px;top:2px;width:76px;height:50px;border-radius:25px;background:#fff;border:2px solid #1d5fd1;box-shadow:0 2px 8px #0006;overflow:hidden;display:flex;align-items:center;justify-content:center;z-index:4}
.lz{font-size:20px;text-decoration:line-through;text-decoration-color:#d22;position:relative}.lz i{position:absolute;left:50%;top:-6px;bottom:-6px;border-left:1px solid #1d5fd1}
.finger{position:absolute;left:96px;top:70px;width:34px;height:34px;border-radius:50%;background:#1d5fd155;border:2px solid #1d5fd1;z-index:4}
.lw{flex:1;display:flex;min-height:0}.rail{width:42px;background:#2f3338;display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px 0;flex:none}
.rail button{width:32px;height:32px;border:0;background:none;color:#d7dbe0;font-size:15px}.rail i{flex:1}.rail .mode{background:#fff;color:#222;border-radius:9px;font-weight:700;font-size:12px}.rail .mode.live{background:#1d5fd1;color:#fff}
.lp,.rp{width:164px;background:#fafbfc;padding:8px;overflow:hidden;flex:none;font-size:10.5px}.rp{border-left:1px solid #d5d9de}.lp{border-right:1px solid #d5d9de}.lp h5,.rp h5{margin:0 0 6px;font-size:11px}
.lp .grid{grid-template-columns:repeat(2,1fr)} .lp .chip{padding:6px 6px}.lp .seg button{padding:6px 8px}
.vw{flex:1;overflow:hidden;padding:12px 0 0;background:#8a9099;min-width:0}.vw .pg{width:230px;min-height:300px}.vw.s .pg{width:180px;padding:12px 8px}.vw.s .ln{font-size:8px}.vw.s .sel{left:46px;top:42px;width:48px}
.rt{width:18px;background:#2f3338;color:#fff;text-align:center;padding-top:10px;flex:none}
.land.draw::after{border-radius:24px}
table{border-collapse:collapse;background:#fff;font-size:12px;line-height:1.55;width:100%;max-width:1000px}th,td{border:1px solid #d5d9de;padding:8px 10px;vertical-align:top}th{background:#f1f3f6;text-align:left}td:first-child{font-weight:700;white-space:nowrap;background:#fafbfc}
.card{background:#fff;border:1px solid #d5d9de;border-radius:8px;padding:12px 16px;max-width:1000px;font-size:12.5px;line-height:1.7}.card h3{margin:0 0 4px;font-size:13px}.card ul{margin:4px 0 0;padding-left:20px}
`;

const html = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>PDF校正ツール iPhone版 レイアウト・操作案</title>
<meta name="claude:search" content="PDF校正ツールをiPhoneで使うための画面配置と指の操作の案。縦持ちと横持ちの画面ワイヤーフレーム、選択モードと描くモードの操作表を並べて比較する。">
<style>${css}</style></head><body>
<h1>PDF校正ツール　iPhone版の案</h1>
<p class="s">縦持ちは「下の操作バー＋下から出るシート」、横持ちは「左レール＋左右に展開するパネル」。PDFを広く残すのが方針です。</p>

<h2>① 指の操作（選択⇔描くは今のAlt固定ボタンを引き継ぐ）</h2>
<div class="card" style="margin-bottom:10px"><h3>考え方</h3>
<ul><li>ふだんは<b>選択モード</b>＝普通のスマホアプリと同じ（スクロール・ピンチ・タップで選択）。<b>描くモード</b>はボタンを入れたときだけ。</li>
<li>描くモードの1本指は必ず描画。スクロールは<b>2本指</b>。誤って描く事故を防ぐため、2本目の指が付いたら描きかけは捨てる。</li>
<li>デスクトップの「Alt を押している間」は、タッチでは<b>長押し</b>に置き換える。</li></ul></div>
${gest}

<h2>②③ 縦持ち（編集できる）</h2>
<div class="row">${P.join('')}</div>

<h2>② 横持ち（パネルが展開）</h2>
<div class="row">${L.join('')}</div>

<h2>決めたいこと</h2>
<div class="card"><ul>
<li>下の操作バーの並び：校正／注記／<b>選択⇔描く（中央・大）</b>／レイヤー／ファイル。これで足りるか（手のひらはスクロールで不要になる）</li>
<li>描くモードを「1回描いたら選択に戻る（単発）」にするか、「入れっぱなし（連続）」にするか（案：既定は連続、ボタン長押しで単発）</li>
<li>指の下が隠れる問題に、ルーペ（P4）を付けるか</li>
<li>長押しで文字を選ぶ案（P2）の、指示バーの項目</li></ul></div>
</body></html>`;

fs.mkdirSync(path.join(root, 'mock/iphone'), { recursive: true });
fs.writeFileSync(path.join(root, 'mock/iphone/index.html'), html);
console.log('mock/iphone/index.html', html.length);
