import React from 'react';
import { flagUrl } from '../lib/timelineEngine';

interface FlagFrameProps {
  svg: string;
  alt: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  eager?: boolean;
  priority?: 'high' | 'auto' | 'low';
  onLoad?: () => void;
  /** Subtle non-rectangular detection (e.g. Nepal) skips hard rectangular border */
  nonRectangular?: boolean;
}

const HEIGHT_CLASSES: Record<NonNullable<FlagFrameProps['size']>, string> = {
  xs: 'h-11 sm:h-12',
  sm: 'h-20 sm:h-24 md:h-28',
  md: 'h-28 sm:h-36',
  lg: 'h-52 sm:h-64 md:h-72',
  xl: 'h-60 sm:h-72 md:h-80 lg:h-[23rem]',
};

/**
 * Renders an official SVG flag preserving its TRUE vexillological aspect ratio
 * directly on the canvas with a crisp hairline edge so white stripes never blend in.
 */
export const FlagFrame: React.FC<FlagFrameProps> = ({
  svg,
  alt,
  size = 'lg',
  className = '',
  eager = false,
  priority,
  onLoad,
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
        decoding={eager ? 'sync' : 'async'}
        fetchPriority={priority}
        onLoad={onLoad}
        draggable={false}
        className={`${HEIGHT_CLASSES[size]} w-auto max-w-full object-contain select-none transition-transform duration-300 ${
          isNepal
            ? 'drop-shadow-[0_8px_18px_rgba(15,23,42,0.25)]'
            : 'rounded-[6px] ring-1 ring-slate-900/12 dark:ring-white/15 shadow-flag dark:shadow-flag-dark'
        }`}
      />
    </div>
  );
};
