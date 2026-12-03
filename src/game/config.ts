export type MaggotType = 'basic' | 'fat' | 'jumper' | 'stink';

export type ConsumableId = 'latiao' | 'iced_tea' | 'sausage' | 'onigiri';
export type ShopItemId = ConsumableId | 'gas_mask' | 'gloves';

export interface ShopItem {
  id: ShopItemId;
  name: string;
  price: number;
  summary: string;
  kind: 'consumable' | 'gear';
  slotIndex?: number;
  sanRestore?: number;
  staminaRestore?: number;
  speedBoostSec?: number;
  maskCharges?: number;
}

export const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'latiao',
    name: '大辣片',
    price: 2,
    summary: '解馋，恢复 14 SAN',
    kind: 'consumable',
    slotIndex: 0,
    sanRestore: 14,
  },
  {
    id: 'iced_tea',
    name: '冰红茶',
    price: 3,
    summary: '回 10 SAN，20秒移速提升',
    kind: 'consumable',
    slotIndex: 1,
    sanRestore: 10,
    staminaRestore: 40,
    speedBoostSec: 20,
  },
  {
    id: 'sausage',
    name: '黑椒烤肠',
    price: 4,
    summary: '回 22 SAN，体力回满',
    kind: 'consumable',
    slotIndex: 2,
    sanRestore: 22,
    staminaRestore: 100,
  },
  {
    id: 'onigiri',
    name: '金枪鱼饭团',
    price: 6,
    summary: '管饱，回 40 SAN 并回满体力',
    kind: 'consumable',
    slotIndex: 3,
    sanRestore: 40,
    staminaRestore: 100,
  },
  {
    id: 'gas_mask',
    name: '劳保防毒面具',
    price: 10,
    summary: '戴上后踩蛆和毒气掉 SAN 少 75%（耐久 25 次）',
    kind: 'gear',
    maskCharges: 25,
  },
  {
    id: 'gloves',
    name: '白棉手套',
    price: 5,
    summary: '打舞萌不手滑，判定更宽',
    kind: 'gear',
  },
];

