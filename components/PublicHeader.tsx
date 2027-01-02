'use client';

import Link from 'next/link';
import { SCHOOL_INFO } from '@/lib/reference-data';
import { LogoPlaceholder } from './LogoPlaceholder';

interface PublicHeaderProps {
  rightSlot?: React.ReactNode;
}

/**
 * Public sacred emerald-teal header.
 * Strictly contains NO link to /admin per security/isolation requirement.
 */
export function PublicHeader({ rightSlot }: PublicHeaderProps) {
  return (
    <header className="no-print emerald-pattern text-parchment">
      <div
        className={
          rightSlot
            ? 'mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-x-3 gap-y-2.5 px-4 py-3 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:gap-y-3 sm:px-6'
            : 'mx-auto flex max-w-5xl items-center justify-center px-4 py-3 sm:px-6'
        }
      >
        {rightSlot && <div className="hidden sm:block" aria-hidden="true" />}

        <Link
          href="/"
          className="flex min-w-0 items-center justify-center gap-3 rounded-md focus-visible:outline-gold"
        >
          <LogoPlaceholder size="sm" tone="on-dark" />
          <span className="truncate text-sm font-semibold tracking-tight text-white sm:text-base">
            {SCHOOL_INFO.shortNameAm}
          </span>
        </Link>

        {rightSlot && (
          <div className="flex w-full shrink-0 items-center justify-center gap-2 sm:w-auto sm:justify-self-end">
            {rightSlot}
          </div>
        )}
      </div>
    </header>
  );
}
