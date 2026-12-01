import React from 'react';

interface StreakFlameProps {
  streak: number;
  totalQuestions: number;
}

/**
 * Animated multi-stage streak pill + living SVG flame whose size, flicker speed,
 * color temperature, sparks, and aura scale proportionally to `streak / totalQuestions`
 * (so a 12-streak in Blitz-15 reaches full incandescent inferno, while scaling to 40 or 200+ in longer modes).
 */
export const StreakFlame: React.FC<StreakFlameProps> = ({ streak, totalQuestions }) => {
  const safeTotal = Math.max(1, totalQuestions);
  const rawRatio = streak <= 0 ? 0 : Math.min(1, streak / safeTotal);
  // Gentle curve for huge pools (>50) so streaks still feel rewarding mid-run, linear 1:1 for Blitz (15) & Estándar (40)
  const intensity =
    streak <= 0
      ? 0
      : safeTotal > 50
        ? Math.min(1, Math.pow(rawRatio, 0.72))
        : rawRatio;

  // 0: ember (0), 1: spark (<25%), 2: lively fire (25–55%), 3: roaring blaze (55–85%), 4: incandescent inferno (>=85%)
  const tier =
    streak <= 0
      ? 0
      : intensity < 0.25
        ? 1
        : intensity < 0.55
          ? 2
          : intensity < 0.85
            ? 3
            : 4;

  // Flicker cycle speeds up continuously as intensity climbs (1.65s -> 0.44s)
  const animDuration = streak <= 0 ? '0s' : `${(1.65 - intensity * 1.21).toFixed(2)}s`;
  // Flame icon scales smoothly from 1.0x up to 1.28x
  const flameScale = streak <= 0 ? 0.94 : Number((1.0 + intensity * 0.28).toFixed(3));

  const pillClasses =
    tier === 0
      ? 'bg-slate-900/[0.05] dark:bg-white/[0.07] text-slate-600 dark:text-slate-300 ring-1 ring-slate-900/10 dark:ring-white/10'
      : tier === 1
        ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/30'
        : tier === 2
          ? 'bg-orange-500/18 text-orange-800 dark:text-orange-200 ring-1 ring-orange-500/40 shadow-sm shadow-orange-500/15'
          : tier === 3
            ? 'bg-gradient-to-r from-orange-500/25 to-rose-500/25 text-rose-900 dark:text-amber-100 ring-1 ring-orange-500/55 shadow-md shadow-orange-500/25'
            : 'bg-gradient-to-r from-rose-600/30 via-orange-500/30 to-amber-400/30 text-rose-950 dark:text-white ring-2 ring-amber-400/70 shadow-lg shadow-orange-500/35';

  const outerColor =
    tier === 0
      ? '#94A3B8'
      : tier === 1
        ? '#F59E0B'
        : tier === 2
          ? '#F97316'
          : tier === 3
            ? '#EF4444'
            : '#E11D48';

  const midColor =
    tier <= 1 ? '#FBBF24' : tier === 2 ? '#FB923C' : tier === 3 ? '#F97316' : '#FB923C';

  const coreColor =
    tier === 1 ? '#FEF08A' : tier === 2 ? '#FEF08A' : tier === 3 ? '#FEF9C3' : '#FFFFFF';

  const glowFilter =
    tier === 0
      ? 'none'
      : tier === 1
        ? 'drop-shadow(0 0 3px rgba(245, 158, 11, 0.45))'
        : tier === 2
          ? 'drop-shadow(0 0 5px rgba(249, 115, 22, 0.65))'
          : tier === 3
            ? 'drop-shadow(0 0 8px rgba(239, 68, 68, 0.8))'
            : 'drop-shadow(0 0 10px rgba(251, 191, 36, 0.95)) drop-shadow(0 0 16px rgba(225, 29, 72, 0.75))';

  return (
    <span
      title={`Racha actual: ${streak} / ${safeTotal}`}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono text-xs sm:text-sm font-bold tabular-nums transition-all duration-300 ${pillClasses}`}
    >
      <span
        className="relative w-5 h-5 flex items-center justify-center shrink-0 overflow-visible"
        style={{
          transform: `scale(${flameScale})`,
          filter: glowFilter,
          transition: 'transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1), filter 260ms ease',
        }}
      >
        <svg
          viewBox="0 0 24 24"
          className={`w-5 h-5 overflow-visible ${tier > 0 ? 'streak-flame-outer' : 'opacity-65'}`}
          style={tier > 0 ? ({ '--flame-dur': animDuration } as React.CSSProperties) : undefined}
          aria-hidden="true"
        >
          {/* Outer main flame silhouette */}
          <path
            d="M12.4 2.1C12.1 5.4 9.7 7.4 8.2 9.5C6.4 12 6 14.3 6.8 16.7C7.7 19.5 10.1 21.4 12.6 21.5C15.9 21.6 18.6 19.1 19 15.6C19.3 12.6 17.6 9.8 16.1 8.2C15.9 9.8 15 10.8 14.1 11.2C14.8 8.2 14.3 4.8 12.4 2.1Z"
            fill={outerColor}
          />

          {/* Secondary lively mid-flame tongue (ignites from streak >= 1) */}
          {tier >= 1 && (
            <path
              className="streak-flame-mid"
              d="M12.3 6.4C11.7 8.7 10 10.2 9.2 12C8.3 14 8.6 16.2 9.9 17.9C11 19.3 12.8 20 14.4 19.4C16.2 18.7 17.3 16.8 17 14.6C16.8 12.8 15.6 11.3 14.7 10.2C14.4 11.3 13.8 11.9 13.1 12.2C13.6 10.1 13.4 8.1 12.3 6.4Z"
              fill={midColor}
            />
          )}

          {/* White-hot / yellow inner heart (grows brighter at higher tiers) */}
          {tier >= 2 && (
            <path
              className="streak-flame-core"
              d="M12.5 11.2C11.8 12.7 10.8 13.8 10.7 15.4C10.6 17.1 11.7 18.7 13.1 18.8C14.5 18.9 15.6 17.5 15.5 15.8C15.4 14.1 14.1 12.9 12.5 11.2Z"
              fill={coreColor}
            />
          )}

          {/* Rising incandescent sparks for high streaks (tier 3 & 4) */}
          {tier >= 3 && (
            <>
              <circle className="streak-spark-a" cx="8.5" cy="6.5" r="1.15" fill="#FDE047" />
              <circle className="streak-spark-b" cx="16.8" cy="5.5" r="1.0" fill="#FB923C" />
            </>
          )}
          {tier >= 4 && (
            <circle className="streak-spark-c" cx="12.6" cy="1.5" r="1.2" fill="#FFFFFF" />
          )}
        </svg>
      </span>
      <span>{streak}</span>
    </span>
  );
};
