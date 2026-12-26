import type { BigNum } from './bignum';

export type Language = 'tr' | 'en';
export type ThemeMode = 'light' | 'dark';

export type SectorId =
  | 'food'
  | 'craft'
  | 'fashion'
  | 'tech'
  | 'art'
  | 'nature'
  | 'sports'
  | 'maritime'
  | 'space'
  | 'spa'
  | 'books'
  | 'pets'
  | 'toys'
  | 'decor'
  | 'cinema'
  | 'energy'
  | 'museum'
  | 'auto'
  | 'farm'
  | 'festival';

export type EraThemeId = 'retro' | 'modern' | 'futuristic' | 'sky_island' | 'space_colony';

export type FloorPattern =
  | 'wood'
  | 'checker'
  | 'tile'
  | 'stone'
  | 'turf'
  | 'steel'
  | 'marble'
  | 'sand'
  | 'deck'
  | 'terracotta';

export type MachineKind =
  | 'espresso'
  | 'oven'
  | 'gears'
  | 'loom'
  | 'server'
  | 'vinyl'
  | 'sprinkler'
  | 'treadmill'
  | 'anchor'
  | 'telescope'
  | 'cauldron'
  | 'printing'
  | 'grooming'
  | 'carousel'
  | 'drafting'
  | 'projector'
  | 'turbine'
  | 'pedestal'
  | 'dyno'
  | 'mill'
  | 'ferris';

export interface SectorMeta {
  id: SectorId;
  index: number;
  nameTr: string;
  nameEn: string;
  floorPattern: FloorPattern;
  machineKind: MachineKind;
  accent: string;
  wallHue: number;
  floorBase: string;
  floorAlt: string;
  uniformColor: string;
}

export interface VenueDef {
  id: number; // 1..1000
  code: string; // e.g. "V-0001"
  sectorId: SectorId;
  sectorIndex: number; // 0..19
  slotIndex: number; // 0..49
  nameTr: string;
  nameEn: string;
  tradeTr: string;
  tradeEn: string;
  floorPattern: FloorPattern;
  floorBase: string;
  floorAlt: string;
  wallMain: string;
  wallSide: string;
  roofColor: string;
  accent: string;
  uniformColor: string;
  machineKind: MachineKind;
  iconGlyph: string; // single short symbol or sector glyph
  activityTr: string;
  activityEn: string;
  baseIncomeMult: number;
}

export interface VenueProgress {
  venueId: number;
  counterLevel: number;
  registerLevel: number;
  decorLevel: number;
  staffProducer: number;
  staffCashier: number;
  staffStocker: number;
  staffCleaner: number;
  hasDoubleIncomeStar: boolean;
  openedAt: number;
  customersServed?: number; // Float accumulator; integer shown via Math.floor
}

export interface DecorItem {
  id: string;
  nameTr: string;
  nameEn: string;
  bonusPct: number; // e.g. 25 means +25%
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  color: string;
}

export type AdPlacementKey =
  | 'turbo_3x'
  | 'vip_bus'
  | 'cash_rain'
  | 'free_upgrade'
  | 'venue_discount'
  | 'pick_three'
  | 'decor_crate'
  | 'chain_2x'
  | 'golden_hour'
  | 'offline_3x';

export interface StarsPackDef {
  id: 'vip_turbo' | 'choice_cash' | 'venue_2x' | 'chain_speed' | 'gold_sign';
  stars: number;
  titleTr: string;
  titleEn: string;
  descTr: string;
  descEn: string;
}

export interface AdminConfig {
  turboMultiplier: number; // default 2
  turboMinutesPerAd: number; // default 5
  cashRainMinutes: number; // default 3
  cashRainBaseCash: number; // default 40 when passive=0
  venueDiscountPctPerAd: number; // default 5
  venueDiscountMaxPct: number; // default 30
  vipDurationSec: number; // default 45
  vipBonusMult: number; // default 1.5 (+50%)
  goldenHourDurationSec: number; // default 30
  goldenHourMult: number; // default 3
  venueCostBase: number; // default 18000 (V-0002)
  venueCostGrowth: number; // default 1.85 (18000 * 1.85^(n-2))
  venueCustomerBase: number; // default 150 (V-0002)
  venueCustomerStep: number; // default 45 (150 + (n-2)*45)
  chainContributionPct: number; // default 5 (%5 of active venue income per older venue)
  npcDensityMult: number; // default 1.0
  starsPriceOverrides: Record<StarsPackDef['id'], number>;
}

export interface GameState {
  version: number;
  cash: BigNum;
  totalRevenue: BigNum;
  activeVenueId: number;
  openedVenueIds: number[]; // Strictly unique within current prestige cycle
  lastOpenedSectorId: SectorId;
  reservedNextVenueId: number | null; // Chosen via "Pick 1 of 3" — still requires all 3 conditions!
  venueProgress: Record<number, VenueProgress>;

  // Prestige & Eras
  prestigeCount: number;
  prestigeMultiplier: number;
  eraTheme: EraThemeId;
  unlockedEras: EraThemeId[];

  // Stackable unlimited ad rewards
  turboEndsAt: number; // timestamp ms; stacks +5min each watch
  goldenHourEndsAt: number; // timestamp ms; 30s 3x taps
  vipWaveEndsAt: number; // timestamp ms; 45s VIP wave (+50% tip)
  nextVenueDiscountStacks: number; // each stack -5%, capped at 30%
  chainPassiveMultExp: number; // count of +25% passive boosts on older venues
  pickThreeTickets: number; // from Stars pack or ad trigger
  unlockedDecors: string[]; // DecorItem ids

  // Stars permanent upgrades
  permanentChainSpeedMult: number; // +50% per 25 Stars pack
  autoTipCollector: boolean;
  goldenSignOwned: boolean;

  // Preferences & stats
  language: Language;
  theme: ThemeMode;
  soundEnabled: boolean;
  tourCompleted: boolean;
  adsWatchedTotal: number;
  tapsTotal: number;
  lastSavedAt: number;
  lastOfflineEarned: BigNum;
  lastOfflineSeconds: number;

  // Admin tunable live config
  adminConfig: AdminConfig;
}

export type ActiveTab = 'upgrade' | 'ads' | 'stars' | 'rank' | 'venues';

export interface ActiveAdModal {
  placement: AdPlacementKey;
  title: string;
  rewardText: string;
  resolve: (completed: boolean) => void;
}
