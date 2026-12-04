export type MaggotType = 'basic' | 'fat' | 'jumper' | 'stink';

export type ConsumableId = 'latiao' | 'iced_tea' | 'sausage' | 'onigiri';
export type ShopCategory = 'cooking' | 'gear' | 'food';
export type ShopItemId =
  | 'stove'
  | 'flamethrower'
  | 'cumin_spice'
  | 'vacuum_amp'
  | 'maggot_pill'
  | ConsumableId
  | 'gloves';

export interface ShopItem {
  id: ShopItemId;
  name: string;
  icon: string;
  tag: string;
  category: ShopCategory;
  price: number;
  summary: string;
  kind: 'summon' | 'weapon' | 'buff' | 'upgrade' | 'instant' | 'consumable' | 'gear';
  slotIndex?: number;
  hungerRestore?: number;
  staminaRestore?: number;
  speedBoostSec?: number;
  buffDurationSec?: number;
}

export const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'stove',
    name: '燃气灶和平底锅',
    icon: '🍳',
    tag: '放置',
    category: 'cooking',
    price: 2,
    summary: '在面前放一个燃气灶和铁锅，按 Q 把吸到的蛆放上去烤',
    kind: 'summon',
  },
  {
    id: 'flamethrower',
    name: '喷火器',
    icon: '🔥',
    tag: '工具',
    category: 'cooking',
    price: 6,
    summary: '按住左键或 F 喷火，可以直接烤蛆',
    kind: 'weapon',
  },
  {
    id: 'cumin_spice',
    name: '孜然粉',
    icon: '🧂',
    tag: '35秒',
    category: 'gear',
    price: 4,
    summary: '35 秒内烤出的蛆肉带孜然，吃着更管饱',
    kind: 'buff',
    buffDurationSec: 35,
  },
  {
    id: 'vacuum_amp',
    name: '吸蛆增幅器',
    icon: '🌀',
    tag: '升级',
    category: 'gear',
    price: 8,
    summary: '按 Q 吸蛆范围更大，最多同时吸 35 只',
    kind: 'upgrade',
  },
  {
    id: 'maggot_pill',
    name: '变蛆丸',
    icon: '💊',
    tag: '消耗品',
    category: 'gear',
    price: 5,
    summary: '吃了饥饿值归零，直接变成大蛆',
    kind: 'instant',
  },
  {
    id: 'latiao',
    name: '大辣片',
    icon: '🌶️',
    tag: '按 1',
    category: 'food',
    price: 2,
    summary: '恢复 20 饥饿',
    kind: 'consumable',
    slotIndex: 0,
    hungerRestore: 20,
  },
  {
    id: 'iced_tea',
    name: '冰红茶',
    icon: '🧋',
    tag: '按 2',
    category: 'food',
    price: 3,
    summary: '恢复 15 饥饿和 45 体力，20 秒移速提升',
    kind: 'consumable',
    slotIndex: 1,
    hungerRestore: 15,
    staminaRestore: 45,
    speedBoostSec: 20,
  },
  {
    id: 'sausage',
    name: '黑椒烤肠',
    icon: '🌭',
    tag: '按 3',
    category: 'food',
    price: 4,
    summary: '恢复 32 饥饿，体力回满',
    kind: 'consumable',
    slotIndex: 2,
    hungerRestore: 32,
    staminaRestore: 100,
  },
  {
    id: 'onigiri',
    name: '金枪鱼饭团',
    icon: '🍙',
    tag: '按 4',
    category: 'food',
    price: 6,
    summary: '恢复 55 饥饿，体力回满',
    kind: 'consumable',
    slotIndex: 3,
    hungerRestore: 55,
    staminaRestore: 100,
  },
  {
    id: 'gloves',
    name: '白棉手套',
    icon: '🧤',
    tag: '装备',
    category: 'gear',
    price: 5,
    summary: '打舞萌不手滑，判定更宽',
    kind: 'gear',
  },
];

export interface DayConfig {
  day: number;
  timeLabel: string;
  weatherLabel: string;
  spawnDistMeters: number;
  spawnBatchMin: number;
  spawnBatchMax: number;
  maxActiveMaggots: number;
  typeWeights: Record<MaggotType, number>;
  trafficCount: number;
  carSpeedScale: number;
  skyTop: number;
  skyBottom: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  maimaiBpm: number;
  maimaiNoteCount: number;
}

