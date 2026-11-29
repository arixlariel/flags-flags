import React from 'react';
import { flagUrl } from '../lib/timelineEngine';

interface FlagFrameProps {
  svg: string;
  alt: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  eager?: boolean;
  /** Subtle non-rectangular detection (e.g. Nepal) skips hard rectangular border */
  nonRectangular?: boolean;
}

const HEIGHT_CLASSES: Record<NonNullable<FlagFrameProps['size']>, string> = {
  xs: 'h-9',
  sm: 'h-16 sm:h-20',
  md: 'h-24 sm:h-28',
  lg: 'h-40 sm:h-52 md:h-56',
  xl: 'h-44 sm:h-56 md:h-64',
};

/**
 * Renders an official SVG flag preserving its TRUE vexillological aspect ratio
 * with a crisp hairline frame so white edges never blend into light/dark backgrounds.
 */
export const FlagFrame: React.FC<FlagFrameProps> = ({
  svg,
  alt,
  size = 'lg',
  className = '',
  eager = false,
  nonRectangular = false,
}) => {
  const isNepal = nonRectangular || svg === 'iso/np.svg';

  return (
    <div
      className={`inline-flex items-center justify-center max-w-full ${className}`}
    >
      <img
        src={flagUrl(svg)}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        className={`${HEIGHT_CLASSES[size]} w-auto max-w-full object-contain select-none transition-transform duration-300 ${
          isNepal
            ? 'drop-shadow-[0_6px_14px_rgba(15,23,42,0.22)]'
            : 'rounded-[6px] ring-1 ring-slate-900/12 dark:ring-white/15 shadow-flag dark:shadow-flag-dark bg-white/40 dark:bg-slate-900/40'
        }`}
      />
    </div>
  );
};
