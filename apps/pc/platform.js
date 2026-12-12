// PC 版の端末固有の処理。共通コア（packages/core/app.js）の既定がPCの動きなので、画面の組み替えだけをここで行う。
// 画面：左＝ページ一覧（畳める）／右＝上に「オブジェクト」「書式」のタブ、下にレイヤー一覧
// 使えるフック：setup・showGroup・reorder・toolTap・syncMode・beforeAltToggle・onOpened・init（packages/core/app.js の startApp を参照）
const $ = (s) => document.querySelector(s);

function layout() {
  const left = $('#left'), right = $('#right');
  const ctx = [...left.querySelectorAll(':scope > section.ctx')];
  const style = $('#secStyle'), title = $('#panelTitle');
  // 右：上段（オブジェクト／書式のタブ＋中身）と、下段（レイヤー）
  const top = document.createElement('div');
  top.id = 'rtop';
  top.innerHTML = '<div id="otabs" role="tablist"><button type="button" data-o="obj" role="tab" class="on">オブジェクト</button><button type="button" data-o="fmt" role="tab">書式</button></div><div id="objPane" class="opane"></div><div id="fmtPane" class="opane" hidden></div>';
  right.prepend(top);
  const obj = $('#objPane'), fmt = $('#fmtPane');
  obj.append(title, ...ctx.filter((s) => s !== style));
  fmt.append(style);
  top.querySelectorAll('#otabs button').forEach((b) => {
    b.onclick = () => {
      top.querySelectorAll('#otabs button').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
      obj.hidden = b.dataset.o !== 'obj'; fmt.hidden = b.dataset.o !== 'fmt';
    };
  });
  // 左：校正者名とページ一覧
  const thumbs = $('#thumbs'), hint = $('#rtabPages .hint');
  const pages = document.createElement('div');
  pages.id = 'pagePane';
  pages.innerHTML = '<div class="phead"><span>ページ</span><button type="button" id="pageFold" title="ページ一覧を畳む／開く">‹</button></div><div id="pageBody"></div>';
  left.append(pages);
  $('#pageBody').append(thumbs, hint);
  $('#pageFold').onclick = () => { const c = left.classList.toggle('closed'); $('#pageFold').textContent = c ? '›' : '‹'; };
  document.body.classList.add('pcLayout');
}

export default {
  setup() { layout(); },
};
