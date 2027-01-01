import Image from 'next/image';
import { SCHOOL_INFO } from '@/lib/reference-data';

interface LogoPlaceholderProps {
  size?: 'sm' | 'lg';
  tone?: 'on-dark' | 'on-light';
}

const OFFICIAL_LOGO_SRC = '/assets/aistudio/photo_2026-12-13_11-56-15_13a2534b.jpg';

/**
 * Restrained Ethiopian cross geometric mark (pure CSS, zero custom SVG paths).
 */
export function CrossOrnament({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-block h-4 w-4 shrink-0 ${className}`}
    >
      <span className="absolute left-1/2 top-0 h-full w-[2px] -translate-x-1/2 bg-current" />
      <span className="absolute left-0 top-1/2 h-[2px] w-full -translate-y-1/2 bg-current" />
      <span className="absolute left-1/2 top-1/2 h-[6px] w-[6px] -translate-x-1/2 -translate-y-1/2 rotate-45 border border-current bg-inherit" />
    </span>
  );
}

/**
 * Official circular emblem of Bole Debre Salem Holy Savior St. John the Baptist
 * & Abune Aregawi Cathedral Felege Yordanos Sunday School.
 */
export function LogoPlaceholder({
  size = 'sm',
  tone = 'on-dark',
}: LogoPlaceholderProps) {
  const px = size === 'lg' ? 112 : 48;
  const sizeClass = size === 'lg' ? 'h-24 w-24 sm:h-28 sm:w-28' : 'h-11 w-11 sm:h-12 sm:w-12';
  const ringClass =
    tone === 'on-dark'
      ? 'ring-2 ring-gold-soft/90 bg-white shadow-md'
      : 'ring-2 ring-gold/80 bg-white shadow-sm';

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full ${sizeClass} ${ringClass}`}
    >
      <Image
        src={OFFICIAL_LOGO_SRC}
        alt={`የ${SCHOOL_INFO.shortNameAm} አርማ / Official emblem of ${SCHOOL_INFO.shortNameEn}`}
        width={px}
        height={px}
        priority={size === 'lg'}
        unoptimized
        referrerPolicy="no-referrer"
        sizes={size === 'lg' ? '(min-width: 640px) 112px, 96px' : '(min-width: 640px) 48px, 44px'}
        className="h-full w-full rounded-full bg-white object-contain"
      />
    </div>
  );
}
