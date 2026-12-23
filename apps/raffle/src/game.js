/*
 * 摸彩券作戰不碰 Durable Object 的規則（老闆 2026-12-21 定案，來龍去脈在記憶 variety-battle-plan.md）：
 *   幾個小遊戲熱身 → 分數換摸彩券（每 100 分一張、每人保底一張）→ 大螢幕抽獎，券多機會大、最後一名也可能中
 *   每個小遊戲最高 100 分，個人計分。中過獎的人不再抽。
 */

// 小遊戲本身在共用的 apps/minis（賓果大亂鬥也用同一份），這裡只決定摸彩券作戰用哪幾個
import { shuffle, miniFits } from '../../minis/rules.js';

export { shuffle };

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 40;
export const DEFAULT_MAX_PLAYERS = 30;
export const POINTS_PER_TICKET = 100;

// 照「看大螢幕／玩手機／靠隊友」排
// 拍顏色（color）老闆 12/23 說太難先拿掉；程式還在 apps/minis，要放回來加進這裡就好
export const GAMES = ['joker', 'count', 'spot', 'math', 'tap', 'react', 'seconds', 'chicken', 'minority', 'draw', 'tug', 'relay', 'sync'];
export const DEFAULT_COUNT = Math.min(3, GAMES.length); // 預設玩幾個小遊戲；0 個就是單純抽獎

// 這一場玩哪幾個：隨機抽，人太少玩不起來的（拔河、傳燈）跳過
export function pickGames(settings, people, rand = Math.random) {
  return settings.pick || shuffle(GAMES.filter((k) => miniFits(k, people)), rand).slice(0, settings.count);
}

export function cleanText(value, max) {
  return typeof value === 'string' ? Array.from(value.replace(/\s+/g, ' ').trim()).slice(0, max).join('') : '';
}

export function cleanMaxPlayers(value) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 ? Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, n)) : DEFAULT_MAX_PLAYERS;
}

const DEFAULT_PRIZES = [{ name: '頭獎', count: 1 }, { name: '貳獎', count: 2 }, { name: '參獎', count: 3 }];

// count 玩幾個小遊戲（0 = 單純抽獎，每人一張券）；pick 指定玩哪幾個（試玩頁用，平常是 null＝隨機抽）
// ending：raffle 摸彩抽獎／podium 照名次頒獎（獎項可以全部刪掉，就只頒前三名）
export function cleanSettings(value) {
  const v = value || {};
  const prizes = (Array.isArray(v.prizes) ? v.prizes : [])
    .map((p) => ({ name: cleanText(p && p.name, 24), count: Math.min(50, Math.max(1, Math.round(Number(p && p.count)) || 1)) }))
    .filter((p) => p.name)
    .slice(0, 8);
  const n = v.count == null ? NaN : Math.round(Number(v.count));
  const count = Number.isFinite(n) ? Math.min(GAMES.length, Math.max(0, n)) : DEFAULT_COUNT;
  const pick = Array.isArray(v.pick) ? v.pick.filter((k) => GAMES.includes(k)).slice(0, 20) : [];
  const ending = count && v.ending === 'podium' ? 'podium' : 'raffle'; // 沒玩小遊戲就沒有名次可以頒
  const none = ending === 'podium' && Array.isArray(v.prizes) && !prizes.length;
  return {
    count,
    pick: count && pick.length ? pick : null,
    ending,
    prizes: prizes.length || none ? prizes : DEFAULT_PRIZES,
  };
}

/* ---------- 分數換券 ---------- */

export function ticketsFor(points) {
  return 1 + Math.floor(Math.max(0, points) / POINTS_PER_TICKET);
}

/* ---------- 抽獎 ---------- */

// 獎品一份一份排好（大獎在前）；人比獎少就先拿掉小獎
export function prizeSlots(prizes, people) {
  return prizes.flatMap((p, tier) => Array.from({ length: p.count }, () => tier)).slice(0, people);
}

// 照名次頒獎：第 i 名拿 slots[i] 那級。前三名上頒獎台，第四名以後一個獎一排；從最小的獎往上揭曉
export function podiumPlan(prizes, people) {
  const slots = prizeSlots(prizes, people);
  const lines = [...new Set(slots.slice(3))];
  return { slots, lines, steps: lines.length + Math.min(3, people) };
}

// 券多的機會大：從還沒中獎的人的券裡抽一張
export function drawTicket(entries, rand = Math.random) {
  const total = entries.reduce((sum, e) => sum + e.tickets, 0);
  if (!total) return null;
  let at = Math.floor(rand() * total);
  for (const e of entries) {
    if (at < e.tickets) return e.id;
    at -= e.tickets;
  }
  return null;
}
