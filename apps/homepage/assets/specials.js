/*
 * 特別企劃頁（2026-12-01 取代破冰組合）：畫上每張大卡的插圖和底下的 W 底紋，點「開始玩」記一筆 GA
 */
(() => {
  const { artSvg, nav, track } = window.Site;
  nav();
  document.querySelectorAll('[data-art]').forEach(el => { el.innerHTML = artSvg(el.dataset.art); });
  document.querySelectorAll('[data-w-row]').forEach(el => {
    el.innerHTML = [0, 1, 2, 3, 4, 5].map(i => `<use href="#w" x="${i * 59}" width="59" height="48" fill="${el.dataset.wRow}"/>`).join('');
  });
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-special]');
    if (a) track('special_click', { game: a.dataset.special, source: 'specials' });
  });
})();
