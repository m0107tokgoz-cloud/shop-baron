import { useMemo, useState } from 'react';
import { Check, Lock, Search, X } from 'lucide-react';
import { bnFormat } from '../game/bignum';
import { SECTORS, SECTOR_BY_ID, VENUE_CATALOG } from '../game/catalog';
import {
  getCashProgressPct,
  getEstimatedVenueCostByOrder,
  getNextUniqueVenue,
  getVenueCustomerTargetByOrder,
  getVenueUnlockRequirements,
} from '../game/economy';
import { t } from '../game/i18n';
import type { GameState, SectorId } from '../game/types';

interface CatalogModalProps {
  open: boolean;
  state: GameState;
  onClose: () => void;
  onVisitVenue: (venueId: number) => void;
  onOpenNextVenue: () => void;
}

export function CatalogModal({
  open,
  state,
  onClose,
  onVisitVenue,
  onOpenNextVenue,
}: CatalogModalProps) {
  const tr = t(state.language);
  const [query, setQuery] = useState('');
  const [sectorFilter, setSectorFilter] = useState<'all' | SectorId>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'opened' | 'locked'>('all');

  const openedSet = useMemo(() => new Set(state.openedVenueIds), [state.openedVenueIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return VENUE_CATALOG.filter((v) => {
      if (sectorFilter !== 'all' && v.sectorId !== sectorFilter) return false;
      const isOpen = openedSet.has(v.id);
      if (statusFilter === 'opened' && !isOpen) return false;
      if (statusFilter === 'locked' && isOpen) return false;
      if (!q) return true;
      const sec = SECTOR_BY_ID[v.sectorId];
      return (
        v.nameTr.toLowerCase().includes(q) ||
        v.nameEn.toLowerCase().includes(q) ||
        v.code.toLowerCase().includes(q) ||
        sec.nameTr.toLowerCase().includes(q) ||
        sec.nameEn.toLowerCase().includes(q)
      );
    });
  }, [query, sectorFilter, statusFilter, openedSet]);

  if (!open) return null;

  const pct = Math.min(100, (state.openedVenueIds.length / 1000) * 100);
  const nextV = getNextUniqueVenue(state.openedVenueIds, state.lastOpenedSectorId, state.reservedNextVenueId);
  const reqs = getVenueUnlockRequirements(state);
  const cashPct = Math.round(getCashProgressPct(reqs.cashCurrent, reqs.cashTarget));
  const nextOrder = state.openedVenueIds.length + 1;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-3xl h-[88vh] sm:h-[84vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#F9FAF6] dark:bg-[#1E1A17] text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-800 shadow-2xl overflow-hidden animate-float-up">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-stone-200 dark:border-stone-800">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold truncate">{tr.catalogTitle}</h2>
            <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono-num">
              <span>{state.openedVenueIds.length} / 1000</span>
              <span aria-hidden="true">·</span>
              <span>20 × 50</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr.close}
            className="w-10 h-10 rounded-xl flex items-center justify-center bg-stone-200/70 dark:bg-stone-800 text-stone-700 dark:text-stone-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 bg-stone-200 dark:bg-stone-800 w-full shrink-0">
          <div className="h-full bg-teal-600 transition-all duration-300" style={{ width: `${Math.max(1, pct)}%` }} />
        </div>

        {/* Next Venue 2x2 Condition Summary Strip */}
        {nextV && (
          <div className="px-3.5 py-2.5 bg-white dark:bg-[#27221E] border-b border-stone-200 dark:border-stone-800 shrink-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-400">
                  {tr.nextUniqueTitle}
                  {state.reservedNextVenueId === nextV.id ? ` · ${tr.reservedLabel}` : ''}
                </div>
                <div className="text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-50 truncate">
                  {nextV.code} · {state.language === 'en' ? nextV.nameEn : nextV.nameTr}
                </div>
              </div>

              {reqs.allMet ? (
                <button
                  type="button"
                  onClick={() => {
                    onOpenNextVenue();
                    onClose();
                  }}
                  className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0 whitespace-nowrap shadow-sm active:scale-95 transition-transform cursor-pointer"
                >
                  {tr.openNow}
                </button>
              ) : (
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 text-[11px] font-semibold shrink-0 whitespace-nowrap">
                  {tr.lockedBtn}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono-num">
              {[
                {
                  label: `${tr.reqCounter} ${reqs.counterCurrent}/${reqs.counterTarget}`,
                  met: reqs.counterMet,
                  barPct: Math.min(100, (reqs.counterCurrent / reqs.counterTarget) * 100),
                  barClass: reqs.counterMet ? 'bg-emerald-600' : 'bg-teal-600',
                  span2: false,
                },
                {
                  label: `${tr.reqRegister} ${reqs.registerCurrent}/${reqs.registerTarget}`,
                  met: reqs.registerMet,
                  barPct: Math.min(100, (reqs.registerCurrent / reqs.registerTarget) * 100),
                  barClass: reqs.registerMet ? 'bg-emerald-600' : 'bg-amber-500',
                  span2: false,
                },
                {
                  label: `${tr.reqStaff} ${reqs.staffCurrent}/${reqs.staffTarget}`,
                  met: reqs.staffMet,
                  barPct: Math.min(100, (reqs.staffCurrent / reqs.staffTarget) * 100),
                  barClass: reqs.staffMet ? 'bg-emerald-600' : 'bg-indigo-500',
                  span2: false,
                },
                {
                  label: `${tr.reqCustomers} ${reqs.customersCurrent}/${reqs.customersTarget}`,
                  met: reqs.customersMet,
                  barPct: Math.min(100, (reqs.customersCurrent / reqs.customersTarget) * 100),
                  barClass: reqs.customersMet ? 'bg-emerald-600' : 'bg-sky-500',
                  span2: false,
                },
                {
                  label: `${tr.reqCash} ${bnFormat(reqs.cashCurrent, 1)} / ${bnFormat(reqs.cashTarget, 1)}`,
                  met: reqs.cashMet,
                  barPct: Math.min(100, cashPct),
                  barClass: reqs.cashMet ? 'bg-emerald-600' : 'bg-emerald-500',
                  span2: true,
                },
              ].map((badge) => (
                <div
                  key={badge.label}
                  className={`px-2.5 py-1.5 rounded-lg border space-y-1 ${badge.span2 ? 'col-span-2' : ''} ${
                    badge.met
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                      : 'bg-stone-100 dark:bg-[#1E1A17] border-stone-200 dark:border-stone-700/80 text-stone-700 dark:text-stone-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 leading-none">
                    <span className="truncate font-semibold">{badge.label}</span>
                    {badge.met && <Check className="w-3 h-3 shrink-0 text-emerald-600 dark:text-emerald-400" />}
                  </div>
                  <div className="h-1 rounded-full bg-stone-200 dark:bg-stone-700 overflow-hidden">
                    <div className={`h-full transition-all duration-300 ${badge.barClass}`} style={{ width: `${badge.barPct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Search & Filters */}
        <div className="p-3 space-y-2.5 border-b border-stone-200 dark:border-stone-800 shrink-0">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr.searchPlaceholder}
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-white dark:bg-[#27221E] border border-stone-200 dark:border-stone-700 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              />
            </div>

            <div className="flex items-center p-1 rounded-xl bg-stone-200/60 dark:bg-stone-800 shrink-0">
              {(['all', 'opened', 'locked'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 h-8 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    statusFilter === st
                      ? 'bg-white dark:bg-[#27221E] text-stone-900 dark:text-stone-50 shadow-sm'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  {st === 'all' ? tr.allSectors : st === 'opened' ? tr.openedFilter : tr.lockedFilter}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-1.5 overflow-x-auto custom-scroll pb-1">
            <button
              type="button"
              onClick={() => setSectorFilter('all')}
              className={`px-3 h-8 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                sectorFilter === 'all'
                  ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                  : 'bg-white dark:bg-[#27221E] text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-700'
              }`}
            >
              {tr.allSectors} (1000)
            </button>
            {SECTORS.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setSectorFilter(sec.id)}
                className={`px-3 h-8 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  sectorFilter === sec.id
                    ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
                    : 'bg-white dark:bg-[#27221E] text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-700'
                }`}
              >
                {state.language === 'en' ? sec.nameEn : sec.nameTr}
              </button>
            ))}
          </div>
        </div>

        {/* Grid of venues (capped smoothly at 120 DOM cards when browsing all, or full filtered results) */}
        <div className="flex-1 overflow-y-auto custom-scroll p-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {filtered.slice(0, 180).map((v) => {
              const isOpen = openedSet.has(v.id);
              const isActive = state.activeVenueId === v.id;
              const isNext = !isOpen && Boolean(nextV) && v.id === nextV?.id;
              const sec = SECTOR_BY_ID[v.sectorId];
              const estOrder = Math.max(nextOrder + 1, v.id);
              const estCost = getEstimatedVenueCostByOrder(estOrder, state.adminConfig);
              const estCustomers = getVenueCustomerTargetByOrder(estOrder, state.adminConfig);
              const prevId = v.id - 1;
              const prevCode =
                prevId >= 2 && !openedSet.has(prevId)
                  ? `V-${String(prevId).padStart(4, '0')}`
                  : (nextV?.code ?? `V-${String(Math.max(2, nextOrder)).padStart(4, '0')}`);

              return (
                <div
                  key={v.id}
                  className={`flex flex-col justify-between p-3 rounded-xl border transition-colors ${
                    isOpen
                      ? isActive
                        ? 'bg-white dark:bg-[#27221E] border-emerald-500/60'
                        : 'bg-white dark:bg-[#27221E] border-stone-200 dark:border-stone-700'
                      : isNext
                        ? reqs.allMet
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-500/70 shadow-sm'
                          : 'bg-white dark:bg-[#27221E] border-amber-500/50'
                        : 'bg-stone-100/80 dark:bg-[#211D1A] border-stone-200/70 dark:border-stone-800/80'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-mono-num text-stone-500 dark:text-stone-400">
                      <span>{v.code}</span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: v.accent }}
                        aria-hidden="true"
                      />
                    </div>
                    <div className="mt-1 font-semibold text-sm leading-snug text-stone-900 dark:text-stone-100">
                      {state.language === 'en' ? v.nameEn : v.nameTr}
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 truncate">
                      {state.language === 'en' ? sec.nameEn : sec.nameTr}
                    </div>
                  </div>

                  <div className="mt-3">
                    {isOpen ? (
                      <button
                        type="button"
                        onClick={() => {
                          onVisitVenue(v.id);
                          onClose();
                        }}
                        className={`w-full h-8 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                          isActive
                            ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
                        }`}
                      >
                        {isActive ? tr.activeBtn : tr.visitBtn}
                      </button>
                    ) : isNext ? (
                      reqs.allMet ? (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenNextVenue();
                            onClose();
                          }}
                          className="w-full h-9 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap px-2"
                        >
                          {tr.openNowShort} ({bnFormat(reqs.cashTarget, 1)})
                        </button>
                      ) : (
                        <div className="rounded-lg bg-stone-100 dark:bg-[#1E1A17] border border-stone-200 dark:border-stone-700/80 px-2 py-1.5 text-[10px] leading-snug font-mono-num space-y-0.5">
                          <div className="flex items-center flex-wrap gap-x-1.5">
                            <span className={reqs.counterMet ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-amber-700 dark:text-amber-300 font-semibold'}>
                              {tr.reqCounter} {reqs.counterCurrent}/{reqs.counterTarget}
                            </span>
                            <span aria-hidden="true" className="text-stone-400">·</span>
                            <span className={reqs.registerMet ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-amber-700 dark:text-amber-300 font-semibold'}>
                              {tr.reqRegister} {reqs.registerCurrent}/{reqs.registerTarget}
                            </span>
                          </div>
                          <div className="flex items-center flex-wrap gap-x-1.5">
                            <span className={reqs.staffMet ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-amber-700 dark:text-amber-300 font-semibold'}>
                              {tr.reqStaff} {reqs.staffCurrent}/{reqs.staffTarget}
                            </span>
                            <span aria-hidden="true" className="text-stone-400">·</span>
                            <span className={reqs.customersMet ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-sky-700 dark:text-sky-300 font-semibold'}>
                              {tr.reqCustomers} {reqs.customersCurrent}/{reqs.customersTarget}
                            </span>
                          </div>
                          <div className={reqs.cashMet ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-stone-700 dark:text-stone-300 font-semibold'}>
                            {tr.reqCash} {bnFormat(reqs.cashCurrent, 1)} / {bnFormat(reqs.cashTarget, 1)}
                          </div>
                        </div>
                      )
                    ) : (
                      <div className="rounded-lg bg-stone-200/50 dark:bg-stone-800/50 px-2 py-1.5 text-[10px] leading-snug space-y-0.5 text-stone-600 dark:text-stone-400">
                        <div className="flex items-start gap-1 font-semibold text-stone-700 dark:text-stone-300">
                          <Lock className="w-3 h-3 shrink-0 mt-0.5 text-stone-400" />
                          <span>
                            {tr.openPrevFirst.replace('{code}', prevCode)} · {tr.costLabel}:{' '}
                            <span className="font-mono-num">{bnFormat(estCost, 1)}</span>
                          </span>
                        </div>
                        <div className="text-[10px] text-stone-500 dark:text-stone-400 leading-tight">
                          {tr.futureReqNote.replace('{customers}', String(estCustomers))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {filtered.length > 180 && (
            <div className="text-center text-xs text-stone-500 dark:text-stone-400 py-4 font-mono-num">
              180 / {filtered.length}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
