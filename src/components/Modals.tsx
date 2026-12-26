import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Crown,
  Download,
  Gift,
  Globe,
  Moon,
  Play,
  RotateCcw,
  Shield,
  Sun,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { bnFormat } from '../game/bignum';
import { ERA_THEMES, SECTOR_BY_ID, STARS_PACKS } from '../game/catalog';
import { t } from '../game/i18n';
import { isAuthorizedAdmin } from '../game/services';
import type { BigNum } from '../game/bignum';
import type { ActiveAdModal, AdminConfig, DecorItem, EraThemeId, GameState, VenueDef } from '../game/types';

// --- 1. Rewarded Ad Simulation Player ---
export function AdSimModal({
  modal,
  language,
  onDone,
}: {
  modal: ActiveAdModal | null;
  language: GameState['language'];
  onDone: (completed: boolean) => void;
}) {
  const tr = t(language);
  const [left, setLeft] = useState(3);

  useEffect(() => {
    if (!modal) return;
    setLeft(3);
    const id = window.setInterval(() => {
      setLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [modal]);

  if (!modal) return null;

  const ready = left <= 0;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm rounded-2xl bg-[#1C1917] text-stone-100 border border-stone-700 p-5 space-y-4 animate-pop-in">
        <div className="flex items-center justify-between text-xs text-stone-400">
          <span>{tr.adSimLabel}</span>
          <span className="font-mono-num">{ready ? tr.adSimReady : `${left}s`}</span>
        </div>

        <div className="aspect-video rounded-xl bg-gradient-to-br from-teal-900 via-stone-900 to-amber-900/70 border border-stone-700/80 flex flex-col items-center justify-center p-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mb-3">
            {ready ? <Check className="w-6 h-6" /> : <Play className="w-6 h-6 fill-current" />}
          </div>
          <div className="font-display text-lg font-bold">{modal.title}</div>
          <div className="text-xs text-stone-300 mt-1">{modal.rewardText}</div>
        </div>

        <div className="h-1.5 rounded-full bg-stone-800 overflow-hidden">
          <div
            className="h-full bg-amber-500 transition-all duration-1000 ease-linear"
            style={{ width: `${((3 - left) / 3) * 100}%` }}
          />
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onDone(false)}
            className="h-11 px-4 rounded-xl bg-stone-800 text-stone-300 text-xs font-semibold cursor-pointer"
          >
            {tr.adSimCancel}
          </button>
          <button
            type="button"
            disabled={!ready}
            onClick={() => onDone(true)}
            className={`flex-1 h-11 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
              ready ? 'bg-amber-500 text-stone-950 hover:bg-amber-400' : 'bg-stone-700 text-stone-400 cursor-not-allowed'
            }`}
          >
            {ready ? tr.adSimClaim : tr.adSimWait}
          </button>
        </div>
      </div>
    </div>
  );
}

// --- 2. Offline Earnings Welcome Back Modal ---
export function OfflineModal({
  open,
  amount,
  seconds,
  language,
  onClaim1x,
  onClaim3xAd,
}: {
  open: boolean;
  amount: BigNum;
  seconds: number;
  language: GameState['language'];
  onClaim1x: () => void;
  onClaim3xAd: () => void;
}) {
  if (!open) return null;
  const tr = t(language);
  const mins = Math.max(1, Math.floor(seconds / 60));

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm rounded-2xl bg-[#F9FAF6] dark:bg-[#1E1A17] text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 p-5 space-y-4 animate-pop-in text-center">
        <div className="font-display text-2xl font-bold">{tr.offlineTitle}</div>
        <p className="text-sm text-stone-600 dark:text-stone-300">
          {tr.offlineSub} ({mins}m)
        </p>
        <div className="py-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 font-mono-num text-3xl font-bold text-emerald-700 dark:text-emerald-400">
          +{bnFormat(amount, 2)}
        </div>
        <div className="space-y-2">
          <button
            type="button"
            onClick={onClaim3xAd}
            className="w-full h-12 rounded-xl bg-amber-500 text-stone-950 font-bold text-sm flex items-center justify-center gap-2 hover:bg-amber-400 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            {tr.claim3xAd}
          </button>
          <button
            type="button"
            onClick={onClaim1x}
            className="w-full h-10 rounded-xl bg-stone-200/70 dark:bg-stone-800 text-stone-700 dark:text-stone-300 font-semibold text-xs cursor-pointer"
          >
            {tr.claim1x}
          </button>
        </div>
      </div>
    </div>
  );
}

// --- 3. Pick 1 of 3 Unique Venues Modal ---
export function PickThreeModal({
  open,
  choices,
  language,
  onClose,
  onPick,
}: {
  open: boolean;
  choices: VenueDef[];
  language: GameState['language'];
  onClose: () => void;
  onPick: (venueId: number) => void;
}) {
  if (!open) return null;
  const tr = t(language);

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#F9FAF6] dark:bg-[#1E1A17] text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 p-5 space-y-4 animate-float-up">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold">{tr.pickThreeModalTitle}</h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">{tr.pickThreeModalSub}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-stone-200/70 dark:bg-stone-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          {choices.map((v) => {
            const sec = SECTOR_BY_ID[v.sectorId];
            return (
              <div
                key={v.id}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white dark:bg-[#27221E] border border-stone-200 dark:border-stone-700"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-mono-num text-stone-500 dark:text-stone-400">
                    {v.code} · {language === 'en' ? sec.nameEn : sec.nameTr}
                  </div>
                  <div className="font-display text-base font-bold truncate">
                    {language === 'en' ? v.nameEn : v.nameTr}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onPick(v.id)}
                  style={{ backgroundColor: v.accent }}
                  className="h-10 px-4 rounded-xl text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {tr.chooseVenue}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// --- 4. Lucky Decor Crate Reveal ---
export function DecorCrateModal({
  item,
  bonusCash,
  language,
  onClose,
}: {
  item: DecorItem | null;
  bonusCash: BigNum | null;
  language: GameState['language'];
  onClose: () => void;
}) {
  if (!item && !bonusCash) return null;
  const tr = t(language);

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-xs rounded-2xl bg-[#F9FAF6] dark:bg-[#1E1A17] text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 p-5 text-center space-y-4 animate-pop-in">
        <div
          className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center text-white"
          style={{ backgroundColor: item?.color ?? '#D97706' }}
        >
          <Gift className="w-8 h-8" />
        </div>
        <div>
          <h3 className="font-display text-xl font-bold">{tr.decorCrateTitle}</h3>
          {item ? (
            <>
              <div className="text-base font-semibold mt-1">
                {language === 'en' ? item.nameEn : item.nameTr}
              </div>
              <div className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold mt-1">
                {tr.decorCrateDesc} +{item.bonusPct}%
              </div>
            </>
          ) : (
            <div className="text-sm text-stone-600 dark:text-stone-300 mt-1">
              {tr.decorAllOwned}
              <div className="font-mono-num text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-2">
                +{bonusCash ? bnFormat(bonusCash, 1) : '0'}
              </div>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-full h-11 rounded-xl bg-teal-700 text-white font-semibold text-sm cursor-pointer"
        >
          {tr.greatBtn}
        </button>
      </div>
    </div>
  );
}

// --- 5. Prestige Era Selector ---
export function PrestigeModal({
  open,
  state,
  onClose,
  onPrestige,
}: {
  open: boolean;
  state: GameState;
  onClose: () => void;
  onPrestige: (era: EraThemeId) => void;
}) {
  if (!open) return null;
  const tr = t(state.language);

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-sm rounded-2xl bg-[#F9FAF6] dark:bg-[#1E1A17] text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 p-5 space-y-4 animate-pop-in">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-display text-xl font-bold">
            <Crown className="w-5 h-5 text-amber-500" />
            <span>{tr.prestigeReadyTitle}</span>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-lg bg-stone-200/70 dark:bg-stone-800 flex items-center justify-center cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">{tr.prestigeReadyDesc}</p>
        <div className="space-y-2">
          {ERA_THEMES.map((era) => (
            <button
              key={era.id}
              type="button"
              onClick={() => onPrestige(era.id)}
              className="w-full flex items-center justify-between p-3 rounded-xl bg-white dark:bg-[#27221E] border border-stone-200 dark:border-stone-700 hover:border-amber-500 cursor-pointer"
            >
              <span className="font-semibold text-sm">
                {state.language === 'en' ? era.nameEn : era.nameTr}
              </span>
              <span className="font-mono-num text-xs font-bold text-amber-600 dark:text-amber-400">
                ×{era.mult}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// --- 6. Settings Modal (with Language, Theme, Sound, Replay Tour, JSON Backup & Hidden Admin Trigger) ---
export function SettingsModal({
  open,
  state,
  onClose,
  onUpdatePrefs,
  onReplayTour,
  onExportJson,
  onImportJson,
  onOpenAdmin,
}: {
  open: boolean;
  state: GameState;
  onClose: () => void;
  onUpdatePrefs: (patch: Partial<Pick<GameState, 'language' | 'theme' | 'soundEnabled'>>) => void;
  onReplayTour: () => void;
  onExportJson: () => void;
  onImportJson: (raw: string) => boolean;
  onOpenAdmin: () => void;
}) {
  const tr = t(state.language);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [tapCount, setTapCount] = useState(0);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setTapCount(0);
      setBackupMsg(null);
    }
  }, [open]);

  if (!open) return null;

  const handleVersionTap = () => {
    const next = tapCount + 1;
    setTapCount(next);
    if (next >= 5) {
      setTapCount(0);
      if (isAuthorizedAdmin()) {
        onOpenAdmin();
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportJson(String(reader.result ?? ''));
      setBackupMsg(ok ? tr.importOk : tr.importErr);
    };
    reader.readAsText(f);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#F9FAF6] dark:bg-[#1E1A17] text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 p-5 space-y-4 animate-float-up max-h-[90vh] overflow-y-auto custom-scroll">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">{tr.settingsTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-stone-200/70 dark:bg-stone-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Language */}
        <div className="flex items-center justify-between py-2 border-b border-stone-200 dark:border-stone-800">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Globe className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <span>{tr.languageLabel}</span>
          </div>
          <div className="flex p-1 rounded-xl bg-stone-200/70 dark:bg-stone-800">
            {(['tr', 'en'] as const).map((lng) => (
              <button
                key={lng}
                type="button"
                onClick={() => onUpdatePrefs({ language: lng })}
                className={`px-3 h-8 rounded-lg text-xs font-semibold cursor-pointer ${
                  state.language === lng
                    ? 'bg-white dark:bg-[#27221E] text-stone-900 dark:text-stone-50 shadow-sm'
                    : 'text-stone-600 dark:text-stone-400'
                }`}
              >
                {lng.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Theme */}
        <div className="flex items-center justify-between py-2 border-b border-stone-200 dark:border-stone-800">
          <div className="flex items-center gap-2 text-sm font-medium">
            {state.theme === 'dark' ? <Moon className="w-4 h-4 text-amber-400" /> : <Sun className="w-4 h-4 text-amber-600" />}
            <span>{tr.themeLabel}</span>
          </div>
          <div className="flex p-1 rounded-xl bg-stone-200/70 dark:bg-stone-800">
            <button
              type="button"
              onClick={() => onUpdatePrefs({ theme: 'light' })}
              className={`px-2.5 h-8 rounded-lg text-xs font-semibold cursor-pointer ${
                state.theme === 'light' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-400'
              }`}
            >
              {tr.lightTheme}
            </button>
            <button
              type="button"
              onClick={() => onUpdatePrefs({ theme: 'dark' })}
              className={`px-2.5 h-8 rounded-lg text-xs font-semibold cursor-pointer ${
                state.theme === 'dark' ? 'bg-[#27221E] text-stone-50 shadow-sm' : 'text-stone-600'
              }`}
            >
              {tr.darkTheme}
            </button>
          </div>
        </div>

        {/* Sound */}
        <div className="flex items-center justify-between py-2 border-b border-stone-200 dark:border-stone-800">
          <div className="flex items-center gap-2 text-sm font-medium">
            {state.soundEnabled ? <Volume2 className="w-4 h-4 text-emerald-600" /> : <VolumeX className="w-4 h-4 text-stone-400" />}
            <span>{tr.soundLabel}</span>
          </div>
          <button
            type="button"
            onClick={() => onUpdatePrefs({ soundEnabled: !state.soundEnabled })}
            className={`px-4 h-9 rounded-xl text-xs font-semibold cursor-pointer ${
              state.soundEnabled
                ? 'bg-emerald-600 text-white'
                : 'bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
            }`}
          >
            {state.soundEnabled ? tr.onLabel : tr.offLabel}
          </button>
        </div>

        {/* Replay Tour */}
        <button
          type="button"
          onClick={() => {
            onClose();
            onReplayTour();
          }}
          className="w-full h-11 rounded-xl bg-white dark:bg-[#27221E] border border-stone-200 dark:border-stone-700 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          {tr.tourReplay}
        </button>

        {/* JSON Backup */}
        <div className="space-y-2 pt-1">
          <div className="text-xs font-semibold text-stone-500 dark:text-stone-400">{tr.backupTitle}</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onExportJson}
              className="h-10 rounded-xl bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {tr.exportJson}
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="h-10 rounded-xl bg-white dark:bg-[#27221E] border border-stone-200 dark:border-stone-700 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {tr.importJson}
            </button>
            <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={handleFileChange} />
          </div>
          {backupMsg && <div className="text-xs text-teal-700 dark:text-teal-400 font-medium">{backupMsg}</div>}
        </div>

        {/* Quiet footer tap target for authorized Admin Panel (5 taps) */}
        <button
          type="button"
          onClick={handleVersionTap}
          className="w-full pt-2 text-[11px] font-mono-num text-stone-400 dark:text-stone-500 text-center cursor-default select-none"
        >
          {tr.appTitle} · {state.openedVenueIds.length}/1000
        </button>
      </div>
    </div>
  );
}

// --- 7. Secret Admin Control Panel ---
export function AdminModal({
  open,
  config,
  language,
  onClose,
  onSaveConfig,
  onGrantCash,
  onUnlockAllTest,
  onResetGame,
}: {
  open: boolean;
  config: AdminConfig;
  language: GameState['language'];
  onClose: () => void;
  onSaveConfig: (next: AdminConfig) => void;
  onGrantCash: () => void;
  onUnlockAllTest: () => void;
  onResetGame: () => void;
}) {
  const tr = t(language);
  const [draft, setDraft] = useState<AdminConfig>(config);

  useEffect(() => {
    if (open) {
      setDraft({ ...config, starsPriceOverrides: { ...config.starsPriceOverrides } });
    }
  }, [open, config]);

  if (!open) return null;

  const numField = (label: string, value: number, step: number, onChange: (v: number) => void) => (
    <label className="flex items-center justify-between gap-3 text-xs">
      <span className="text-stone-700 dark:text-stone-300 font-medium">{label}</span>
      <input
        type="number"
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        className="w-24 h-9 px-2.5 rounded-lg bg-white dark:bg-[#27221E] border border-stone-300 dark:border-stone-700 font-mono-num text-right"
      />
    </label>
  );

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md max-h-[88vh] flex flex-col rounded-2xl bg-[#F9FAF6] dark:bg-[#1E1A17] text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-stone-200 dark:border-stone-800">
          <div className="flex items-center gap-2 font-display font-bold">
            <Shield className="w-4 h-4 text-teal-600" />
            <span>{tr.adminTitle}</span>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-lg bg-stone-200/70 dark:bg-stone-800 flex items-center justify-center cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-3">
          {numField(tr.adminVenueBase, draft.venueCostBase, 500, (v) => setDraft({ ...draft, venueCostBase: Math.max(100, v) }))}
          {numField(tr.adminVenueGrowth, draft.venueCostGrowth, 0.05, (v) => setDraft({ ...draft, venueCostGrowth: Math.max(1.05, v) }))}
          {numField(tr.adminCustomerBase, draft.venueCustomerBase, 10, (v) => setDraft({ ...draft, venueCustomerBase: Math.max(1, Math.round(v)) }))}
          {numField(tr.adminCustomerStep, draft.venueCustomerStep, 5, (v) => setDraft({ ...draft, venueCustomerStep: Math.max(0, Math.round(v)) }))}
          {numField(tr.adminChainPct, draft.chainContributionPct, 1, (v) => setDraft({ ...draft, chainContributionPct: Math.max(0, Math.min(50, v)) }))}
          {numField(tr.adminTurboMult, draft.turboMultiplier, 0.25, (v) => setDraft({ ...draft, turboMultiplier: Math.max(1, v) }))}
          {numField(tr.adminTurboMin, draft.turboMinutesPerAd, 1, (v) => setDraft({ ...draft, turboMinutesPerAd: Math.max(1, v) }))}
          {numField(tr.adminCashRainMin, draft.cashRainMinutes, 1, (v) => setDraft({ ...draft, cashRainMinutes: Math.max(1, v) }))}
          {numField(tr.adminCashRainBase, draft.cashRainBaseCash, 10, (v) => setDraft({ ...draft, cashRainBaseCash: Math.max(5, v) }))}
          {numField(tr.adminDiscountPct, draft.venueDiscountPctPerAd, 1, (v) => setDraft({ ...draft, venueDiscountPctPerAd: Math.min(30, Math.max(1, v)) }))}
          {numField(tr.adminDiscountMax, draft.venueDiscountMaxPct, 5, (v) => setDraft({ ...draft, venueDiscountMaxPct: Math.min(60, Math.max(5, v)) }))}
          {numField(tr.adminVipSec, draft.vipDurationSec, 5, (v) => setDraft({ ...draft, vipDurationSec: Math.max(10, v) }))}
          {numField(tr.adminVipMult, draft.vipBonusMult, 0.1, (v) => setDraft({ ...draft, vipBonusMult: Math.max(1.1, v) }))}
          {numField(tr.adminGoldenSec, draft.goldenHourDurationSec, 5, (v) => setDraft({ ...draft, goldenHourDurationSec: Math.max(10, v) }))}
          {numField(tr.adminGoldenMult, draft.goldenHourMult, 0.5, (v) => setDraft({ ...draft, goldenHourMult: Math.max(1.5, v) }))}
          {numField(tr.adminNpcDensity, draft.npcDensityMult, 0.2, (v) => setDraft({ ...draft, npcDensityMult: Math.min(3, Math.max(0.3, v)) }))}

          <div className="pt-2 border-t border-stone-200 dark:border-stone-800 space-y-2">
            <div className="text-xs font-semibold text-stone-500">{tr.adminStarsPrices}</div>
            {STARS_PACKS.map((p) => (
              <div key={p.id}>
                {numField(
                  language === 'en' ? p.titleEn : p.titleTr,
                  draft.starsPriceOverrides[p.id] ?? p.stars,
                  1,
                  (v) =>
                    setDraft({
                      ...draft,
                      starsPriceOverrides: { ...draft.starsPriceOverrides, [p.id]: Math.max(1, Math.round(v)) },
                    }),
                )}
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-stone-200 dark:border-stone-800 grid grid-cols-2 gap-2">
            <button type="button" onClick={onGrantCash} className="h-9 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer">
              {tr.adminGrantCash}
            </button>
            <button type="button" onClick={onUnlockAllTest} className="h-9 rounded-lg bg-amber-500 text-stone-950 text-xs font-semibold cursor-pointer">
              {tr.adminUnlockAll}
            </button>
          </div>
          <button type="button" onClick={onResetGame} className="w-full h-9 rounded-lg bg-rose-600/15 text-rose-700 dark:text-rose-400 text-xs font-semibold cursor-pointer">
            {tr.adminReset}
          </button>
        </div>

        <div className="p-3 border-t border-stone-200 dark:border-stone-800 flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 h-10 rounded-xl bg-stone-200 dark:bg-stone-800 text-xs font-semibold cursor-pointer">
            {tr.close}
          </button>
          <button
            type="button"
            onClick={() => {
              onSaveConfig(draft);
              onClose();
            }}
            className="flex-1 h-10 rounded-xl bg-teal-700 text-white text-xs font-semibold cursor-pointer"
          >
            {tr.save}
          </button>
        </div>
      </div>
    </div>
  );
}
