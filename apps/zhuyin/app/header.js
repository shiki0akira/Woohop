/*
 * 遊戲頁與玩法頁共用的小工具：手動送 page_view。
 * 導覽（語言選單）用 Woohop 全站的 site.js，遊戲內頂欄用 game.js。
 */
(function () {
  'use strict';

  // 遊戲頁的 page_view 由 app.js 依畫面送（首頁、出題、加入、房間各算一次）
  // 主辦密語 h、玩家 token p 是登入用的，不能送進 GA（看得到報表的人就能進主辦頁）
  function safeSearch() {
    var q = new URLSearchParams(location.search);
    q.delete('h');
    q.delete('p');
    var s = q.toString();
    return s ? '?' + s : '';
  }

  window.trackPageView = function (path) {
    if (typeof gtag !== 'function') return;
    // 網址的參數（utm、?room=）要留著，GA4 才算得出流量來源。
    // 先 set 再送：之後的 user_engagement 和自訂事件才會記到這個畫面，
    // 不然停留時間全算在進站的那一頁、其他畫面都是 0 秒
    var page = {
      page_title: document.title,
      page_location: location.origin + path + safeSearch(),
    };
    gtag('set', page);
    gtag('event', 'page_view', page);
  };
})();
