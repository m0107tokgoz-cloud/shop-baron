import { bnParse } from './bignum';
import { createInitialGameState, DEFAULT_ADMIN_CONFIG } from './economy';
import type { GameState, StarsPackDef } from './types';

const STORAGE_KEY = 'zincir_1000_tycoon_save_v1';

export interface AdsgramShowResult {
  done: boolean;
  description?: string;
  state?: 'load' | 'render' | 'playing' | 'destroy';
  error?: boolean;
}

export interface AdsgramController {
  show: () => Promise<AdsgramShowResult>;
  destroy?: () => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready?: () => void;
        expand?: () => void;
        setHeaderColor?: (color: string) => void;
        setBackgroundColor?: (color: string) => void;
        initDataUnsafe?: {
          user?: {
            id?: number;
            first_name?: string;
            username?: string;
          };
        };
        openInvoice?: (url: string, cb?: (status: 'paid' | 'cancelled' | 'failed' | 'pending') => void) => void;
        HapticFeedback?: {
          impactOccurred?: (style: 'light' | 'medium' | 'heavy') => void;
          notificationOccurred?: (type: 'success' | 'warning' | 'error') => void;
        };
      };
    };
    Adsgram?: {
      init: (opts: { blockId: string; debug?: boolean }) => AdsgramController;
    };
  }
}

export function initTelegramWebApp(): void {
  try {
    const tg = window.Telegram?.WebApp;
    if (tg) {
      tg.ready?.();
      tg.expand?.();
    }
  } catch {
    // Ignore outside Telegram
  }
}

export function getTelegramUserName(fallback = 'Patron'): string {
  const user = window.Telegram?.WebApp?.initDataUnsafe?.user;
  if (!user) return fallback;
  return user.first_name || user.username || fallback;
}

export function getTelegramUserId(): string {
  const id = window.Telegram?.WebApp?.initDataUnsafe?.user?.id;
  return id !== undefined ? String(id) : '';
}

export function isAuthorizedAdmin(): boolean {
  const envAdminId = (import.meta.env.VITE_ADMIN_TELEGRAM_ID as string | undefined)?.trim() ?? '';
  if (!envAdminId) {
    // When no ID is configured in env, allow secret 5-tap preview access for testing
    return true;
  }
  const currentId = getTelegramUserId();
  return Boolean(currentId && currentId === envAdminId);
}

export function triggerHaptic(style: 'light' | 'medium' | 'heavy' = 'light'): void {
  try {
    window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.(style);
  } catch {
    // Ignore
  }
}

// --- Rewarded Ad Service (AdsGram SDK, single init with blockId "68219") ---
const ADSGRAM_BLOCK_ID = '68219';

let adController: AdsgramController | null = null;
let adInitAttempted = false;
let isAdShowing = false;

export type RewardedAdResult =
  | { ok: true }
  | { ok: false; reason: 'busy' | 'unavailable' | 'cancelled' | 'error' };

export function initAdsgramController(): AdsgramController | null {
  if (adInitAttempted) return adController;
  adInitAttempted = true;
  try {
    if (typeof window !== 'undefined' && window.Adsgram?.init) {
      adController = window.Adsgram.init({ blockId: ADSGRAM_BLOCK_ID });
    }
  } catch {
    adController = null;
  }
  return adController;
}

export function showRewardedAd(): Promise<RewardedAdResult> {
  if (isAdShowing) {
    return Promise.resolve({ ok: false, reason: 'busy' });
  }

  if (!adController) {
    return Promise.resolve({ ok: false, reason: 'unavailable' });
  }

  isAdShowing = true;
  return adController
    .show()
    .then((res): RewardedAdResult => {
      if (res && res.done === false) {
        return { ok: false, reason: 'cancelled' };
      }
      return { ok: true };
    })
    .catch((): RewardedAdResult => ({ ok: false, reason: 'error' }))
    .finally(() => {
      isAdShowing = false;
    });
}

// --- Telegram Stars Purchase Service ---
export async function purchaseStarsPack(pack: StarsPackDef, priceStars: number): Promise<boolean> {
  const tg = window.Telegram?.WebApp;
  // Production Telegram invoice endpoint can be wired via VITE_STARS_INVOICE_URL
  const invoiceBase = (import.meta.env.VITE_STARS_INVOICE_URL as string | undefined)?.trim();
  if (tg?.openInvoice && invoiceBase) {
    return new Promise<boolean>((resolve) => {
      try {
        tg.openInvoice!(
          `${invoiceBase}?pack=${encodeURIComponent(pack.id)}&stars=${priceStars}`,
          (status) => resolve(status === 'paid'),
        );
      } catch {
        resolve(false);
      }
    });
  }

  // Instant simulated confirmation in preview / test mode
  await new Promise((r) => setTimeout(r, 320));
  return true;
}

