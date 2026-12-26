import { BigNum, bn, bnAdd, bnGte, bnMul, bnPow } from './bignum';
import { DECOR_ITEMS, ERA_THEMES, VENUE_BY_ID, VENUE_CATALOG } from './catalog';
import type { AdminConfig, EraThemeId, GameState, SectorId, VenueDef, VenueProgress } from './types';

export const DEFAULT_ADMIN_CONFIG: AdminConfig = {
  turboMultiplier: 2,
  turboMinutesPerAd: 5,
  cashRainMinutes: 3,
  cashRainBaseCash: 40,
  venueDiscountPctPerAd: 5,
  venueDiscountMaxPct: 30,
  vipDurationSec: 45,
  vipBonusMult: 1.5,
  goldenHourDurationSec: 30,
  goldenHourMult: 3,
  venueCostBase: 18000, // V-0002 unlock cost
  venueCostGrowth: 1.85, // 18000 * 1.85^(n-2)
  venueCustomerBase: 150, // V-0002 served customer target
  venueCustomerStep: 45, // 150 + (n-2) * 45
  chainContributionPct: 5, // +5% of active venue income per older opened venue
  npcDensityMult: 1.0,
  starsPriceOverrides: {
    vip_turbo: 5,
    choice_cash: 10,
    venue_2x: 15,
    chain_speed: 25,
    gold_sign: 50,
  },
};

export const VENUE_REQ_COUNTER = 10;
export const VENUE_REQ_REGISTER = 5;
export const VENUE_REQ_STAFF = 1;

export function createDefaultVenueProgress(venueId: number): VenueProgress {
  return {
    venueId,
    counterLevel: 1,
    registerLevel: 1,
    decorLevel: 0,
    staffProducer: 0,
    staffCashier: 0,
    staffStocker: 0,
    staffCleaner: 0,
    hasDoubleIncomeStar: false,
    openedAt: Date.now(),
    customersServed: 0,
  };
}

export function createInitialGameState(): GameState {
  return {
    version: 3,
    cash: bn(0), // Strictly start with 0 cash
    totalRevenue: bn(0),
    activeVenueId: 1,
    openedVenueIds: [1],
    lastOpenedSectorId: VENUE_BY_ID[1].sectorId,
    reservedNextVenueId: null,
    venueProgress: {
      1: createDefaultVenueProgress(1),
    },
    prestigeCount: 0,
    prestigeMultiplier: 1,
    eraTheme: 'modern',
    unlockedEras: ['modern'],
    turboEndsAt: 0,
    goldenHourEndsAt: 0,
    vipWaveEndsAt: 0,
    nextVenueDiscountStacks: 0,
    chainPassiveMultExp: 0,
    pickThreeTickets: 0,
    unlockedDecors: [],
    permanentChainSpeedMult: 1,
    autoTipCollector: false,
    goldenSignOwned: false,
    language: 'tr',
    theme: 'light',
    soundEnabled: true,
    tourCompleted: false,
    adsWatchedTotal: 0,
    tapsTotal: 0,
    lastSavedAt: Date.now(),
    lastOfflineEarned: bn(0),
    lastOfflineSeconds: 0,
    adminConfig: {
      ...DEFAULT_ADMIN_CONFIG,
      starsPriceOverrides: { ...DEFAULT_ADMIN_CONFIG.starsPriceOverrides },
    },
  };
}

export function getVenueStaffCount(prog: VenueProgress): number {
  return prog.staffProducer + prog.staffCashier + prog.staffStocker + prog.staffCleaner;
}

export function getDecorBonusMultiplier(state: GameState): number {
  let pct = 0;
  for (const id of state.unlockedDecors) {
    const item = DECOR_ITEMS.find((d) => d.id === id);
    if (item) pct += item.bonusPct;
  }
  return 1 + pct / 100;
}

export function getEraThemeMeta(era: EraThemeId) {
  return ERA_THEMES.find((e) => e.id === era) ?? ERA_THEMES[1];
}

