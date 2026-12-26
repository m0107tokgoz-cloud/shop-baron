import { useEffect, useState } from 'react';
import { t } from '../game/i18n';
import type { Language } from '../game/types';

interface OnboardingTourProps {
  open: boolean;
  language: Language;
  onComplete: () => void;
}

const TARGET_IDS = [
  'tour-canvas-stage',
  'tour-tab-upgrade',
  'tour-turbo-btn',
  'tour-tab-venues',
  'tour-new-venue-card',
];

export function OnboardingTour({ open, language, onComplete }: OnboardingTourProps) {
  const tr = t(language);
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (!open) {
      setStep(0);
      return;
    }
    const updateRect = () => {
      const id = TARGET_IDS[step];
      const el = document.getElementById(id);
      if (el) {
        setRect(el.getBoundingClientRect());
      } else {
        setRect(null);
      }
    };
    updateRect();
    window.addEventListener('resize', updateRect);
    return () => window.removeEventListener('resize', updateRect);
  }, [open, step]);

  if (!open) return null;

  const info = tr.tourSteps[step];
  const isLast = step >= tr.tourSteps.length - 1;

  return (
    <div className="fixed inset-0 z-[80] pointer-events-auto">
      {/* Semi-transparent dim backdrop with highlight cutout */}
      {rect ? (
        <div
          className="fixed rounded-2xl border-2 border-amber-400 shadow-[0_0_0_9999px_rgba(12,10,9,0.68)] transition-all duration-300 pointer-events-none"
          style={{
            top: Math.max(4, rect.top - 4),
            left: Math.max(4, rect.left - 4),
            width: Math.min(window.innerWidth - 8, rect.width + 8),
            height: Math.min(window.innerHeight - 8, rect.height + 8),
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-black/65" />
      )}

      {/* Floating Tour Card */}
      <div className="fixed left-1/2 -translate-x-1/2 bottom-20 w-[calc(100%-32px)] max-w-sm rounded-2xl bg-[#FFFFFF] dark:bg-[#27221E] text-stone-900 dark:text-stone-100 border border-stone-200 dark:border-stone-700 p-4 shadow-2xl space-y-3 animate-pop-in">
        <div className="flex items-center justify-between text-[11px] font-mono-num text-stone-500 dark:text-stone-400">
          <span>
            {step + 1} / {tr.tourSteps.length}
          </span>
          <button
            type="button"
            onClick={onComplete}
            className="text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 font-semibold cursor-pointer"
          >
            {tr.tourSkip}
          </button>
        </div>
        <div>
          <h3 className="font-display text-base font-bold">{info.title}</h3>
          <p className="text-xs text-stone-600 dark:text-stone-300 mt-1 leading-relaxed">
            {info.body}
          </p>
        </div>
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => (isLast ? onComplete() : setStep((s) => s + 1))}
            className="h-10 px-5 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
          >
            {isLast ? tr.tourFinish : tr.tourNext}
          </button>
        </div>
      </div>
    </div>
  );
}