// --- Persistence & JSON Backup ---
export function loadGameState(): { state: GameState; offlineSeconds: number } {
  const fallback = createInitialGameState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { state: fallback, offlineSeconds: 0 };
    const parsed = JSON.parse(raw) as Partial<GameState>;
    const merged: GameState = {
      ...fallback,
      ...parsed,
      cash: bnParse(parsed.cash),
      totalRevenue: bnParse(parsed.totalRevenue),
      lastOfflineEarned: bnParse(parsed.lastOfflineEarned),
      openedVenueIds: Array.isArray(parsed.openedVenueIds) && parsed.openedVenueIds.length > 0
        ? Array.from(new Set(parsed.openedVenueIds))
        : [1],
      reservedNextVenueId: typeof parsed.reservedNextVenueId === 'number' ? parsed.reservedNextVenueId : null,
      venueProgress: (() => {
        const vp = parsed.venueProgress && typeof parsed.venueProgress === 'object'
          ? { ...parsed.venueProgress }
          : { ...fallback.venueProgress };
        const activeId = typeof parsed.activeVenueId === 'number' ? parsed.activeVenueId : 1;
        if (vp[activeId] && typeof vp[activeId].customersServed !== 'number') {
          vp[activeId] = {
            ...vp[activeId],
            customersServed: Math.min(typeof parsed.tapsTotal === 'number' ? parsed.tapsTotal : 0, 150),
          };
        }
        return vp;
      })(),
      unlockedDecors: Array.isArray(parsed.unlockedDecors) ? parsed.unlockedDecors : [],
      unlockedEras: Array.isArray(parsed.unlockedEras) && parsed.unlockedEras.length > 0
        ? parsed.unlockedEras
        : ['modern'],
      adminConfig: (parsed.version ?? 1) < 3
        ? { ...DEFAULT_ADMIN_CONFIG, starsPriceOverrides: { ...DEFAULT_ADMIN_CONFIG.starsPriceOverrides } }
        : {
            ...DEFAULT_ADMIN_CONFIG,
            ...(parsed.adminConfig ?? {}),
            starsPriceOverrides: {
              ...DEFAULT_ADMIN_CONFIG.starsPriceOverrides,
              ...(parsed.adminConfig?.starsPriceOverrides ?? {}),
            },
          },
      version: 3,
    };

    const now = Date.now();
    const last = typeof parsed.lastSavedAt === 'number' ? parsed.lastSavedAt : now;
    const elapsedSec = Math.max(0, Math.min(86400 * 3, Math.floor((now - last) / 1000)));
    return { state: merged, offlineSeconds: elapsedSec };
  } catch {
    return { state: fallback, offlineSeconds: 0 };
  }
}

export function saveGameState(state: GameState): void {
  try {
    const payload = { ...state, lastSavedAt: Date.now() };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Storage quota or privacy mode fallback
  }
}

export function exportSaveJson(state: GameState): string {
  return JSON.stringify({ ...state, exportedAt: Date.now() }, null, 2);
}

export function parseImportedSaveJson(jsonText: string): GameState | null {
  try {
    const parsed = JSON.parse(jsonText) as Partial<GameState>;
    if (!parsed || !Array.isArray(parsed.openedVenueIds) || !parsed.cash) return null;
    const base = createInitialGameState();
    return {
      ...base,
      ...parsed,
      cash: bnParse(parsed.cash),
      totalRevenue: bnParse(parsed.totalRevenue),
      lastOfflineEarned: bnParse(parsed.lastOfflineEarned),
      openedVenueIds: Array.from(new Set(parsed.openedVenueIds)),
      adminConfig: {
        ...DEFAULT_ADMIN_CONFIG,
        ...(parsed.adminConfig ?? {}),
        starsPriceOverrides: {
          ...DEFAULT_ADMIN_CONFIG.starsPriceOverrides,
          ...(parsed.adminConfig?.starsPriceOverrides ?? {}),
        },
      },
    };
  } catch {
    return null;
  }
}

// --- Web Audio API Synthesized Sound Effects ---
let audioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playSfx(kind: 'tap' | 'coin' | 'upgrade' | 'open' | 'reward' | 'vip' | 'prestige', enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const beep = (freq: number, start: number, dur: number, type: OscillatorType = 'sine', gainVal = 0.06) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + start);
    gain.gain.setValueAtTime(0.0001, now + start);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + dur + 0.02);
  };

  if (kind === 'tap') {
    beep(540 + Math.random() * 90, 0, 0.08, 'triangle', 0.05);
    beep(880, 0.02, 0.07, 'sine', 0.035);
  } else if (kind === 'coin') {
    beep(988, 0, 0.07, 'sine', 0.04);
    beep(1318, 0.055, 0.14, 'sine', 0.045);
  } else if (kind === 'upgrade') {
    beep(440, 0, 0.09, 'triangle', 0.06);
    beep(554, 0.06, 0.09, 'triangle', 0.06);
    beep(659, 0.12, 0.18, 'triangle', 0.07);
  } else if (kind === 'open' || kind === 'prestige') {
    beep(523, 0, 0.12, 'triangle', 0.07);
    beep(659, 0.09, 0.12, 'triangle', 0.07);
    beep(784, 0.18, 0.14, 'triangle', 0.07);
    beep(1046, 0.28, 0.35, 'sine', 0.08);
  } else if (kind === 'reward' || kind === 'vip') {
    beep(660, 0, 0.09, 'sine', 0.06);
    beep(880, 0.07, 0.09, 'sine', 0.06);
    beep(1174, 0.14, 0.22, 'sine', 0.07);
  }
}

export function playCashPickup(combo: number, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const semitone = Math.min(14, combo % 16);
  const baseFreq = 620 * Math.pow(2, semitone / 12);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(baseFreq, now);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.28, now + 0.08);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.06, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.15);
}