const BASE_DAYS: DayConfig[] = [
  {
    day: 1,
    timeLabel: '09:10',
    weatherLabel: '晴',
    spawnDistMeters: 1.45,
    spawnBatchMin: 1,
    spawnBatchMax: 3,
    maxActiveMaggots: 110,
    typeWeights: { basic: 0.60, fat: 0.16, jumper: 0.15, stink: 0.09 },
    trafficCount: 46,
    carSpeedScale: 1.0,
    skyTop: 0x5c9ce6,
    skyBottom: 0xe6eff8,
    fogColor: 0xdce6f0,
    fogNear: 110,
    fogFar: 420,
    sunColor: 0xfff5e0,
    sunIntensity: 2.35,
    sunPos: [48, 72, 36],
    hemiSky: 0xcce4ff,
    hemiGround: 0x625e58,
    hemiIntensity: 1.0,
    maimaiBpm: 126,
    maimaiNoteCount: 24,
  },
  {
    day: 2,
    timeLabel: '10:35',
    weatherLabel: '多云',
    spawnDistMeters: 1.25,
    spawnBatchMin: 2,
    spawnBatchMax: 3,
    maxActiveMaggots: 125,
    typeWeights: { basic: 0.48, fat: 0.20, jumper: 0.19, stink: 0.13 },
    trafficCount: 52,
    carSpeedScale: 1.08,
    skyTop: 0x7392b0,
    skyBottom: 0xd7dfe6,
    fogColor: 0xcbd4dc,
    fogNear: 105,
    fogFar: 405,
    sunColor: 0xf4f7ff,
    sunIntensity: 2.05,
    sunPos: [30, 80, -25],
    hemiSky: 0xd2dfec,
    hemiGround: 0x5c5d60,
    hemiIntensity: 1.1,
    maimaiBpm: 132,
    maimaiNoteCount: 28,
  },
  {
    day: 3,
    timeLabel: '14:20',
    weatherLabel: '闷热',
    spawnDistMeters: 1.10,
    spawnBatchMin: 2,
    spawnBatchMax: 4,
    maxActiveMaggots: 140,
    typeWeights: { basic: 0.42, fat: 0.22, jumper: 0.20, stink: 0.16 },
    trafficCount: 58,
    carSpeedScale: 1.15,
    skyTop: 0x6e9bc2,
    skyBottom: 0xf2dfc2,
    fogColor: 0xe3d7c3,
    fogNear: 100,
    fogFar: 395,
    sunColor: 0xffe4b8,
    sunIntensity: 2.45,
    sunPos: [-35, 76, -40],
    hemiSky: 0xefe3ce,
    hemiGround: 0x685f52,
    hemiIntensity: 1.0,
    maimaiBpm: 138,
    maimaiNoteCount: 32,
  },
  {
    day: 4,
    timeLabel: '17:50',
    weatherLabel: '傍晚',
    spawnDistMeters: 0.96,
    spawnBatchMin: 2,
    spawnBatchMax: 4,
    maxActiveMaggots: 155,
    typeWeights: { basic: 0.36, fat: 0.23, jumper: 0.21, stink: 0.20 },
    trafficCount: 64,
    carSpeedScale: 1.22,
    skyTop: 0x3b4d78,
    skyBottom: 0xe8986b,
    fogColor: 0xc88a72,
    fogNear: 95,
    fogFar: 380,
    sunColor: 0xffa870,
    sunIntensity: 2.2,
    sunPos: [-70, 34, -30],
    hemiSky: 0xdba68f,
    hemiGround: 0x453b3f,
    hemiIntensity: 0.92,
    maimaiBpm: 144,
    maimaiNoteCount: 36,
  },
];

export function getDayConfig(day: number): DayConfig {
  if (day <= BASE_DAYS.length) {
    return BASE_DAYS[day - 1];
  }
  const extra = day - BASE_DAYS.length;
  const isEvening = extra % 2 === 1;
  return {
    day,
    timeLabel: isEvening ? '19:15' : '08:40',
    weatherLabel: isEvening ? '晚上' : '阴天',
    spawnDistMeters: Math.max(0.76, 0.92 - extra * 0.05),
    spawnBatchMin: 2,
    spawnBatchMax: Math.min(5, 4 + Math.floor(extra / 2)),
    maxActiveMaggots: Math.min(170, 155 + extra * 5),
    typeWeights: { basic: 0.32, fat: 0.23, jumper: 0.23, stink: 0.22 },
    trafficCount: Math.min(68, 64 + extra * 2),
    carSpeedScale: Math.min(1.38, 1.22 + extra * 0.04),
    skyTop: isEvening ? 0x1d2740 : 0x5b6c7d,
    skyBottom: isEvening ? 0x574c6b : 0xb8c3cc,
    fogColor: isEvening ? 0x383c54 : 0xaeb8c2,
    fogNear: 90,
    fogFar: 365,
    sunColor: isEvening ? 0xb8c4ff : 0xe5ecf5,
    sunIntensity: isEvening ? 1.35 : 1.9,
    sunPos: isEvening ? [-45, 42, -55] : [40, 70, 30],
    hemiSky: isEvening ? 0x6b7aa3 : 0xb8c6d4,
    hemiGround: isEvening ? 0x2a2c38 : 0x4c5157,
    hemiIntensity: isEvening ? 0.95 : 1.05,
    maimaiBpm: Math.min(160, 144 + extra * 4),
    maimaiNoteCount: Math.min(44, 36 + extra * 2),
  };
}

