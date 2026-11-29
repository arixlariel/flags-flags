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
    <header className="sticky top-0 z-40 border-b border-slate-900/10 dark:border-white/10 bg-[#F6F4EF]/85 dark:bg-[#070A12]/85 backdrop-blur-xl">
      <div className="heraldic-ribbon w-full" aria-hidden="true" />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Signature Brand Mark */}
        <button
          type="button"
          onClick={() => onChangeTab('play')}
          className="flex items-center gap-3 group focus:outline-none"
        >
          <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-slate-900 to-slate-800 dark:from-slate-800 dark:to-slate-950 ring-1 ring-slate-900/15 dark:ring-white/15 shadow-md flex items-center justify-center group-hover:scale-105 transition-transform">
            <svg viewBox="0 0 64 64" className="w-6 h-6" fill="none" aria-hidden="true">
              <path d="M16 11v42" stroke="#F8FAFC" strokeWidth="4.8" strokeLinecap="round" />
              <path d="M20 14h28l-6 10 6 10H20V14z" fill="#2563EB" />
              <path d="M20 14h28l-4 6.7H20V14z" fill="#E11D48" />
              <path d="M20 27.3h24L48 34H20v-6.7z" fill="#F59E0B" />
              <circle cx="29" cy="24" r="2.7" fill="#FFFFFF" />
            </svg>
          </span>
          <div className="text-left leading-none">
            <div className="font-display font-bold text-lg sm:text-xl tracking-tight text-slate-950 dark:text-white flex items-baseline">
              <span>flags</span>
              <span className="text-[#E11D48] dark:text-[#FB7185] font-extrabold">.</span>
              <span className="text-[#2563EB] dark:text-[#60A5FA]">flags</span>
            </div>
            <span className="hidden sm:block font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400 mt-0.5">
              Atlas Vexilológico
            </span>
          </div>
        </button>

        {/* Primary Navigation */}
        <nav
          aria-label="Navegación principal"
          className="flex items-center gap-1 p-1 rounded-2xl bg-slate-900/[0.05] dark:bg-white/[0.05] ring-1 ring-slate-900/[0.06] dark:ring-white/[0.08]"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                  active
                    ? 'bg-slate-950 dark:bg-white text-white dark:text-slate-950 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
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
              className="hidden md:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white/80 dark:bg-white/[0.05] ring-1 ring-slate-900/10 dark:ring-white/10 text-xs font-mono"
              title="Tu racha máxima y precisión global"
            >
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                <Flame className="w-3.5 h-3.5" />
                {stats.bestStreak}
              </span>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                <Trophy className="w-3.5 h-3.5" />
                {accuracy}%
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            className="w-9 h-9 rounded-xl bg-white/80 dark:bg-white/[0.06] ring-1 ring-slate-900/10 dark:ring-white/10 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:ring-[#E11D48] dark:hover:ring-[#FB7185] transition-all"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
};
