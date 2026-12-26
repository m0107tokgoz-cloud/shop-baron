import { useCallback, useEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { CatalogModal } from './components/CatalogModal';
import { ManagementPanel } from './components/ManagementPanel';
import {
  AdminModal,
  AdSimModal,
  DecorCrateModal,
  OfflineModal,
  PickThreeModal,
  PrestigeModal,
  SettingsModal,
} from './components/Modals';
import { OnboardingTour } from './components/OnboardingTour';
import { TopHud } from './components/TopHud';
import { bn, bnAdd, bnFormat, bnGte, bnMul, bnSubFloorZero, type BigNum } from './game/bignum';
import { DECOR_ITEMS, SECTOR_BY_ID, VENUE_BY_ID, VENUE_CATALOG } from './game/catalog';
import { Isometric3DScene, type JuiceTrigger } from './game/three/Isometric3DScene';
import {
  createDefaultVenueProgress,
  createInitialGameState,
  getActiveCustomerServeRatePerSec,
  getEraThemeMeta,
  getFairUpgradeTarget,
  getNewVenueCost,
  getNextUniqueVenue,
  getTapValue,
  getThreeDistinctVenueChoices,
  getTotalIncomePerSec,
  getUpgradeCost,
  getVenueOrderIndex,
  getVenueUnlockRequirements,
  type UpgradeKey,
} from './game/economy';
import { t } from './game/i18n';
import {
  exportSaveJson,
  getTelegramUserName,
  initTelegramWebApp,
  loadGameState,
  parseImportedSaveJson,
  playSfx,
  purchaseStarsPack,
  registerAdModalLauncher,
  saveGameState,
  showRewardedAd,
  triggerHaptic,
} from './game/services';
import type {
  ActiveAdModal,
  ActiveTab,
  AdminConfig,
  AdPlacementKey,
  DecorItem,
  EraThemeId,
  GameState,
  StarsPackDef,
} from './game/types';

export default function App() {
  const [state, setState] = useState<GameState>(() => {
    const loaded = loadGameState();
    return loaded.state;
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [activeTab, setActiveTab] = useState<ActiveTab>('upgrade');

  // Modals & UI states
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [prestigeOpen, setPrestigeOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [adModal, setAdModal] = useState<ActiveAdModal | null>(null);
  const [pickThreeOpen, setPickThreeOpen] = useState(false);
  const [pickThreeSeed, setPickThreeSeed] = useState(0);
  const [offlineInfo, setOfflineInfo] = useState<{ open: boolean; amount: BigNum; seconds: number }>({
    open: false,
    amount: bn(0),
    seconds: 0,
  });
  const [decorReveal, setDecorReveal] = useState<{ item: DecorItem | null; bonusCash: BigNum | null }>({
    item: null,
    bonusCash: null,
  });
  const [toast, setToast] = useState<string | null>(null);
  const [juiceTrigger, setJuiceTrigger] = useState<JuiceTrigger | null>(null);
  const [oppIdx, setOppIdx] = useState(0);

  const stateRef = useRef(state);
  stateRef.current = state;
  const eventSeq = useRef(1);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const pushFloat = useCallback((text: string, _xNorm = 0.5, _yNorm = 0.45, _color = '#F59E0B') => {
    showToast(text);
  }, [showToast]);

  const pushJuice = useCallback((kind: 'upgrade' | 'confetti' | 'venue') => {
    eventSeq.current += 1;
    setJuiceTrigger({ id: eventSeq.current, kind });
  }, []);

  const pushConfetti = useCallback((intense = false) => {
    pushJuice(intense ? 'venue' : 'confetti');
  }, [pushJuice]);

  // Cycle the floating instant Opportunity Ad Bubble across the 9 non-turbo ad offers
  useEffect(() => {
    const id = window.setInterval(() => {
      setOppIdx((prev) => (prev + 1) % 9);
    }, 11000);
    return () => window.clearInterval(id);
  }, []);

  // Init Telegram WebApp, Ad Modal bridge, and Offline Earnings check
  useEffect(() => {
    initTelegramWebApp();
    registerAdModalLauncher((modal) => setAdModal(modal));

    const { state: loaded, offlineSeconds } = loadGameState();
    if (offlineSeconds >= 60) {
      const ips = getTotalIncomePerSec(loaded, Date.now());
      const earned = bnMul(ips, offlineSeconds * 0.5);
      if (earned.m > 0) {
        setOfflineInfo({ open: true, amount: earned, seconds: offlineSeconds });
      }
    } else if (!loaded.tourCompleted) {
      const timer = window.setTimeout(() => setTourOpen(true), 450);
      return () => {
        window.clearTimeout(timer);
        registerAdModalLauncher(null);
      };
    }

    return () => registerAdModalLauncher(null);
  }, []);

  // Sync Tailwind v4 .dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.theme]);

  // Real-time game economy loop (200ms ticks)
  useEffect(() => {
    const tickId = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      setState((prev) => {
        const ips = getTotalIncomePerSec(prev, now);
        const gain = bnMul(ips, 0.2);
        const custGain = getActiveCustomerServeRatePerSec(prev, now) * 0.2;
        if (gain.m === 0 && custGain === 0) return prev;
        const prog = prev.venueProgress[prev.activeVenueId] ?? createDefaultVenueProgress(prev.activeVenueId);
        return {
          ...prev,
          cash: gain.m === 0 ? prev.cash : bnAdd(prev.cash, gain),
          totalRevenue: gain.m === 0 ? prev.totalRevenue : bnAdd(prev.totalRevenue, gain),
          venueProgress:
            custGain > 0
              ? {
                  ...prev.venueProgress,
                  [prev.activeVenueId]: {
                    ...prog,
                    customersServed: (prog.customersServed ?? 0) + custGain,
                  },
                }
              : prev.venueProgress,
        };
      });
    }, 200);
    return () => window.clearInterval(tickId);
  }, []);

  // Auto-save to localStorage every 5s and on unload
  useEffect(() => {
    const saveId = window.setInterval(() => {
      saveGameState(stateRef.current);
    }, 5000);
    const onHide = () => saveGameState(stateRef.current);
    window.addEventListener('beforeunload', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.clearInterval(saveId);
      window.removeEventListener('beforeunload', onHide);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, []);

  const tr = t(state.language);
  const activeVenue = VENUE_BY_ID[state.activeVenueId] ?? VENUE_CATALOG[0];
  const activeProg = state.venueProgress[state.activeVenueId] ?? createDefaultVenueProgress(state.activeVenueId);
  const incomePerSec = getTotalIncomePerSec(state, nowMs);
  const currentTapValue = getTapValue(state, nowMs);
  const turboRemainingSec = Math.max(0, (state.turboEndsAt - nowMs) / 1000);
  const goldenRemainingSec = Math.max(0, (state.goldenHourEndsAt - nowMs) / 1000);
  const vipRemainingSec = Math.max(0, (state.vipWaveEndsAt - nowMs) / 1000);
  const eraMeta = getEraThemeMeta(state.eraTheme);
  const playerName = getTelegramUserName(state.language === 'en' ? 'Boss' : 'Patron');

  // --- Tap Canvas Handler (strictly 2 cash per sale on V-0001 Lv 1!) ---
  const handleTapScene = useCallback(
    (xNorm: number, yNorm: number, collectedCash: boolean) => {
      const now = Date.now();
      const baseTap = getTapValue(stateRef.current, now);
      const payout = collectedCash ? bnMul(baseTap, 2) : baseTap;
      playSfx(collectedCash ? 'coin' : 'tap', stateRef.current.soundEnabled);
      triggerHaptic(collectedCash ? 'medium' : 'light');
      pushFloat(
        `+${bnFormat(payout, 1)}`,
        xNorm,
        yNorm,
        collectedCash || stateRef.current.goldenHourEndsAt > now ? '#FBBF24' : '#10B981',
      );
      setState((prev) => {
        const prog = prev.venueProgress[prev.activeVenueId] ?? createDefaultVenueProgress(prev.activeVenueId);
        return {
          ...prev,
          cash: bnAdd(prev.cash, payout),
          totalRevenue: bnAdd(prev.totalRevenue, payout),
          tapsTotal: prev.tapsTotal + 1,
          venueProgress: {
            ...prev.venueProgress,
            [prev.activeVenueId]: {
              ...prog,
              customersServed: (prog.customersServed ?? 0) + 1,
            },
          },
        };
      });
    },
    [pushFloat],
  );

  // --- Upgrade Station or Staff ---
  const handleUpgrade = useCallback(
    (key: UpgradeKey) => {
      setState((prev) => {
        const prog = prev.venueProgress[prev.activeVenueId] ?? createDefaultVenueProgress(prev.activeVenueId);
        const orderIdx = getVenueOrderIndex(prev, prev.activeVenueId);
        const cost = getUpgradeCost(prev.activeVenueId, key, prog[key], orderIdx);
        if (!bnGte(prev.cash, cost)) return prev;
        playSfx('upgrade', prev.soundEnabled);
        triggerHaptic('light');
        pushJuice('upgrade');
        pushFloat('+1 Sv.', 0.5, 0.38, '#14B8A6');
        return {
          ...prev,
          cash: bnSubFloorZero(prev.cash, cost),
          venueProgress: {
            ...prev.venueProgress,
            [prev.activeVenueId]: {
              ...prog,
              [key]: prog[key] + 1,
            },
          },
        };
      });
    },
    [pushFloat, pushJuice],
  );

  // --- Open Specific Unique Venue (Strictly Enforces ALL 3 Conditions!) ---
  const openVenueById = useCallback(
    (venueId: number) => {
      const v = VENUE_BY_ID[venueId];
      if (!v) return;
      let opened = false;
      setState((prev) => {
        if (prev.openedVenueIds.includes(venueId)) {
          return { ...prev, activeVenueId: venueId };
        }
        const reqs = getVenueUnlockRequirements(prev);
        if (!reqs.allMet) return prev;
        opened = true;
        const cost = getNewVenueCost(prev);
        playSfx('open', prev.soundEnabled);
        triggerHaptic('heavy');
        pushConfetti(true);
        const nextOpened = [...prev.openedVenueIds, venueId];
        return {
          ...prev,
          cash: bnSubFloorZero(prev.cash, cost),
          activeVenueId: venueId,
          openedVenueIds: nextOpened,
          lastOpenedSectorId: v.sectorId,
          reservedNextVenueId: null,
          nextVenueDiscountStacks: 0,
          venueProgress: {
            ...prev.venueProgress,
            [venueId]: prev.venueProgress[venueId] ?? createDefaultVenueProgress(venueId),
          },
        };
      });
      if (opened) {
        showToast(stateRef.current.language === 'en' ? `Opened: ${v.nameEn}` : `Açıldı: ${v.nameTr}`);
      }
    },
    [pushConfetti, showToast],
  );

  const handleOpenNextVenue = useCallback(() => {
    const next = getNextUniqueVenue(
      stateRef.current.openedVenueIds,
      stateRef.current.lastOpenedSectorId,
      stateRef.current.reservedNextVenueId,
    );
    if (!next) return;
    openVenueById(next.id);
  }, [openVenueById]);

  // --- ALL 10 Unlimited Rewarded Ad Handlers (Fair & Effort-Preserving) ---
  const applyAdReward = useCallback(
    (key: AdPlacementKey) => {
      const now = Date.now();
      playSfx('reward', stateRef.current.soundEnabled);
      triggerHaptic('medium');

      if (key === 'turbo_3x') {
        setState((prev) => {
          const addMs = prev.adminConfig.turboMinutesPerAd * 60 * 1000;
          const base = Math.max(now, prev.turboEndsAt);
          return {
            ...prev,
            turboEndsAt: base + addMs,
            adsWatchedTotal: prev.adsWatchedTotal + 1,
          };
        });
        pushConfetti(false);
        const mins = stateRef.current.adminConfig.turboMinutesPerAd;
        const mult = stateRef.current.adminConfig.turboMultiplier;
        showToast(stateRef.current.language === 'en' ? `+${mins}m ${mult}x Turbo stacked!` : `+${mins} dk ${mult}x Turbo eklendi!`);
      } else if (key === 'vip_bus') {
        setState((prev) => ({
          ...prev,
          vipWaveEndsAt: Math.max(now, prev.vipWaveEndsAt) + prev.adminConfig.vipDurationSec * 1000,
          adsWatchedTotal: prev.adsWatchedTotal + 1,
        }));
        playSfx('vip', stateRef.current.soundEnabled);
        pushConfetti(false);
        showToast(
          stateRef.current.language === 'en'
            ? `VIP wave: ${stateRef.current.adminConfig.vipDurationSec}s (+50% tip)!`
            : `VIP dalgası: ${stateRef.current.adminConfig.vipDurationSec} sn (+%50 bahşiş)!`,
        );
      } else if (key === 'cash_rain') {
        setState((prev) => {
          const ips = getTotalIncomePerSec(prev, now);
          const bonus = ips.m > 0
            ? bnMul(ips, prev.adminConfig.cashRainMinutes * 60)
            : bn(prev.adminConfig.cashRainBaseCash);
          pushFloat(`+${bnFormat(bonus, 1)}`, 0.5, 0.36, '#10B981');
          pushConfetti(false);
          return {
            ...prev,
            cash: bnAdd(prev.cash, bonus),
            totalRevenue: bnAdd(prev.totalRevenue, bonus),
            adsWatchedTotal: prev.adsWatchedTotal + 1,
          };
        });
      } else if (key === 'free_upgrade') {
        setState((prev) => {
          const target = getFairUpgradeTarget(prev);
          const prog = prev.venueProgress[prev.activeVenueId] ?? createDefaultVenueProgress(prev.activeVenueId);
          pushJuice('upgrade');
          pushFloat('+1 Sv.', 0.5, 0.35, '#14B8A6');
          return {
            ...prev,
            adsWatchedTotal: prev.adsWatchedTotal + 1,
            venueProgress: {
              ...prev.venueProgress,
              [prev.activeVenueId]: {
                ...prog,
                [target.key]: prog[target.key] + 1,
              },
            },
          };
        });
      } else if (key === 'venue_discount') {
        setState((prev) => {
          const maxStacks = Math.ceil(prev.adminConfig.venueDiscountMaxPct / Math.max(1, prev.adminConfig.venueDiscountPctPerAd));
          const nextStacks = Math.min(maxStacks, prev.nextVenueDiscountStacks + 1);
          const pct = Math.min(prev.adminConfig.venueDiscountMaxPct, nextStacks * prev.adminConfig.venueDiscountPctPerAd);
          showToast(
            stateRef.current.language === 'en'
              ? `Next venue discount: -${pct}% (max ${prev.adminConfig.venueDiscountMaxPct}%)`
              : `Mekân indirimi: -%${pct} (maks %${prev.adminConfig.venueDiscountMaxPct})`,
          );
          return {
            ...prev,
            nextVenueDiscountStacks: nextStacks,
            adsWatchedTotal: prev.adsWatchedTotal + 1,
          };
        });
      } else if (key === 'pick_three') {
        setState((prev) => ({ ...prev, adsWatchedTotal: prev.adsWatchedTotal + 1 }));
        setPickThreeSeed((s) => s + 1);
        setPickThreeOpen(true);
      } else if (key === 'decor_crate') {
        setState((prev) => {
          const remaining = DECOR_ITEMS.filter((d) => !prev.unlockedDecors.includes(d.id));
          if (remaining.length > 0) {
            const pick = remaining[Math.floor(Math.random() * remaining.length)];
            setDecorReveal({ item: pick, bonusCash: null });
            pushConfetti(false);
            return {
              ...prev,
              unlockedDecors: [...prev.unlockedDecors, pick.id],
              adsWatchedTotal: prev.adsWatchedTotal + 1,
            };
          }
          const ips = getTotalIncomePerSec(prev, now);
          const bonus = ips.m > 0 ? bnMul(ips, 120) : bn(50);
          setDecorReveal({ item: null, bonusCash: bonus });
          pushConfetti(false);
          return {
            ...prev,
            cash: bnAdd(prev.cash, bonus),
            totalRevenue: bnAdd(prev.totalRevenue, bonus),
            adsWatchedTotal: prev.adsWatchedTotal + 1,
          };
        });
      } else if (key === 'chain_2x') {
        setState((prev) => ({
          ...prev,
          chainPassiveMultExp: prev.chainPassiveMultExp + 1,
          adsWatchedTotal: prev.adsWatchedTotal + 1,
        }));
        showToast(
          stateRef.current.language === 'en'
            ? 'Older venues passive +25%!'
            : 'Eski mekân pasif geliri +%25!',
        );
      } else if (key === 'golden_hour') {
        setState((prev) => ({
          ...prev,
          goldenHourEndsAt: Math.max(now, prev.goldenHourEndsAt) + prev.adminConfig.goldenHourDurationSec * 1000,
          adsWatchedTotal: prev.adsWatchedTotal + 1,
        }));
        pushConfetti(false);
        showToast(
          stateRef.current.language === 'en'
            ? `Golden Hour ${stateRef.current.adminConfig.goldenHourMult}x (${stateRef.current.adminConfig.goldenHourDurationSec}s)!`
            : `Altın Saat ${stateRef.current.adminConfig.goldenHourMult}x (${stateRef.current.adminConfig.goldenHourDurationSec} sn)!`,
        );
      } else if (key === 'offline_3x') {
        setState((prev) => {
          const ips = getTotalIncomePerSec(prev, now);
          const fallback = ips.m > 0 ? bnMul(ips, 120) : bn(30);
          const base = offlineInfo.amount.m > 0 ? offlineInfo.amount : fallback;
          const bonus = bnMul(base, 2);
          pushFloat(`+${bnFormat(bonus, 1)}`, 0.5, 0.35, '#F59E0B');
          pushConfetti(false);
          return {
            ...prev,
            cash: bnAdd(prev.cash, bonus),
            totalRevenue: bnAdd(prev.totalRevenue, bonus),
            adsWatchedTotal: prev.adsWatchedTotal + 1,
          };
        });
        setOfflineInfo({ open: false, amount: bn(0), seconds: 0 });
      }
    },
    [offlineInfo.amount, pushConfetti, pushFloat, pushJuice, showToast],
  );

  const handleWatchAd = useCallback(
    async (key: AdPlacementKey) => {
      const lang = stateRef.current.language;
      const dict = t(lang);
      const titles: Record<AdPlacementKey, [string, string]> = {
        turbo_3x: [dict.adTurboTitle, dict.adTurboDesc],
        vip_bus: [dict.adVipTitle, dict.adVipDesc],
        cash_rain: [dict.adCashRainTitle, dict.adCashRainDesc],
        free_upgrade: [dict.adFreeUpgTitle, dict.adFreeUpgDesc],
        venue_discount: [dict.adDiscountTitle, dict.adDiscountDesc],
        pick_three: [dict.adPickThreeTitle, dict.adPickThreeDesc],
        decor_crate: [dict.adDecorTitle, dict.adDecorDesc],
        chain_2x: [dict.adChain2xTitle, dict.adChain2xDesc],
        golden_hour: [dict.adGoldenTitle, dict.adGoldenDesc],
        offline_3x: [dict.adOfflineTitle, dict.adOfflineDesc],
      };
      const [title, desc] = titles[key];
      const ok = await showRewardedAd(key, title, desc);
      if (ok) applyAdReward(key);
    },
    [applyAdReward],
  );

  // --- Telegram Stars Pack Purchase ---
  const handleBuyStars = useCallback(
    async (pack: StarsPackDef) => {
      const price = stateRef.current.adminConfig.starsPriceOverrides[pack.id] ?? pack.stars;
      const paid = await purchaseStarsPack(pack, price);
      if (!paid) return;
      const now = Date.now();
      playSfx('prestige', stateRef.current.soundEnabled);
      pushConfetti(true);

      setState((prev) => {
        if (pack.id === 'vip_turbo') {
          return {
            ...prev,
            vipWaveEndsAt: Math.max(now, prev.vipWaveEndsAt) + 120 * 1000,
            turboEndsAt: Math.max(now, prev.turboEndsAt) + 30 * 60 * 1000,
          };
        }
        if (pack.id === 'choice_cash') {
          const bonus = bnMul(getTotalIncomePerSec(prev, now), 1800);
          return {
            ...prev,
            pickThreeTickets: prev.pickThreeTickets + 1,
            cash: bnAdd(prev.cash, bonus),
            totalRevenue: bnAdd(prev.totalRevenue, bonus),
          };
        }
        if (pack.id === 'venue_2x') {
          const prog = prev.venueProgress[prev.activeVenueId] ?? createDefaultVenueProgress(prev.activeVenueId);
          return {
            ...prev,
            venueProgress: {
              ...prev.venueProgress,
              [prev.activeVenueId]: { ...prog, hasDoubleIncomeStar: true },
            },
          };
        }
        if (pack.id === 'chain_speed') {
          return {
            ...prev,
            permanentChainSpeedMult: Number((prev.permanentChainSpeedMult + 0.5).toFixed(2)),
            autoTipCollector: true,
          };
        }
        if (pack.id === 'gold_sign') {
          return { ...prev, goldenSignOwned: true };
        }
        return prev;
      });
      showToast(stateRef.current.language === 'en' ? 'Stars pack activated!' : 'Stars paketi aktif edildi!');
    },
    [pushConfetti, showToast],
  );

  // --- Pick 3 Button from Upgrade Card (reserves target; still requires 3 goals!) ---
  const handleOpenPickThreeFromCard = useCallback(() => {
    if (stateRef.current.pickThreeTickets > 0) {
      setState((prev) => ({ ...prev, pickThreeTickets: Math.max(0, prev.pickThreeTickets - 1) }));
      setPickThreeSeed((s) => s + 1);
      setPickThreeOpen(true);
    } else {
      handleWatchAd('pick_three');
    }
  }, [handleWatchAd]);

  // --- Prestige into Next Era ---
  const handlePrestige = useCallback(
    (era: EraThemeId) => {
      playSfx('prestige', stateRef.current.soundEnabled);
      pushConfetti(true);
      setPrestigeOpen(false);
      setState((prev) => ({
        ...prev,
        cash: bn(100),
        activeVenueId: 1,
        openedVenueIds: [1],
        lastOpenedSectorId: VENUE_BY_ID[1].sectorId,
        venueProgress: { 1: createDefaultVenueProgress(1) },
        prestigeCount: prev.prestigeCount + 1,
        prestigeMultiplier: prev.prestigeMultiplier * 4,
        eraTheme: era,
        unlockedEras: prev.unlockedEras.includes(era) ? prev.unlockedEras : [...prev.unlockedEras, era],
        nextVenueDiscountStacks: 0,
      }));
    },
    [pushConfetti],
  );

  // --- JSON Backup Export / Import ---
  const handleExportJson = useCallback(() => {
    const content = exportSaveJson(stateRef.current);
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shop-baron-yedek-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleImportJson = useCallback((raw: string): boolean => {
    const parsed = parseImportedSaveJson(raw);
    if (!parsed) return false;
    setState(parsed);
    saveGameState(parsed);
    return true;
  }, []);

  const pickThreeChoices = getThreeDistinctVenueChoices(
    state.openedVenueIds,
    state.lastOpenedSectorId,
    pickThreeSeed,
  );

  const activeSector = SECTOR_BY_ID[activeVenue.sectorId];

  return (
    <div className="flex flex-col h-full w-full bg-[#F4F5F0] dark:bg-[#171412] text-stone-900 dark:text-stone-100 overflow-hidden">
      {/* Compact Top HUD */}
      <TopHud
        language={state.language}
        cash={state.cash}
        incomePerSec={incomePerSec}
        openedCount={state.openedVenueIds.length}
        turboRemainingSec={turboRemainingSec}
        goldenRemainingSec={goldenRemainingSec}
        vipRemainingSec={vipRemainingSec}
        onTriggerTurboAd={() => handleWatchAd('turbo_3x')}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenCatalog={() => setCatalogOpen(true)}
      />

      {/* Responsive Split: Stacked 9:16 mobile / Side-by-side desktop */}
      <main className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Real Three.js 3D Isometric Live Canvas Stage */}
        <div
          id="tour-canvas-stage"
          className="relative w-full h-[46%] sm:h-[49%] lg:h-full lg:flex-1 min-h-[260px] overflow-hidden shrink-0"
        >
          <Isometric3DScene
            venue={activeVenue}
            progress={activeProg}
            language={state.language}
            theme={state.theme}
            eraTheme={state.eraTheme}
            unlockedDecors={state.unlockedDecors}
            goldenSignOwned={state.goldenSignOwned}
            turboActive={turboRemainingSec > 0}
            vipActive={vipRemainingSec > 0}
            goldenHourActive={goldenRemainingSec > 0}
            autoTipCollector={state.autoTipCollector}
            soundEnabled={state.soundEnabled}
            npcDensityMult={state.adminConfig.npcDensityMult}
            juiceTrigger={juiceTrigger}
            onTapScene={handleTapScene}
            currentTapValue={currentTapValue}
            tapHintText={tr.tapHint}
          />

          {/* Quiet Unboxed Venue Metadata Strip at top-left of stage */}
          <div className="pointer-events-none absolute top-3 left-3.5 right-3.5 flex items-start justify-between gap-2">
            <div className="min-w-0 drop-shadow-sm">
              <div className="font-display text-sm sm:text-base font-bold text-stone-900 dark:text-stone-50 truncate">
                {state.language === 'en' ? activeVenue.nameEn : activeVenue.nameTr}
              </div>
              <div className="text-[11px] font-medium text-stone-700/90 dark:text-stone-200/85 truncate">
                {activeVenue.code} · {state.language === 'en' ? activeSector.nameEn : activeSector.nameTr} ·{' '}
                {state.language === 'en' ? eraMeta.nameEn : eraMeta.nameTr}
              </div>
            </div>
            {state.prestigeCount > 0 && (
              <div className="font-mono-num text-[11px] font-bold text-amber-800 dark:text-amber-300 shrink-0">
                P{state.prestigeCount} · ×{state.prestigeMultiplier}
              </div>
            )}
          </div>

          {/* Rotating Instant Rewarded Ad Opportunity Bubble (zero backdrop-blur over WebGL!) */}
          {(() => {
            const offers: Array<{ key: AdPlacementKey; label: string }> = [
              { key: 'vip_bus', label: tr.adVipTitle },
              { key: 'cash_rain', label: tr.adCashRainTitle },
              { key: 'free_upgrade', label: tr.adFreeUpgTitle },
              { key: 'venue_discount', label: tr.adDiscountTitle },
              { key: 'pick_three', label: tr.adPickThreeTitle },
              { key: 'decor_crate', label: tr.adDecorTitle },
              { key: 'chain_2x', label: tr.adChain2xTitle },
              { key: 'golden_hour', label: tr.adGoldenTitle },
              { key: 'offline_3x', label: tr.adOfflineTitle },
            ];
            const offer = offers[oppIdx % offers.length];
            return (
              <button
                type="button"
                onClick={() => handleWatchAd(offer.key)}
                className="absolute right-3 bottom-3 h-9 px-3 rounded-xl bg-amber-500 text-stone-950 text-[11px] font-bold shadow-md flex items-center gap-1.5 whitespace-nowrap hover:bg-amber-400 active:scale-95 transition-transform cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current shrink-0" />
                <span className="max-w-[140px] truncate">{offer.label}</span>
              </button>
            );
          })()}

          {/* Toast notification */}
          {toast && (
            <div className="pointer-events-none absolute bottom-14 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-xl bg-stone-900/90 dark:bg-stone-100/95 text-white dark:text-stone-900 text-xs font-semibold shadow-lg whitespace-nowrap animate-pop-in">
              {toast}
            </div>
          )}
        </div>

        {/* Management Panel (Bottom on Mobile / Docked Right on Desktop) */}
        <div className="flex-1 lg:flex-none lg:w-[420px] xl:w-[450px] min-h-0 flex flex-col">
          <ManagementPanel
            state={state}
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            onUpgrade={handleUpgrade}
            onOpenNextVenue={handleOpenNextVenue}
            onOpenPickThreeModal={handleOpenPickThreeFromCard}
            onOpenCatalog={() => setCatalogOpen(true)}
            onWatchAd={handleWatchAd}
            onBuyStars={handleBuyStars}
            onSelectVenue={(vid) => setState((prev) => ({ ...prev, activeVenueId: vid }))}
            onOpenPrestige={() => setPrestigeOpen(true)}
            playerName={playerName}
          />
        </div>
      </main>

      {/* Modals */}
      <CatalogModal
        open={catalogOpen}
        state={state}
        onClose={() => setCatalogOpen(false)}
        onVisitVenue={(vid) => setState((prev) => ({ ...prev, activeVenueId: vid }))}
        onOpenNextVenue={handleOpenNextVenue}
      />

      <PickThreeModal
        open={pickThreeOpen}
        choices={pickThreeChoices}
        language={state.language}
        onClose={() => setPickThreeOpen(false)}
        onPick={(vid) => {
          setPickThreeOpen(false);
          const v = VENUE_BY_ID[vid];
          if (v) {
            setState((prev) => ({ ...prev, reservedNextVenueId: vid }));
            showToast(
              stateRef.current.language === 'en'
                ? `Next target: ${v.nameEn}`
                : `Hedef seçildi: ${v.nameTr}`,
            );
          }
        }}
      />

      <OfflineModal
        open={offlineInfo.open}
        amount={offlineInfo.amount}
        seconds={offlineInfo.seconds}
        language={state.language}
        onClaim1x={() => {
          setState((prev) => ({
            ...prev,
            cash: bnAdd(prev.cash, offlineInfo.amount),
            totalRevenue: bnAdd(prev.totalRevenue, offlineInfo.amount),
          }));
          setOfflineInfo({ open: false, amount: bn(0), seconds: 0 });
        }}
        onClaim3xAd={() => handleWatchAd('offline_3x')}
      />

      <DecorCrateModal
        item={decorReveal.item}
        bonusCash={decorReveal.bonusCash}
        language={state.language}
        onClose={() => setDecorReveal({ item: null, bonusCash: null })}
      />

      <PrestigeModal
        open={prestigeOpen}
        state={state}
        onClose={() => setPrestigeOpen(false)}
        onPrestige={handlePrestige}
      />

      <SettingsModal
        open={settingsOpen}
        state={state}
        onClose={() => setSettingsOpen(false)}
        onUpdatePrefs={(patch) => setState((prev) => ({ ...prev, ...patch }))}
        onReplayTour={() => setTourOpen(true)}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onOpenAdmin={() => {
          setSettingsOpen(false);
          setAdminOpen(true);
        }}
      />

      <AdminModal
        open={adminOpen}
        config={state.adminConfig}
        language={state.language}
        onClose={() => setAdminOpen(false)}
        onSaveConfig={(next: AdminConfig) => setState((prev) => ({ ...prev, adminConfig: next }))}
        onGrantCash={() =>
          setState((prev) => {
            const grant = bnMul(getTotalIncomePerSec(prev, Date.now()), 6000);
            const fallback = grant.m > 0 ? grant : bn(50000);
            return {
              ...prev,
              cash: bnAdd(prev.cash, fallback),
              totalRevenue: bnAdd(prev.totalRevenue, fallback),
            };
          })
        }
        onUnlockAllTest={() =>
          setState((prev) => {
            const allIds = VENUE_CATALOG.map((v) => v.id);
            const nextProg = { ...prev.venueProgress };
            for (const id of allIds) {
              if (!nextProg[id]) nextProg[id] = createDefaultVenueProgress(id);
            }
            return {
              ...prev,
              openedVenueIds: allIds,
              venueProgress: nextProg,
            };
          })
        }
        onResetGame={() => {
          const fresh = createInitialGameState();
          setState(fresh);
          saveGameState(fresh);
          setAdminOpen(false);
        }}
      />

      <AdSimModal
        modal={adModal}
        language={state.language}
        onDone={(completed) => {
          const current = adModal;
          setAdModal(null);
          current?.resolve(completed);
        }}
      />

      <OnboardingTour
        open={tourOpen}
        language={state.language}
        onComplete={() => {
          setTourOpen(false);
          setState((prev) => ({ ...prev, tourCompleted: true }));
        }}
      />
    </div>
  );
}
