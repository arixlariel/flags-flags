import React from 'react';
import { CalendarClock, History, Sparkles } from 'lucide-react';
import { TIMELINE_PRESETS } from '../lib/timelineEngine';

interface TimelineBarProps {
  year: number;
  minYear: number;
  maxYear: number;
  onChangeYear: (year: number) => void;
  entityCount: number;
  activeOrgCount: number;
  historicalUnlockLabel?: string;
}

export const TimelineBar: React.FC<TimelineBarProps> = ({
  year,
  minYear,
  maxYear,
  onChangeYear,
  entityCount,
  activeOrgCount,
  historicalUnlockLabel,
}) => {
  const isPresent = year === maxYear;

  return (
    <section className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111622] p-4 sm:p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              isPresent
                ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
                : 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400'
            }`}
          >
            {isPresent ? <CalendarClock className="w-5 h-5" /> : <History className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Línea temporal
              </span>
              <span
                className={`font-mono text-lg sm:text-xl font-extrabold px-2.5 py-0.5 rounded-lg ${
                  isPresent
                    ? 'bg-indigo-600 text-white'
                    : 'bg-amber-500 text-slate-950'
                }`}
              >
                {year}
              </span>
              {!isPresent && (
                <button
                  type="button"
                  onClick={() => onChangeYear(maxYear)}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Volver a {maxYear}
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              <span className="font-semibold text-slate-700 dark:text-slate-200">{entityCount}</span>{' '}
              banderas disponibles ·{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200">{activeOrgCount}</span>{' '}
              organizaciones activas en {year}
            </p>
          </div>
        </div>

        {historicalUnlockLabel && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/25">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{historicalUnlockLabel}</span>
          </div>
        )}
      </div>

      {/* Interactive Slider */}
      <div className="flex items-center gap-3">
        <span className="font-mono text-xs font-semibold text-slate-400 dark:text-slate-500 w-10 text-left">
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
        <span className="font-mono text-xs font-semibold text-slate-400 dark:text-slate-500 w-10 text-right">
          {maxYear}
        </span>
      </div>

      {/* Quick Historical Milestones */}
      <div className="mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {TIMELINE_PRESETS.map((preset) => {
          const active = year === preset.year;
          return (
            <button
              key={preset.year}
              type="button"
              onClick={() => onChangeYear(preset.year)}
              title={preset.hint}
              className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all border ${
                active
                  ? 'bg-slate-900 dark:bg-indigo-600 text-white border-transparent shadow-sm'
                  : 'bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
    </section>
  );
};
