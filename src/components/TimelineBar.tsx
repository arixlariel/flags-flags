import React from 'react';
import { Compass, History, RotateCcw, Sparkles } from 'lucide-react';

interface TimelineBarProps {
  year: number;
  minYear: number;
  maxYear: number;
  onChangeYear: (year: number) => void;
  entityCount: number;
  historicalUnlockLabel?: string;
}

export const TimelineBar: React.FC<TimelineBarProps> = ({
  year,
  minYear,
  maxYear,
  onChangeYear,
  entityCount,
  historicalUnlockLabel,
}) => {
  const isPresent = year === maxYear;

  return (
    <section className="atelier-card rounded-2xl p-6 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3.5 mb-5">
        <div className="flex items-center gap-3.5 flex-wrap">
          <div
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 ${
              isPresent
                ? 'bg-blue-600/10 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 ring-1 ring-blue-600/20'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 ring-1 ring-amber-500/30'
            }`}
          >
            {isPresent ? <Compass className="w-5 h-5" /> : <History className="w-5 h-5" />}
          </div>

          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
            Cronología
          </h2>

          <span
            className={`font-mono text-sm font-bold px-3 py-0.5 rounded-lg ${
              isPresent
                ? 'bg-[#E11D48] text-white'
                : 'bg-amber-500 text-slate-950'
            }`}
          >
            {year}
          </span>

          {!isPresent && (
            <button
              type="button"
              onClick={() => onChangeYear(maxYear)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Volver a {maxYear}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {historicalUnlockLabel && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold bg-amber-500/12 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/25">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{historicalUnlockLabel}</span>
            </span>
          )}
          <span className="font-mono text-sm sm:text-base font-bold px-3.5 py-1.5 rounded-xl bg-slate-900/[0.05] dark:bg-white/[0.06] text-slate-800 dark:text-slate-200 ring-1 ring-slate-900/8 dark:ring-white/10">
            {entityCount} {entityCount === 1 ? 'bandera' : 'banderas'}
          </span>
        </div>
      </div>

      {/* Clean Full-Width Timeline Slider */}
      <div className="flex items-center gap-4">
        <span className="font-mono text-sm font-bold text-slate-500 dark:text-slate-400 w-12 text-left">
          {minYear}
        </span>
        <input
          type="range"
          min={minYear}
          max={maxYear}
          step={1}
          value={year}
          aria-label="Seleccionar año histórico"
          onChange={(e) => onChangeYear(Number(e.target.value))}
          className="timeline-slider flex-1"
        />
        <span className="font-mono text-sm font-bold text-slate-500 dark:text-slate-400 w-12 text-right">
          {maxYear}
        </span>
      </div>
    </section>
  );
};