export function getActiveGlobalMultiplier(state: GameState, now: number): number {
  const turboActive = state.turboEndsAt > now;
  const turboMult = turboActive ? state.adminConfig.turboMultiplier : 1;
  const decorMult = getDecorBonusMultiplier(state);
  const goldSignMult = state.goldenSignOwned ? 2 : 1;
  // Starting run (Prestige 0) stays at 1x so initial tap income is strictly 2 cash
  const eraMult = state.prestigeCount === 0 ? 1 : getEraThemeMeta(state.eraTheme).mult;
  return (
    turboMult *
    decorMult *
    goldSignMult *
    state.prestigeMultiplier *
    state.permanentChainSpeedMult *
    eraMult
  );
}

export function getVenueOrderIndex(state: GameState, venueId: number): number {
  const idx = state.openedVenueIds.indexOf(venueId);
  return idx >= 0 ? idx : Math.max(0, venueId - 1);
}

export function getOlderVenueChainBonusPct(state: GameState): number {
  const olderCount = Math.max(0, state.openedVenueIds.length - 1);
  return olderCount * Math.max(0, state.adminConfig.chainContributionPct);
}

/**
 * Passive income per second for a venue.
 * STRICT RULE: 0 passive income until at least 1 staff member is hired!
 * Venue product value scales strictly as 1.55^(n-1) with unlimited BigNum precision.
 */
export function getVenueBaseIncomePerSec(
  venueId: number,
  prog: VenueProgress,
  state: GameState,
  isActiveVenue: boolean,
  now: number,
): BigNum {
  const def = VENUE_BY_ID[venueId];
  if (!def) return bn(0);

  const totalStaff = getVenueStaffCount(prog);
  if (totalStaff === 0) {
    return bn(0);
  }

  // Balanced +25% per counter level, +22% per register level
  const saleVal = 2 * Math.pow(1.25, Math.max(0, prog.counterLevel - 1));
  const registerMult = Math.pow(1.22, Math.max(0, prog.registerLevel - 1));
  const decorMult = 1 + prog.decorLevel * 0.22;
  const staffThroughput =
    prog.staffProducer * 0.9 +
    prog.staffCashier * 1.15 +
    prog.staffStocker * 1.35 +
    prog.staffCleaner * 1.65;

  const starMult = prog.hasDoubleIncomeStar ? 2 : 1;
  // Chain passive ad grants +25% additive per watch on older venues (fair & non-explosive!)
  const passiveBoost = isActiveVenue ? 1 : 1 + state.chainPassiveMultExp * 0.25;
  const vipMult = isActiveVenue && state.vipWaveEndsAt > now ? state.adminConfig.vipBonusMult : 1;
  const orderIdx = getVenueOrderIndex(state, venueId);
  const venueOrderMult = bnPow(1.55, orderIdx);

  const raw = saleVal * registerMult * decorMult * staffThroughput * starMult * passiveBoost * vipMult;
  return bnMul(bnMul(venueOrderMult, raw), getActiveGlobalMultiplier(state, now));
}

/**
 * Total passive income per second across the empire:
 * - Active venue passive income (0 until staff >= 1)
 * - Older venues' own passive staff income
 * - Plus +5% per previously opened venue as chain contribution to the active venue
 */
export function getTotalIncomePerSec(state: GameState, now: number): BigNum {
  let activeIps = bn(0);
  let olderIps = bn(0);
  for (const vid of state.openedVenueIds) {
    const prog = state.venueProgress[vid] ?? createDefaultVenueProgress(vid);
    const isAct = vid === state.activeVenueId;
    const vIps = getVenueBaseIncomePerSec(vid, prog, state, isAct, now);
    if (isAct) {
      activeIps = vIps;
    } else {
      olderIps = bnAdd(olderIps, vIps);
    }
  }
  const chainPct = getOlderVenueChainBonusPct(state);
  const chainContribution = chainPct > 0 ? bnMul(activeIps, chainPct / 100) : bn(0);
  return bnAdd(bnAdd(activeIps, chainContribution), olderIps);
}

/**
 * Customers served per second by hired staff on the active venue.
 * Deterministic and independent of frame rate so pacing stays fair on all devices.
 */
