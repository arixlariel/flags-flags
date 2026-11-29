import React from 'react';
import { Compass, History, Sparkles } from 'lucide-react';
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
    <section className="atelier-card rounded-2xl p-4 sm:p-5 relative overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl border-[1.5px] flex items-center justify-center shrink-0 ${
              isPresent
                ? 'bg-[#1D4ED8]/10 border-[#1D4ED8]/30 text-[#1D4ED8] dark:text-blue-400'
                : 'bg-[#E5A00D]/15 border-[#C88212]/40 text-[#B45309] dark:text-amber-400'
            }`}
          >
            {isPresent ? <Compass className="w-5 h-5" /> : <History className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                Cronología
              </span>
              <span
                className={`font-mono text-lg sm:text-xl font-extrabold px-2.5 py-0.5 rounded-lg border-[1.5px] border-[#141923] dark:border-white/20 shadow-stamp-sm dark:shadow-none ${
                  isPresent
                    ? 'bg-[#D93829] text-[#FFFDF8]'
                    : 'bg-[#E5A00D] text-[#141923]'
                }`}
              >
                {year}
              </span>
              {!isPresent && (
                <button
                  type="button"
                  onClick={() => onChangeYear(maxYear)}
                  className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8] dark:text-blue-400 hover:underline"
                >
                  ↺ Volver a {maxYear}
                </button>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              <strong className="font-mono text-[#141923] dark:text-white">{entityCount}</strong>{' '}
              {entityCount === 1 ? 'bandera en selección' : 'banderas en selección'} ·{' '}
              <strong className="font-mono text-[#141923] dark:text-white">{activeOrgCount}</strong>{' '}
              organizaciones activas
            </p>
          </div>
        </div>

        {historicalUnlockLabel && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#E5A00D]/15 dark:bg-amber-500/15 text-[#92400E] dark:text-amber-300 border border-[#C88212]/35">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Época desbloqueada: {historicalUnlockLabel}</span>
          </div>
        )}
      </div>

      {/* Cartographic Slider */}
      <div className="flex items-center gap-3">
        <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400 w-10 text-left">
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
        <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400 w-10 text-right">
          {maxYear}
        </span>
      </div>

      {/* Quick Epoch Stamps */}
      <div className="mt-3.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {TIMELINE_PRESETS.map((preset) => {
          const active = year === preset.year;
          return (
            <button
              key={preset.year}
              type="button"
              onClick={() => onChangeYear(preset.year)}
              title={preset.hint}
              className={`shrink-0 px-2.5 py-1 rounded-lg font-mono text-xs font-bold transition-all border ${
                active
                  ? 'bg-[#141923] dark:bg-[#F3EFE6] text-[#FFFDF8] dark:text-[#141923] border-[#141923] dark:border-[#F3EFE6] shadow-stamp-sm dark:shadow-none'
                  : 'bg-[#F3EFE6]/70 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 border-[#141923]/12 dark:border-slate-800 hover:border-[#D93829] dark:hover:border-[#F04E3E]'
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
