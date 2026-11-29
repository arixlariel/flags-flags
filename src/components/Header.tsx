import React from 'react';
import { Clock, Flame, Gamepad2, Landmark, Moon, Sun, Trophy } from 'lucide-react';
import type { PlayerStats } from '../types';

export type ActiveTab = 'play' | 'chrono' | 'museum';

interface HeaderProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  stats: PlayerStats;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onChangeTab,
  theme,
  onToggleTheme,
  stats,
}) => {
  const accuracy =
    stats.totalAnswered > 0 ? Math.round((stats.totalCorrect / stats.totalAnswered) * 100) : null;

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: 'play', label: 'Jugar', icon: <Gamepad2 className="w-4 h-4" /> },
    { id: 'chrono', label: 'ChronoFlag', icon: <Clock className="w-4 h-4" /> },
    { id: 'museum', label: 'Museo', icon: <Landmark className="w-4 h-4" /> },
  ];

  return (
    <header className="sticky top-0 z-40 border-b-[1.5px] border-[#141923]/15 dark:border-slate-800 bg-[#FFFDF8]/92 dark:bg-[#090D16]/90 backdrop-blur-md">
      {/* 4-tincture heraldic top stripe */}
      <div className="heraldic-ribbon w-full" aria-hidden="true" />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Signature Brand Mark */}
        <button
          type="button"
          onClick={() => onChangeTab('play')}
          className="flex items-center gap-3 group focus:outline-none"
        >
          <span className="w-10 h-10 rounded-xl bg-[#141923] dark:bg-[#F3EFE6] border-[1.5px] border-[#141923] dark:border-white/20 shadow-stamp-sm dark:shadow-none flex items-center justify-center group-hover:-translate-y-0.5 transition-transform">
            <svg viewBox="0 0 64 64" className="w-6 h-6" fill="none" aria-hidden="true">
              <path d="M16 11v42" className="stroke-[#FFFDF8] dark:stroke-[#141923]" strokeWidth="5" strokeLinecap="round" />
              <path d="M20 14h28l-6 10 6 10H20V14z" fill="#1D4ED8" />
              <path d="M20 14h28l-4 6.7H20V14z" fill="#D93829" />
              <path d="M20 27.3h24L48 34H20v-6.7z" fill="#E5A00D" />
              <circle cx="29" cy="24" r="2.7" fill="#FFFDF8" />
            </svg>
          </span>
          <div className="text-left leading-none">
            <div className="font-display font-bold text-lg sm:text-xl tracking-tight text-[#141923] dark:text-[#FFFDF8] flex items-center">
              <span>FLAGS</span>
              <span className="text-[#D93829] dark:text-[#F04E3E] mx-0.5 font-extrabold">.</span>
              <span className="font-mono text-base sm:text-lg tracking-tighter text-[#1D4ED8] dark:text-[#60A5FA]">
                flags
              </span>
            </div>
            <span className="hidden sm:block font-mono text-[9.5px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400 mt-1">
              ATLAS · 1900—2026
            </span>
          </div>
        </button>

        {/* Primary Navigation */}
        <nav
          aria-label="Navegación principal"
          className="flex items-center gap-1 p-1 rounded-xl bg-[#EBE6DA] dark:bg-[#111726] border border-[#141923]/12 dark:border-slate-800"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all ${
                  active
                    ? 'bg-[#141923] dark:bg-[#D93829] text-[#FFFDF8] shadow-sm'
                    : 'text-[#334155] dark:text-slate-400 hover:text-[#141923] dark:hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Telemetry + Theme Toggle */}
        <div className="flex items-center gap-2">
          {stats.totalAnswered > 0 && (
            <div
              className="hidden md:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#EBE6DA]/80 dark:bg-[#111726] border border-[#141923]/12 dark:border-slate-800 text-xs font-mono"
              title="Tu racha máxima y precisión global"
            >
              <span className="inline-flex items-center gap-1 text-[#C88212] dark:text-amber-400 font-bold">
                <Flame className="w-3.5 h-3.5" />
                {stats.bestStreak}
              </span>
              <span className="text-slate-400 dark:text-slate-700">/</span>
              <span className="inline-flex items-center gap-1 text-[#15803D] dark:text-emerald-400 font-bold">
                <Trophy className="w-3.5 h-3.5" />
                {accuracy}%
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a modo papel claro' : 'Cambiar a modo atlas oscuro'}
            className="w-9 h-9 rounded-xl border-[1.5px] border-[#141923]/20 dark:border-slate-700 bg-[#FFFDF8] dark:bg-[#111726] flex items-center justify-center text-[#141923] dark:text-slate-200 hover:border-[#D93829] dark:hover:border-[#F04E3E] transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
};