export const CITY_GRID = {
  ROAD_XS: [-152, -76, 0, 76, 152] as const,
  ROAD_ZS: [76, 0, -76, -152, -228] as const,
  ROAD_HALF_W: 8.0,
  SIDEWALK_W: 3.5,
  SIDEWALK_Y: 0.16,
  LANE_INNER: 2.2,
  LANE_OUTER: 5.5,
  PLAYABLE_BOUNDS: {
    minX: -196,
    maxX: 196,
    minZ: -280,
    maxZ: 120,
  },
  HOME: {
    minX: -52,
    maxX: -36,
    minZ: 14,
    maxZ: 28,
    floor1Y: 0.16,
    floor2Y: 3.96,
    roofY: 7.46,
    stairMinX: -39.6,
    stairMaxX: -36.3,
    stairBottomZ: 18.0,
    stairTopZ: 25.0,
    doorMinX: -45.6,
    doorMaxX: -42.4,
    bedPos: { x: -49.2, y: 3.96, z: 26.45 },
    spawnPos: { x: -46.8, y: 3.96, z: 24.4 },
    wallExit1F: { x: -40.8, y: 0.16, z: 14.0 },
  },
  MALL: {
    minX: 18,
    maxX: 66,
    minZ: -278,
    maxZ: -242,
    floorY: 0.16,
    roofY: 11.0,
    doorMinX: 37,
    doorMaxX: 47,
    arcadeMinX: 24,
    arcadeMaxX: 60,
    arcadeMinZ: -276,
    arcadeMaxZ: -256,
    maimaiPositions: [
      { x: 34.5, z: -273.2 },
      { x: 39.5, z: -273.2 },
      { x: 44.5, z: -273.2 },
      { x: 49.5, z: -273.2 },
    ],
  },
};

export const GAME_CONSTANTS = {
  WALK_SPEED: 6.6,
  SPRINT_SPEED: 10.6,
  GIANT_MAGGOT_WALK_SPEED: 8.6,
  GIANT_MAGGOT_SPRINT_SPEED: 13.8,
  SPEED_BOOST_MULT: 1.28,
  GOO_SPEED_MULT: 0.58,
  JUMP_VELOCITY: 7.5,
  GIANT_JUMP_VELOCITY: 9.8,
  GRAVITY: 21.0,
  MAX_HUNGER: 100,
  HUNGER_PASSIVE_DRAIN: 1.55,
  HUNGER_SPRINT_DRAIN: 3.1,
  HUNGER_STINK_DRAIN: 5.5,
  HUNGER_PUNCH_LOSS: 11.0,
  HUNGER_RECOVER_HUMAN: 24,
  MAX_STAMINA: 100,
  STARTING_COINS: 16,
  DAILY_ALLOWANCE: 6,
  MAIMAI_COST: 2,
  TELEGRAPH_SEC: 0.1,
  MAGGOT_SPAWN_MIN_R: 3.2,
  MAGGOT_SPAWN_MAX_R: 8.8,
  MAGGOT_COIN_REWARD: {
    basic: 1,
    jumper: 2,
    fat: 3,
    stink: 4,
  } as Record<MaggotType, number>,
  SUCTION_RADIUS_BASE: 9.8,
  SUCTION_RADIUS_AMP: 16.5,
  SUCTION_CAP_BASE: 18,
  SUCTION_CAP_AMP: 35,
  FLAME_RANGE: 9.2,
  FLAME_CONE_COS: Math.cos(0.46), // ~26 deg half-angle cone!
  MEAT_HUNGER_REGULAR: 30,
  MEAT_HUNGER_SPICED: 55,
  MEAT_HUNGER_GIANT: 100,
};
