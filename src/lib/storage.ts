import type { PlayerStats } from '../types';

const STATS_KEY = 'flags-flags-stats-v1';
const THEME_KEY = 'flags-flags-theme';

export const DEFAULT_STATS: PlayerStats = {
  totalAnswered: 0,
  totalCorrect: 0,
  bestStreak: 0,
  currentStreak: 0,
  chronoBestScore: 0,
  chronoPlayed: 0,
  masteredIds: [],
};

export function loadStats(): PlayerStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { ...DEFAULT_STATS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_STATS,
      ...parsed,
      masteredIds: Array.isArray(parsed.masteredIds) ? parsed.masteredIds : [],
    };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function saveStats(stats: PlayerStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore quota errors
  }
}

export function recordQuizAnswer(
  prev: PlayerStats,
  entityId: string,
  correct: boolean,
): PlayerStats {
  const currentStreak = correct ? prev.currentStreak + 1 : 0;
  const bestStreak = Math.max(prev.bestStreak, currentStreak);
  const masteredSet = new Set(prev.masteredIds);
  if (correct) masteredSet.add(entityId);

  const next: PlayerStats = {
    ...prev,
    totalAnswered: prev.totalAnswered + 1,
    totalCorrect: prev.totalCorrect + (correct ? 1 : 0),
    currentStreak,
    bestStreak,
    masteredIds: Array.from(masteredSet),
  };
  saveStats(next);
  return next;
}

export function recordChronoSession(prev: PlayerStats, totalPoints: number): PlayerStats {
  const next: PlayerStats = {
    ...prev,
    chronoPlayed: prev.chronoPlayed + 1,
    chronoBestScore: Math.max(prev.chronoBestScore, totalPoints),
  };
  saveStats(next);
  return next;
}

export function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'dark';
  }
}

export function applyTheme(theme: 'light' | 'dark'): void {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}