export function getActiveCustomerServeRatePerSec(state: GameState, now: number): number {
  const prog = state.venueProgress[state.activeVenueId] ?? createDefaultVenueProgress(state.activeVenueId);
  if (getVenueStaffCount(prog) === 0) return 0;
  const baseRate =
    prog.staffProducer * 0.28 +
    prog.staffCashier * 0.36 +
    prog.staffStocker * 0.22 +
    prog.staffCleaner * 0.18;
  const registerBoost = 1 + Math.max(0, prog.registerLevel - 1) * 0.08;
  const turboMult = state.turboEndsAt > now ? state.adminConfig.turboMultiplier : 1;
  const vipMult = state.vipWaveEndsAt > now ? state.adminConfig.vipBonusMult : 1;
  return baseRate * registerBoost * turboMult * vipMult;
}

/**
 * Manual tap / sale value.
 * STRICT RULE: Starts at exactly 2 cash per sale on V-0001 Lv 1!
 * Each newly opened nth venue starts at 1.55^(n-1) product value + 5% chain bonus per older venue.
 */
export function getTapValue(state: GameState, now: number): BigNum {
  const prog = state.venueProgress[state.activeVenueId] ?? createDefaultVenueProgress(state.activeVenueId);
  const orderIdx = getVenueOrderIndex(state, state.activeVenueId);
  const venueOrderMult = bnPow(1.55, orderIdx);

  const saleBase = 2 * Math.pow(1.25, Math.max(0, prog.counterLevel - 1));
  const registerMult = Math.pow(1.22, Math.max(0, prog.registerLevel - 1));
  const decorMult = 1 + prog.decorLevel * 0.16;
  const starMult = prog.hasDoubleIncomeStar ? 2 : 1;
  const vipMult = state.vipWaveEndsAt > now ? state.adminConfig.vipBonusMult : 1;
  const goldenMult = state.goldenHourEndsAt > now ? state.adminConfig.goldenHourMult : 1;
  const chainMult = 1 + getOlderVenueChainBonusPct(state) / 100;

  const base = bnMul(
    bnMul(venueOrderMult, saleBase * registerMult * decorMult * starMult * vipMult * chainMult),
    getActiveGlobalMultiplier(state, now),
  );
  return bnMul(base, goldenMult);
}

export type UpgradeKey =
  | 'counterLevel'
  | 'registerLevel'
  | 'decorLevel'
  | 'staffProducer'
  | 'staffCashier'
  | 'staffStocker'
  | 'staffCleaner';

const COUNTER_EARLY_COSTS = [25, 60, 140, 320];

export function getUpgradeCost(
  venueId: number,
  key: UpgradeKey,
  currentLevel: number,
  orderIndex?: number,
): BigNum {
  const scaleIdx = orderIndex !== undefined ? Math.max(0, orderIndex) : Math.max(0, venueId - 1);
  const venueScale = bnPow(1.85, scaleIdx);

  if (key === 'counterLevel') {
    const stepIdx = Math.max(0, currentLevel - 1); // Lv 1->2 uses index 0 (25)
    if (stepIdx < COUNTER_EARLY_COSTS.length) {
      return bnMul(venueScale, COUNTER_EARLY_COSTS[stepIdx]);
    }
    return bnMul(bnMul(venueScale, 320), bnPow(1.65, stepIdx - (COUNTER_EARLY_COSTS.length - 1)));
  }

  if (key === 'registerLevel') {
    const stepIdx = Math.max(0, currentLevel - 1);
    return bnMul(bnMul(venueScale, 60), bnPow(1.65, stepIdx));
  }

  if (key === 'decorLevel') {
    return bnMul(bnMul(venueScale, 140), bnPow(1.65, currentLevel));
  }

  // Staff costs: First hire is strictly 600 on V-0001!
  const staffBases: Record<'staffProducer' | 'staffCashier' | 'staffStocker' | 'staffCleaner', number> = {
    staffProducer: 600,
    staffCashier: 1400,
    staffStocker: 3200,
    staffCleaner: 7500,
  };
  return bnMul(bnMul(venueScale, staffBases[key]), bnPow(1.65, currentLevel));
}