export interface DayConfig {
  day: number;
  timeLabel: string;
  weatherLabel: string;
  spawnDistMeters: number; // Walking distance interval to trigger maggot spawns!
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
    spawnDistMeters: 1.55,
    spawnBatchMin: 1,
    spawnBatchMax: 2,
    maxActiveMaggots: 95,
    typeWeights: { basic: 0.62, fat: 0.15, jumper: 0.14, stink: 0.09 },
    trafficCount: 28,
    carSpeedScale: 1.0,
    skyTop: 0x5c9ce6,
    skyBottom: 0xe6eff8,
    fogColor: 0xdce6f0,
    fogNear: 75,
    fogFar: 255,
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
    spawnDistMeters: 1.32,
    spawnBatchMin: 1,
    spawnBatchMax: 3,
    maxActiveMaggots: 115,
    typeWeights: { basic: 0.50, fat: 0.19, jumper: 0.18, stink: 0.13 },
    trafficCount: 34,
    carSpeedScale: 1.08,
    skyTop: 0x7392b0,
    skyBottom: 0xd7dfe6,
    fogColor: 0xcbd4dc,
    fogNear: 70,
    fogFar: 240,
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
    spawnDistMeters: 1.15,
    spawnBatchMin: 2,
    spawnBatchMax: 3,
    maxActiveMaggots: 130,
    typeWeights: { basic: 0.42, fat: 0.21, jumper: 0.20, stink: 0.17 },
    trafficCount: 38,
    carSpeedScale: 1.14,
    skyTop: 0x6e9bc2,
    skyBottom: 0xf2dfc2,
    fogColor: 0xe3d7c3,
    fogNear: 68,
    fogFar: 235,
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
    spawnDistMeters: 1.0,
    spawnBatchMin: 2,
    spawnBatchMax: 4,
    maxActiveMaggots: 145,
    typeWeights: { basic: 0.36, fat: 0.22, jumper: 0.21, stink: 0.21 },
    trafficCount: 42,
    carSpeedScale: 1.20,
    skyTop: 0x3b4d78,
    skyBottom: 0xe8986b,
    fogColor: 0xc88a72,
    fogNear: 62,
    fogFar: 220,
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
    weatherLabel: isEvening ? '晚高峰' : '阴天',
    spawnDistMeters: Math.max(0.78, 0.95 - extra * 0.05),
    spawnBatchMin: 2,
    spawnBatchMax: Math.min(5, 4 + Math.floor(extra / 2)),
    maxActiveMaggots: Math.min(165, 145 + extra * 6),
    typeWeights: { basic: 0.32, fat: 0.23, jumper: 0.23, stink: 0.22 },
    trafficCount: Math.min(48, 42 + extra * 2),
    carSpeedScale: Math.min(1.38, 1.20 + extra * 0.04),
    skyTop: isEvening ? 0x1d2740 : 0x5b6c7d,
    skyBottom: isEvening ? 0x574c6b : 0xb8c3cc,
    fogColor: isEvening ? 0x383c54 : 0xaeb8c2,
    fogNear: 58,
    fogFar: 210,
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
  ROAD_XS: [-76, 0, 76] as const,
  ROAD_ZS: [0, -76, -152] as const,
  ROAD_HALF_W: 8.0,
  SIDEWALK_W: 3.5,
  SIDEWALK_Y: 0.16,
  LANE_INNER: 2.2,
  LANE_OUTER: 5.5,
  PLAYABLE_BOUNDS: {
    minX: -116,
    maxX: 116,
    minZ: -201,
    maxZ: 40,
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
  },
  SHOP: {
    minX: -27,
    maxX: -14,
    minZ: 13,
    maxZ: 25,
    floorY: 0.16,
    roofY: 4.16,
    doorMinX: -22.6,
    doorMaxX: -18.4,
    counterInteractPos: { x: -20.5, y: 0.16, z: 18.6 },
  },
  MALL: {
    minX: 18,
    maxX: 66,
    minZ: -202,
    maxZ: -166,
    floorY: 0.16,
    roofY: 11.0,
    doorMinX: 37,
    doorMaxX: 47,
    arcadeMinX: 24,
    arcadeMaxX: 60,
    arcadeMinZ: -200,
    arcadeMaxZ: -180,
    maimaiPositions: [
      { x: 34.5, z: -197.2 },
      { x: 39.5, z: -197.2 },
      { x: 44.5, z: -197.2 },
      { x: 49.5, z: -197.2 },
    ],
  },
};

export const GAME_CONSTANTS = {
  WALK_SPEED: 6.4,
  SPRINT_SPEED: 10.2,
  SPEED_BOOST_MULT: 1.28,
  GOO_SPEED_MULT: 0.56, // Sticky slowdown when stepping in burst Fat-maggot slime!
  JUMP_VELOCITY: 7.4,
  GRAVITY: 21.0,
  MAX_SAN: 100,
  MAX_STAMINA: 100,
  STARTING_COINS: 10,
  DAILY_ALLOWANCE: 4,
  MAIMAI_COST: 2,
  TELEGRAPH_SEC: 0.1, // Exact 0.1s telegraph before maggot pops out!
  MAGGOT_SPAWN_MIN_R: 3.2, // Never spawn right at protagonist's center/feet!
  MAGGOT_SPAWN_MAX_R: 8.8,
  MAGGOT_COIN_REWARD: {
    basic: 1,
    jumper: 2,
    fat: 3,
    stink: 4,
  } as Record<MaggotType, number>,
  MAGGOT_SAN_LOSS: {
    basic: 3.0,
    jumper: 4.5,
    fat: 5.5,
    stink: 8.5,
  } as Record<MaggotType, number>,
  GAS_MASK_DAMAGE_MULT: 0.25,
};
