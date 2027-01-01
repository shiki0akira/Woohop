import React, { useEffect, useRef } from 'react';
import { adUnit } from '../../../homepage/src/ads.mjs';

/*
 * 玩法頁的廣告（2027-01-01 老闆要的）。編號、標示文字跟其他遊戲同一份（apps/homepage/src/ads.mjs 的 rules），
 * 樣式是 site.css 的 .ad-slot；這裡只是 adSlot() 的 React 版，因為這個站換頁不會重新載入。
 * 語音主持畫面（Game）不放。只在正式網域載入廣告程式，本機顯示虛線框。
 */
export default function AdSlot({ lang }) {
  const box = useRef(null);
  const { client, slot, label, src } = adUnit(lang, 'rules');

  useEffect(() => {
    const el = box.current;
    if (window.location.hostname !== 'www.vibeweb100.com') {
      el.classList.add('is-preview');
      return;
    }
    // 廣告程式整個站只載入一次，每次進到玩法頁再要一則廣告
    let script = document.querySelector('script[data-woohop-ads]');
    if (!script) {
      script = document.createElement('script');
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = src;
      script.dataset.woohopAds = '';
      script.addEventListener('error', () => { script.dataset.woohopAds = 'failed'; });
      document.head.appendChild(script);
    }
    const hide = () => { el.hidden = true; };
    if (script.dataset.woohopAds === 'failed') { hide(); return; }
    script.addEventListener('error', hide);
    (window.adsbygoogle = window.adsbygoogle || []).push({});
    return () => script.removeEventListener('error', hide);
  }, []);

  return (
    <aside className="ad-slot ad-rules" aria-label={label} ref={box}>
      <span className="ad-label">{label}</span>
      <ins
        className="adsbygoogle"
        style={{ display: 'block' }}
        data-ad-client={client}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="false"
      />
    </aside>
  );
}