export function getNextVenueDiscountPercent(state: GameState): number {
  const perAd = Math.max(1, state.adminConfig.venueDiscountPctPerAd);
  const maxPct = Math.min(60, Math.max(perAd, state.adminConfig.venueDiscountMaxPct));
  return Math.min(maxPct, state.nextVenueDiscountStacks * perAd);
}

export function getNextVenueDiscountFactor(state: GameState): number {
  return 1 - getNextVenueDiscountPercent(state) / 100;
}

/**
 * Exact cost formula from spec:
 * n = next venue index (2 for V-0002, 3 for V-0003, ...)
 * cost = 18000 * (1.85 ^ (n - 2)) * discountFactor
 */
export function getNewVenueCost(state: GameState): BigNum {
  const nextN = state.openedVenueIds.length + 1;
  const exp = Math.max(0, nextN - 2);
  const base = state.adminConfig.venueCostBase; // 18000
  const growth = state.adminConfig.venueCostGrowth; // 1.85
  const raw = bnMul(bnPow(growth, exp), base);
  return bnMul(raw, getNextVenueDiscountFactor(state));
}

export function getEstimatedVenueCostByOrder(orderIndex: number, adminConfig: AdminConfig): BigNum {
  const exp = Math.max(0, orderIndex - 2);
  return bnMul(bnPow(adminConfig.venueCostGrowth, exp), adminConfig.venueCostBase);
}

/**
 * Exact customer requirement formula from spec:
 * n = next venue index (2 for V-0002, 3 for V-0003, ...)
 * customers = 150 + (n - 2) * 45
 */
export function getVenueCustomerTargetByOrder(orderIndex: number, adminConfig: AdminConfig): number {
  const exp = Math.max(0, orderIndex - 2);
  return Math.max(1, Math.round(adminConfig.venueCustomerBase + exp * adminConfig.venueCustomerStep));
}

export interface VenueUnlockRequirements {
  counterCurrent: number;
  counterTarget: number;
  counterMet: boolean;
  registerCurrent: number;
  registerTarget: number;
  registerMet: boolean;
  staffCurrent: number;
  staffTarget: number;
  staffMet: boolean;
  customersCurrent: number;
  customersTarget: number;
  customersMet: boolean;
  cashCurrent: BigNum;
  cashTarget: BigNum;
  cashMet: boolean;
  allMet: boolean;
}

export function getVenueUnlockRequirements(state: GameState): VenueUnlockRequirements {
  const prog = state.venueProgress[state.activeVenueId] ?? createDefaultVenueProgress(state.activeVenueId);
  const staffCurrent = getVenueStaffCount(prog);
  const customersCurrent = Math.floor(prog.customersServed ?? 0);
  const nextN = state.openedVenueIds.length + 1;
  const customersTarget = getVenueCustomerTargetByOrder(nextN, state.adminConfig);
  const cashTarget = getNewVenueCost(state);

  const counterMet = prog.counterLevel >= VENUE_REQ_COUNTER;
  const registerMet = prog.registerLevel >= VENUE_REQ_REGISTER;
  const staffMet = staffCurrent >= VENUE_REQ_STAFF;
  const customersMet = customersCurrent >= customersTarget;
  const cashMet = bnGte(state.cash, cashTarget);

  return {
    counterCurrent: prog.counterLevel,
    counterTarget: VENUE_REQ_COUNTER,
    counterMet,
    registerCurrent: prog.registerLevel,
    registerTarget: VENUE_REQ_REGISTER,
    registerMet,
    staffCurrent,
    staffTarget: VENUE_REQ_STAFF,
    staffMet,
    customersCurrent,
    customersTarget,
    customersMet,
    cashCurrent: state.cash,
    cashTarget,
    cashMet,
    allMet: counterMet && registerMet && staffMet && customersMet && cashMet,
  };
}

export function getCashProgressPct(current: BigNum, target: BigNum): number {
  if (target.m <= 0) return 100;
  if (bnGte(current, target)) return 100;
  if (current.m <= 0) return 0;
  const expDiff = current.e - target.e;
  if (expDiff < -6) return 0;
  const ratio = (current.m / target.m) * Math.pow(10, expDiff);
  return Math.max(0, Math.min(100, ratio * 100));
}

