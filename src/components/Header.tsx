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
    <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#0B0E14]/85 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onChangeTab('play')}
          className="flex items-center gap-2.5 group focus:outline-none"
        >
          <span className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-indigo-600 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
            <svg viewBox="0 0 64 64" className="w-6 h-6" fill="none" aria-hidden="true">
              <path d="M18 12v40" stroke="#F8FAFC" strokeWidth="4.5" strokeLinecap="round" />
              <path d="M21 14h26l-5 9.5 5 9.5H21V14z" fill="#3B82F6" />
              <path d="M21 14h26l-3.3 6.3H21V14z" fill="#EF4444" />
              <path d="M21 26.7h22.7L47 33H21v-6.3z" fill="#FACC15" />
            </svg>
          </span>
          <div className="text-left leading-none">
            <span className="font-extrabold text-lg tracking-tight text-slate-900 dark:text-white">
              flags<span className="text-indigo-600 dark:text-indigo-400">.flags</span>
            </span>
            <span className="hidden sm:block text-[10px] font-semibold uppercase tracking-widest text-slate-400 dark:text-slate-500 mt-0.5">
              Vexilología &amp; Historia
            </span>
          </div>
        </button>

        {/* Primary Navigation */}
        <nav
          aria-label="Navegación principal"
          className="flex items-center gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-800"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Stats + Theme Toggle */}
        <div className="flex items-center gap-2">
          {stats.totalAnswered > 0 && (
            <div
              className="hidden md:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 text-xs font-mono"
              title="Tu racha máxima y precisión global"
            >
              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                <Flame className="w-3.5 h-3.5" />
                {stats.bestStreak}
              </span>
              <span className="text-slate-300 dark:text-slate-700">·</span>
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
            className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </header>
  );
};
