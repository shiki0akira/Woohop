export const ROLE_CONFIGS = {
  '5': {
    good: 3,
    evil: 2,
    roles: ['merlin', 'percival', 'assassin', 'morgana'],
  },
  '6': {
    good: 4,
    evil: 2,
    roles: ['merlin', 'percival', 'assassin', 'morgana'],
  },
  '7': {
    good: 4,
    evil: 3,
    roles: ['merlin', 'percival', 'oberon', 'assassin', 'morgana'],
  },
  '8': {
    good: 5,
    evil: 3,
    roles: ['merlin', 'percival', 'assassin', 'morgana'],
  },
  '9': {
    good: 6,
    evil: 3,
    roles: ['merlin', 'percival', 'mordred', 'assassin', 'morgana'],
  },
  '10': {
    good: 6,
    evil: 4,
    roles: ['merlin', 'percival', 'oberon', 'mordred', 'assassin', 'morgana'],
  },
};

// 每個任務要派的人數（官方規則）；7 人以上的第 4 個任務要 2 張失敗才算失敗
export const QUEST_SIZES = {
  '5': [2, 3, 2, 3, 3],
  '6': [2, 3, 4, 3, 4],
  '7': [2, 3, 3, 4, 4],
  '8': [3, 4, 4, 5, 5],
  '9': [3, 4, 4, 5, 5],
  '10': [3, 4, 4, 5, 5],
};
export const needsTwoFails = (players, questIndex) => Number(players) >= 7 && questIndex === 3;

// 好人的特殊角色，其餘都是壞人（玩法頁的配置表用）
export const GOOD_ROLES = ['merlin', 'percival', 'loyal'];

export const ROLE_ORDER = [
  'merlin',
  'percival',
  'oberon',
  'mordred',
  'assassin',
  'morgana',
];

export const ALL_ROLES = ROLE_ORDER;

export const DEFAULT_PLAYER_COUNT = 5;