/**
 * Returns the reserved target venue (if chosen via Pick-3) or next unique unopened venue
 * ensuring:
 * 1) Never previously opened in openedVenueIds
 * 2) NEVER shares the sector of lastOpenedSectorId
 */
export function getNextUniqueVenue(
  openedIds: number[],
  lastSectorId: SectorId,
  reservedId?: number | null,
): VenueDef | null {
  const openedSet = new Set(openedIds);
  if (reservedId && !openedSet.has(reservedId) && VENUE_BY_ID[reservedId]) {
    return VENUE_BY_ID[reservedId];
  }
  const candidates = VENUE_CATALOG.filter((v) => !openedSet.has(v.id));
  if (candidates.length === 0) return null;
  const diffSector = candidates.find((v) => v.sectorId !== lastSectorId);
  return diffSector ?? candidates[0];
}

/**
 * Returns up to 3 unopened unique venues from 3 DIFFERENT sectors,
 * excluding lastOpenedSectorId whenever possible.
 */
export function getThreeDistinctVenueChoices(
  openedIds: number[],
  lastSectorId: SectorId,
  seedOffset = 0,
): VenueDef[] {
  const openedSet = new Set(openedIds);
  const remaining = VENUE_CATALOG.filter((v) => !openedSet.has(v.id));
  if (remaining.length === 0) return [];

  const chosen: VenueDef[] = [];
  const usedSectors = new Set<SectorId>([lastSectorId]);

  const eligible = remaining.filter((v) => v.sectorId !== lastSectorId);
  const pool = eligible.length >= 3 ? eligible : remaining;

  const stride = Math.max(1, Math.floor(pool.length / 7));
  let cursor = (openedIds.length * 13 + seedOffset * 7) % pool.length;

  for (let attempts = 0; attempts < pool.length * 2 && chosen.length < 3; attempts++) {
    const item = pool[cursor % pool.length];
    if (!usedSectors.has(item.sectorId) && !chosen.some((c) => c.id === item.id)) {
      chosen.push(item);
      usedSectors.add(item.sectorId);
    }
    cursor = (cursor + stride + 3) % pool.length;
  }

  for (const item of pool) {
    if (chosen.length >= 3) break;
    if (!chosen.some((c) => c.id === item.id)) {
      chosen.push(item);
    }
  }
  return chosen;
}

/**
 * For fair effort-preserving ad balance: free upgrade targets the LOWEST-COST
 * active station/staff upgrade instead of skipping expensive late-game milestones.
 */
export function getFairUpgradeTarget(
  state: GameState,
): { key: UpgradeKey; currentLevel: number; cost: BigNum } {
  const prog = state.venueProgress[state.activeVenueId] ?? createDefaultVenueProgress(state.activeVenueId);
  const keys: UpgradeKey[] = [
    'counterLevel',
    'registerLevel',
    'decorLevel',
    'staffProducer',
    'staffCashier',
    'staffStocker',
    'staffCleaner',
  ];
  const orderIdx = getVenueOrderIndex(state, state.activeVenueId);
  let best: { key: UpgradeKey; currentLevel: number; cost: BigNum } = {
    key: 'counterLevel',
    currentLevel: prog.counterLevel,
    cost: getUpgradeCost(state.activeVenueId, 'counterLevel', prog.counterLevel, orderIdx),
  };
  for (const k of keys) {
    const lvl = prog[k];
    const c = getUpgradeCost(state.activeVenueId, k, lvl, orderIdx);
    if (c.e < best.cost.e || (c.e === best.cost.e && c.m < best.cost.m)) {
      best = { key: k, currentLevel: lvl, cost: c };
    }
  }
  return best;
}

export const PRESTIGE_ORDER: EraThemeId[] = [
  'retro',
  'modern',
  'futuristic',
  'sky_island',
  'space_colony',
];

export function getNextPrestigeEra(currentCount: number): EraThemeId {
  return PRESTIGE_ORDER[(currentCount + 1) % PRESTIGE_ORDER.length];
}
