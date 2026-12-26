import {
  ArrowUpCircle,
  Bus,
  Check,
  Coins,
  Crown,
  Gift,
  Layers,
  Map,
  Percent,
  Play,
  Sparkles,
  Star,
  Store,
  Timer,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { bnFormat, bnGte } from '../game/bignum';
import { SECTOR_BY_ID, STARS_PACKS, VENUE_BY_ID } from '../game/catalog';
import {
  createDefaultVenueProgress,
  getCashProgressPct,
  getNewVenueCost,
  getNextUniqueVenue,
  getNextVenueDiscountPercent,
  getOlderVenueChainBonusPct,
  getUpgradeCost,
  getVenueOrderIndex,
  getVenueUnlockRequirements,
  type UpgradeKey,
} from '../game/economy';
import { t } from '../game/i18n';
import type { ActiveTab, AdPlacementKey, GameState, StarsPackDef } from '../game/types';

interface ManagementPanelProps {
  state: GameState;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onUpgrade: (key: UpgradeKey) => void;
  onOpenNextVenue: () => void;
  onOpenPickThreeModal: () => void;
  onOpenCatalog: () => void;
  onWatchAd: (key: AdPlacementKey) => void;
  onBuyStars: (pack: StarsPackDef) => void;
  onSelectVenue: (venueId: number) => void;
  onOpenPrestige: () => void;
  playerName: string;
}

const LEADERBOARD_BASE = [
  { name: 'Deniz K.', venues: 842, rev: '4.2Qa', prestige: 2 },
  { name: 'Efe A.', venues: 519, rev: '810T', prestige: 1 },
  { name: 'Maya L.', venues: 304, rev: '12.6B', prestige: 0 },
  { name: 'Kerem T.', venues: 118, rev: '420M', prestige: 0 },
  { name: 'Sofia R.', venues: 42, rev: '8.4M', prestige: 0 },
];

export function ManagementPanel({
  state,
  activeTab,
  onSelectTab,
  onUpgrade,
  onOpenNextVenue,
  onOpenPickThreeModal,
  onOpenCatalog,
  onWatchAd,
  onBuyStars,
  onSelectVenue,
  onOpenPrestige,
  playerName,
}: ManagementPanelProps) {
  const tr = t(state.language);
  const activeProg = state.venueProgress[state.activeVenueId] ?? createDefaultVenueProgress(state.activeVenueId);
  const activeVenue = VENUE_BY_ID[state.activeVenueId];
  const nextVenue = getNextUniqueVenue(state.openedVenueIds, state.lastOpenedSectorId, state.reservedNextVenueId);
  const newVenueCost = getNewVenueCost(state);
  const reqs = getVenueUnlockRequirements(state);
  const canOpenNewVenue = Boolean(nextVenue) && reqs.allMet;
  const discountPct = getNextVenueDiscountPercent(state);
  const all1000Opened = state.openedVenueIds.length >= 1000;
  const cashPct = getCashProgressPct(reqs.cashCurrent, reqs.cashTarget);
  const chainBonusPct = getOlderVenueChainBonusPct(state);
  const activeOrderIdx = getVenueOrderIndex(state, state.activeVenueId);

  const stationItems: Array<{ key: UpgradeKey; name: string; desc: string }> = [
    { key: 'counterLevel', name: tr.counterName, desc: tr.counterDesc },
    { key: 'registerLevel', name: tr.registerName, desc: tr.registerDesc },
    { key: 'decorLevel', name: tr.decorName, desc: tr.decorDesc },
  ];

  const staffItems: Array<{ key: UpgradeKey; name: string }> = [
    { key: 'staffProducer', name: tr.staffProducer },
    { key: 'staffCashier', name: tr.staffCashier },
    { key: 'staffStocker', name: tr.staffStocker },
    { key: 'staffCleaner', name: tr.staffCleaner },
  ];

  const adButtons: Array<{
    key: AdPlacementKey;
    title: string;
    desc: string;
    icon: typeof Zap;
    tone: string;
  }> = [
    { key: 'turbo_3x', title: tr.adTurboTitle, desc: tr.adTurboDesc, icon: Zap, tone: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
    { key: 'vip_bus', title: tr.adVipTitle, desc: tr.adVipDesc, icon: Bus, tone: 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-300' },
    { key: 'cash_rain', title: tr.adCashRainTitle, desc: tr.adCashRainDesc, icon: Coins, tone: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
    { key: 'free_upgrade', title: tr.adFreeUpgTitle, desc: tr.adFreeUpgDesc, icon: ArrowUpCircle, tone: 'bg-teal-500/15 text-teal-700 dark:text-teal-300' },
    { key: 'venue_discount', title: tr.adDiscountTitle, desc: `${tr.adDiscountDesc}${discountPct > 0 ? ` (-${discountPct}%)` : ''}`, icon: Percent, tone: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
    { key: 'pick_three', title: tr.adPickThreeTitle, desc: tr.adPickThreeDesc, icon: Layers, tone: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300' },
    { key: 'decor_crate', title: tr.adDecorTitle, desc: `${tr.adDecorDesc} (${state.unlockedDecors.length}/12)`, icon: Gift, tone: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' },
    { key: 'chain_2x', title: tr.adChain2xTitle, desc: `${tr.adChain2xDesc} (+${state.chainPassiveMultExp * 25}%)`, icon: Store, tone: 'bg-violet-500/15 text-violet-700 dark:text-violet-300' },
    { key: 'golden_hour', title: tr.adGoldenTitle, desc: tr.adGoldenDesc, icon: Timer, tone: 'bg-orange-500/15 text-orange-700 dark:text-orange-300' },
    { key: 'offline_3x', title: tr.adOfflineTitle, desc: tr.adOfflineDesc, icon: Sparkles, tone: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  ];

  const tabs: Array<{ id: ActiveTab; label: string; icon: typeof ArrowUpCircle; tourId?: string }> = [
    { id: 'upgrade', label: tr.tabUpgrade, icon: ArrowUpCircle, tourId: 'tour-tab-upgrade' },
    { id: 'ads', label: tr.tabAds, icon: Play, tourId: 'tour-tab-ads' },
    { id: 'stars', label: tr.tabStars, icon: Star },
    { id: 'rank', label: tr.tabRank, icon: Trophy },
    { id: 'venues', label: tr.tabVenues, icon: Map, tourId: 'tour-tab-venues' },
  ];

  const handleTabClick = (tab: ActiveTab) => {
    if (tab === 'venues') {
      onOpenCatalog();
    } else {
      onSelectTab(tab);
    }
  };

  const recentOpened = [...state.openedVenueIds].slice(-8).reverse();

  return (
    <section className="flex flex-col h-full bg-[#F9FAF6] dark:bg-[#1E1A17] border-t lg:border-t-0 lg:border-l border-stone-200 dark:border-stone-800">
      {/* Scrollable workspace content */}
      <div className="flex-1 overflow-y-auto custom-scroll p-3.5 space-y-4">
        {/* Global Prestige Banner when 1,000/1,000 opened */}
        {all1000Opened && (
          <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 space-y-2">
            <div className="flex items-center gap-2 font-display font-bold text-stone-900 dark:text-amber-200">
              <Crown className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              <span>{tr.prestigeReadyTitle}</span>
            </div>
            <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">{tr.prestigeReadyDesc}</p>
            <button
              type="button"
              onClick={onOpenPrestige}
              className="w-full h-10 rounded-xl bg-amber-500 text-stone-950 font-semibold text-sm hover:bg-amber-400 transition-colors cursor-pointer"
            >
              {tr.prestigeAction}
            </button>
          </div>
        )}

        {/* TAB 1: UPGRADES & STAFF */}
        {activeTab === 'upgrade' && (
          <div className="space-y-4">
            {/* Next Unique Venue Card */}
            {nextVenue && (
              <div
                id="tour-new-venue-card"
                className="p-3.5 rounded-2xl bg-white dark:bg-[#27221E] border border-stone-200/80 dark:border-stone-700/80 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-teal-700 dark:text-teal-400">
                      {tr.nextUniqueTitle} · {nextVenue.code}
                      {state.reservedNextVenueId === nextVenue.id ? ` · ${tr.reservedLabel}` : ''}
                    </div>
                    <div className="font-display text-base font-bold text-stone-900 dark:text-stone-50 truncate">
                      {state.language === 'en' ? nextVenue.nameEn : nextVenue.nameTr}
                    </div>
                    <div className="text-xs text-stone-500 dark:text-stone-400">
                      {state.language === 'en'
                        ? SECTOR_BY_ID[nextVenue.sectorId].nameEn
                        : SECTOR_BY_ID[nextVenue.sectorId].nameTr}
                      {' · '}
                      {tr.noRepeatNote}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num text-sm font-bold text-stone-900 dark:text-stone-100">
                      {bnFormat(newVenueCost, 1)}
                    </div>
                    {discountPct > 0 && (
                      <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        -{discountPct}% {tr.discountActive}
                      </div>
                    )}
                  </div>
                </div>

                {/* 3 Mandatory Unlock Condition Progress Bars */}
                <div className="space-y-1.5 pt-0.5">
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px] font-mono-num">
                      <span className={reqs.counterMet ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-stone-600 dark:text-stone-300'}>
                        {tr.reqCounter} {reqs.counterCurrent}/{reqs.counterTarget}
                      </span>
                      <span className={reqs.counterMet ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-stone-400'}>
                        {reqs.counterMet ? '✓' : `${Math.min(100, Math.round((reqs.counterCurrent / reqs.counterTarget) * 100))}%`}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-stone-200 dark:bg-stone-700 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${reqs.counterMet ? 'bg-emerald-600' : 'bg-teal-600'}`}
                        style={{ width: `${Math.min(100, (reqs.counterCurrent / reqs.counterTarget) * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px] font-mono-num">
                      <span className={reqs.registerMet && reqs.staffMet ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-stone-600 dark:text-stone-300'}>
                        {tr.reqRegister} {reqs.registerCurrent}/{reqs.registerTarget} · {tr.reqStaff} {reqs.staffCurrent}/{reqs.staffTarget}
                      </span>
                      <span className={reqs.registerMet && reqs.staffMet ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-stone-400'}>
                        {reqs.registerMet && reqs.staffMet ? '✓' : `${Math.min(100, Math.round(((Math.min(1, reqs.registerCurrent / reqs.registerTarget) + Math.min(1, reqs.staffCurrent / reqs.staffTarget)) / 2) * 100))}%`}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-stone-200 dark:bg-stone-700 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${reqs.registerMet && reqs.staffMet ? 'bg-emerald-600' : 'bg-amber-500'}`}
                        style={{
                          width: `${Math.min(100, ((Math.min(1, reqs.registerCurrent / reqs.registerTarget) + Math.min(1, reqs.staffCurrent / reqs.staffTarget)) / 2) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px] font-mono-num">
                      <span className={reqs.customersMet ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-stone-600 dark:text-stone-300'}>
                        {tr.reqCustomers} {reqs.customersCurrent}/{reqs.customersTarget}
                      </span>
                      <span className={reqs.customersMet ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-stone-400'}>
                        {reqs.customersMet ? '✓' : `${Math.min(100, Math.round((reqs.customersCurrent / reqs.customersTarget) * 100))}%`}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-stone-200 dark:bg-stone-700 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${reqs.customersMet ? 'bg-emerald-600' : 'bg-sky-500'}`}
                        style={{ width: `${Math.min(100, (reqs.customersCurrent / reqs.customersTarget) * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px] font-mono-num">
                      <span className={reqs.cashMet ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-stone-600 dark:text-stone-300'}>
                        {tr.reqCash} {bnFormat(reqs.cashCurrent, 1)} / {bnFormat(reqs.cashTarget, 1)}
                      </span>
                      <span className={reqs.cashMet ? 'text-emerald-700 dark:text-emerald-400 font-bold' : 'text-stone-400'}>
                        {reqs.cashMet ? '✓' : `${Math.floor(cashPct)}%`}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-stone-200 dark:bg-stone-700 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${reqs.cashMet ? 'bg-emerald-600' : 'bg-emerald-500'}`}
                        style={{ width: `${Math.min(100, cashPct)}%` }}
                      />
                    </div>
                  </div>
                  {chainBonusPct > 0 && (
                    <div className="flex items-center justify-between text-[11px] pt-0.5 text-emerald-700 dark:text-emerald-400 font-medium">
                      <span>{tr.chainBonusLabel}</span>
                      <span className="font-mono-num font-bold">+{chainBonusPct}%</span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={onOpenNextVenue}
                    disabled={!canOpenNewVenue}
                    className={`h-11 rounded-xl text-xs font-semibold px-3 transition-transform active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                      canOpenNewVenue
                        ? 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
                        : 'bg-stone-200 dark:bg-stone-800 text-stone-500 dark:text-stone-500 cursor-not-allowed'
                    }`}
                  >
                    {canOpenNewVenue ? tr.openNow : tr.lockedBtn}
                  </button>
                  <button
                    type="button"
                    onClick={onOpenPickThreeModal}
                    className="h-11 rounded-xl text-xs font-semibold px-3 bg-amber-500/15 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {tr.pickThreeBtn}
                    {state.pickThreeTickets > 0 ? ` (${state.pickThreeTickets})` : ''}
                  </button>
                </div>
              </div>
            )}

            {/* Active venue header line */}
            <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400 px-0.5">
              <span className="font-semibold text-stone-800 dark:text-stone-200 truncate">
                {tr.stationSection} · {state.language === 'en' ? activeVenue.nameEn : activeVenue.nameTr}
              </span>
              <span className="font-mono-num shrink-0">#{activeVenue.id}</span>
            </div>

            {/* Station upgrades */}
            <div className="space-y-2">
              {stationItems.map((item) => {
                const lvl = activeProg[item.key];
                const cost = getUpgradeCost(state.activeVenueId, item.key, lvl, activeOrderIdx);
                const canBuy = bnGte(state.cash, cost);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onUpgrade(item.key)}
                    disabled={!canBuy}
                    className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-all active:scale-[0.99] cursor-pointer ${
                      canBuy
                        ? 'bg-white dark:bg-[#27221E] border-stone-200 dark:border-stone-700 hover:border-teal-600/50'
                        : 'bg-stone-100/70 dark:bg-[#211D1A] border-stone-200/50 dark:border-stone-800 opacity-75 cursor-not-allowed'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
                        <span className="truncate">{item.name}</span>
                        <span className="font-mono-num text-xs text-teal-700 dark:text-teal-400 shrink-0">
                          {tr.level}{lvl}
                        </span>
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                        {item.desc}
                      </div>
                    </div>
                    <div
                      className={`h-9 px-3 rounded-lg flex items-center justify-center font-mono-num text-xs font-bold shrink-0 whitespace-nowrap ${
                        canBuy
                          ? 'bg-teal-700 text-white dark:bg-teal-600'
                          : 'bg-stone-200 dark:bg-stone-800 text-stone-500'
                      }`}
                    >
                      {bnFormat(cost, 1)}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Staff section */}
            <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800 dark:text-stone-200 px-0.5 pt-1">
              <Users className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              <span>{tr.staffSection}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              {staffItems.map((item) => {
                const lvl = activeProg[item.key];
                const cost = getUpgradeCost(state.activeVenueId, item.key, lvl, activeOrderIdx);
                const canBuy = bnGte(state.cash, cost);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onUpgrade(item.key)}
                    disabled={!canBuy}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border text-left transition-all active:scale-[0.99] cursor-pointer ${
                      canBuy
                        ? 'bg-white dark:bg-[#27221E] border-stone-200 dark:border-stone-700 hover:border-teal-600/50'
                        : 'bg-stone-100/70 dark:bg-[#211D1A] border-stone-200/50 dark:border-stone-800 opacity-75 cursor-not-allowed'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                        {item.name}
                      </div>
                      <div className="font-mono-num text-[11px] text-stone-500 dark:text-stone-400">
                        {lvl === 0 ? tr.hire : `${tr.level}${lvl}`}
                      </div>
                    </div>
                    <div
                      className={`h-8 px-2.5 rounded-lg flex items-center justify-center font-mono-num text-xs font-bold shrink-0 whitespace-nowrap ${
                        canBuy
                          ? 'bg-emerald-700 text-white dark:bg-emerald-600'
                          : 'bg-stone-200 dark:bg-stone-800 text-stone-500'
                      }`}
                    >
                      {bnFormat(cost, 1)}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Quick switcher for recently opened venues */}
            {state.openedVenueIds.length > 1 && (
              <div className="pt-2 space-y-2">
                <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400 px-0.5">
                  <span className="font-semibold text-stone-800 dark:text-stone-200">
                    {tr.chainLabel} ({state.openedVenueIds.length}/1000)
                  </span>
                  <button
                    type="button"
                    onClick={onOpenCatalog}
                    className="text-teal-700 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                  >
                    {tr.allSectors} →
                  </button>
                </div>
                <div className="flex gap-1.5 overflow-x-auto custom-scroll pb-1">
                  {recentOpened.map((vid) => {
                    const v = VENUE_BY_ID[vid];
                    if (!v) return null;
                    const active = vid === state.activeVenueId;
                    return (
                      <button
                        key={vid}
                        type="button"
                        onClick={() => onSelectVenue(vid)}
                        className={`px-3 h-9 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                            : 'bg-white dark:bg-[#27221E] text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700'
                        }`}
                      >
                        #{vid} · {state.language === 'en' ? v.nameEn : v.nameTr}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ALL 10 UNLIMITED REWARDED AD BUTTONS */}
        {activeTab === 'ads' && (
          <div className="space-y-3">
            <div>
              <h2 className="font-display text-base font-bold text-stone-900 dark:text-stone-50">
                {tr.adsHeader}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
                {tr.adsSub}
              </p>
            </div>

            <div className="space-y-2">
              {adButtons.map((ad, idx) => {
                const Icon = ad.icon;
                return (
                  <button
                    key={ad.key}
                    type="button"
                    onClick={() => onWatchAd(ad.key)}
                    className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-white dark:bg-[#27221E] border border-stone-200/80 dark:border-stone-700/80 hover:border-amber-500/60 text-left transition-transform active:scale-[0.99] cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${ad.tone}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                          {idx + 1}. {ad.title}
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 leading-snug">
                          {ad.desc}
                        </div>
                      </div>
                    </div>
                    <span className="h-9 px-3 rounded-lg bg-amber-500 text-stone-950 font-semibold text-xs flex items-center gap-1 whitespace-nowrap shrink-0">
                      <Play className="w-3 h-3 fill-current" />
                      {tr.watchAd}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: TELEGRAM STARS PACKS */}
        {activeTab === 'stars' && (
          <div className="space-y-3">
            <div>
              <h2 className="font-display text-base font-bold text-stone-900 dark:text-stone-50">
                {tr.starsHeader}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
                {tr.starsSub}
              </p>
            </div>

            <div className="space-y-2.5">
              {STARS_PACKS.map((pack) => {
                const price = state.adminConfig.starsPriceOverrides[pack.id] ?? pack.stars;
                const alreadyOwned =
                  (pack.id === 'venue_2x' && activeProg.hasDoubleIncomeStar) ||
                  (pack.id === 'gold_sign' && state.goldenSignOwned);

                return (
                  <div
                    key={pack.id}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white dark:bg-[#27221E] border border-stone-200/80 dark:border-stone-700/80"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                        {state.language === 'en' ? pack.titleEn : pack.titleTr}
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 leading-snug">
                        {state.language === 'en' ? pack.descEn : pack.descTr}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={alreadyOwned}
                      onClick={() => onBuyStars(pack)}
                      className={`h-10 px-3.5 rounded-xl font-mono-num text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                        alreadyOwned
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 cursor-default'
                          : 'bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400'
                      }`}
                    >
                      {alreadyOwned ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          {tr.owned}
                        </>
                      ) : (
                        <>
                          <Star className="w-3.5 h-3.5 fill-current" />
                          {price}
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            <p className="text-[11px] text-stone-500 dark:text-stone-400 px-1">
              {tr.starsTestNote}
            </p>
          </div>
        )}

        {/* TAB 4: LEADERBOARD */}
        {activeTab === 'rank' && (
          <div className="space-y-3">
            <div>
              <h2 className="font-display text-base font-bold text-stone-900 dark:text-stone-50">
                {tr.rankHeader}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
                {tr.rankSub}
              </p>
            </div>

            {/* Player Highlight Row */}
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-teal-700/10 dark:bg-teal-500/15 border border-teal-700/25">
              <div>
                <div className="text-sm font-bold text-stone-900 dark:text-stone-50">
                  {playerName} · {tr.youLabel}
                </div>
                <div className="text-xs text-stone-600 dark:text-stone-300 font-mono-num">
                  {state.openedVenueIds.length}/1000 {tr.venuesCount} · {tr.prestigeLabel} {state.prestigeCount}
                </div>
              </div>
              <div className="font-mono-num text-sm font-bold text-teal-800 dark:text-teal-300">
                {bnFormat(state.totalRevenue, 1)}
              </div>
            </div>

            <div className="divide-y divide-stone-200/70 dark:divide-stone-800 rounded-xl bg-white dark:bg-[#27221E] border border-stone-200/80 dark:border-stone-700/80 overflow-hidden">
              {LEADERBOARD_BASE.map((row, i) => (
                <div key={row.name} className="flex items-center justify-between px-3.5 py-3 text-sm">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 font-mono-num font-bold text-stone-500 dark:text-stone-400">
                      #{i + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                        {row.name}
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono-num">
                        {row.venues}/1000 {tr.venuesCount}
                        {row.prestige > 0 ? ` · ${tr.prestigeLabel} ${row.prestige}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-num font-semibold text-stone-800 dark:text-stone-200 shrink-0">
                    {row.rev}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Thumb Navigation Bar */}
      <nav className="grid grid-cols-5 items-center h-16 pb-safe px-1 bg-[#FFFFFF]/95 dark:bg-[#191512]/95 border-t border-stone-200 dark:border-stone-800 shrink-0">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={tab.tourId}
              type="button"
              onClick={() => handleTabClick(tab.id)}
              className={`flex flex-col items-center justify-center min-h-[44px] rounded-xl transition-colors cursor-pointer ${
                active
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold mt-0.5 whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>
    </section>
  );
}
