import { Coins, Settings, Zap } from 'lucide-react';
import { bnFormat } from '../game/bignum';
import { t } from '../game/i18n';
import type { BigNum } from '../game/bignum';
import type { Language } from '../game/types';

interface TopHudProps {
  language: Language;
  cash: BigNum;
  incomePerSec: BigNum;
  openedCount: number;
  turboRemainingSec: number;
  goldenRemainingSec: number;
  vipRemainingSec: number;
  onTriggerTurboAd: () => void;
  onOpenSettings: () => void;
  onOpenCatalog: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function TopHud({
  language,
  cash,
  incomePerSec,
  openedCount,
  turboRemainingSec,
  goldenRemainingSec,
  vipRemainingSec,
  onTriggerTurboAd,
  onOpenSettings,
  onOpenCatalog,
}: TopHudProps) {
  const tr = t(language);
  const turboOn = turboRemainingSec > 0;

  return (
    <header className="relative z-20 flex items-center justify-between gap-2 px-3 py-2 pt-safe bg-[#F9FAF6] dark:bg-[#1E1A17] border-b border-stone-200/80 dark:border-stone-800">
      {/* Left: Cash & income/sec */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400 shrink-0">
          <Coins className="w-5 h-5" />
        </div>
        <div className="min-w-0 leading-tight">
          <div className="font-display text-[10px] font-bold tracking-wide text-teal-700 dark:text-teal-400 uppercase leading-none truncate">
            {tr.appTitle}
          </div>
          <div className="font-mono-num text-base sm:text-lg font-bold text-stone-900 dark:text-stone-50 truncate">
            {bnFormat(cash, 2)}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-stone-500 dark:text-stone-400 whitespace-nowrap">
            <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
              +{bnFormat(incomePerSec, 1)}{tr.perSec}
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onOpenCatalog}
              className="font-mono-num hover:text-teal-700 dark:hover:text-teal-400 transition-colors cursor-pointer"
            >
              {openedCount}/1000
            </button>
          </div>
        </div>
      </div>

      {/* Right: Pinned 3x Turbo Ad CTA + Settings */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          id="tour-turbo-btn"
          type="button"
          onClick={onTriggerTurboAd}
          className={`relative overflow-hidden ad-shimmer flex items-center gap-1.5 h-10 px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-transform active:scale-95 cursor-pointer ${
            turboOn
              ? 'bg-amber-500 text-stone-950 shadow-sm'
              : 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
          }`}
          title={tr.adTurboDesc}
        >
          <Zap className="w-3.5 h-3.5 fill-current shrink-0" />
          <span className="font-mono-num">
            {turboOn ? `${tr.turboActive} ${formatClock(turboRemainingSec)}` : tr.turboBtn}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label={tr.settingsTitle}
          className="flex items-center justify-center w-10 h-10 rounded-xl bg-stone-200/60 dark:bg-stone-800 text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors shrink-0 cursor-pointer"
        >
          <Settings className="w-4.5 h-4.5" />
        </button>
      </div>

      {/* Subtle inline active event strip (only appears during Golden Hour or VIP Rush) */}
      {(goldenRemainingSec > 0 || vipRemainingSec > 0) && (
        <div className="absolute left-0 right-0 -bottom-6 flex items-center justify-center gap-3 px-3 h-6 text-[11px] font-semibold bg-amber-500/95 text-stone-950">
          {goldenRemainingSec > 0 && (
            <span className="font-mono-num whitespace-nowrap">
              {tr.goldenHour}: {formatClock(goldenRemainingSec)}
            </span>
          )}
          {goldenRemainingSec > 0 && vipRemainingSec > 0 && <span aria-hidden="true">·</span>}
          {vipRemainingSec > 0 && (
            <span className="font-mono-num whitespace-nowrap">
              {tr.vipWave}: {formatClock(vipRemainingSec)}
            </span>
          )}
        </div>
      )}
    </header>
  );
}
