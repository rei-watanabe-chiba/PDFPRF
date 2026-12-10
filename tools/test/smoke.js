// 配布版の簡単な動作確認：空PDFを開き、テキスト注釈を書き出して読み戻す
const P = window.__proof, S = P.S;
window.confirm = () => true; // 開き直しの確認で止まらないように
const doc = await PDFLib.PDFDocument.create(); doc.addPage([400, 400]);
await P.openBytes(await doc.save(), 'smoke.pdf');
S.annots.push({ id: 'smoke1', type: 'freetext', page: 0, layer: S.activeLayer, rect: [50, 300, 200, 330], ...S.styles.freetext, text: '日本語テスト', author: 't', created: 1, modified: 1, rot: 0, align: 0 });
const { bytes } = await P.exportPdf(S.baseBytes, S.annots, S.layers, { fields: S.fields });
await new Promise((r) => setTimeout(r, 800)); // 描画が終わる前に開き直すと pdf.js 内部の未処理エラーが出るため待つ
await P.openBytes(bytes, 'smoke2.pdf');
const ok = S.annots.some((a) => a.type === 'freetext' && a.text === '日本語テスト');
document.title = 'RESULT ' + (ok ? 'OK' : 'NG') + ' ' + JSON.stringify({ annots: S.annots.length, layers: S.layers.length });
