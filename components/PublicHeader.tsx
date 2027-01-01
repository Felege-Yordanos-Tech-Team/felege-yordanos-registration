'use client';

import Link from 'next/link';
import { SCHOOL_INFO } from '@/lib/reference-data';
import { LogoPlaceholder } from './LogoPlaceholder';

interface PublicHeaderProps {
  rightSlot?: React.ReactNode;
}

/**
 * Public three-zone sacred emerald-teal header.
 * Strictly contains NO link to /admin per security/isolation requirement.
 */
export function PublicHeader({ rightSlot }: PublicHeaderProps) {
  return (
    <header className="no-print emerald-pattern border-b-2 border-gold text-parchment">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="flex min-w-0 items-center gap-3 rounded-md focus-visible:outline-gold"
        >
          <LogoPlaceholder size="sm" tone="on-dark" />
          <span className="truncate text-sm font-semibold tracking-tight text-white sm:text-base">
            {SCHOOL_INFO.shortNameAm}
          </span>
        </Link>

        <nav
          aria-label="Public navigation"
          className="hidden items-center gap-6 text-sm text-parchment/90 sm:flex"
        >
          <Link
            href="/"
            className="whitespace-nowrap shrink-0 hover:text-white hover:underline underline-offset-4"
          >
            ዋና ገጽ / Home
          </Link>
          <Link
            href="/register"
            className="inline-flex min-h-[44px] items-center whitespace-nowrap shrink-0 hover:text-white hover:underline underline-offset-4"
          >
            ምዝገባ / Register
          </Link>
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          {rightSlot ?? (
            <Link
              href="/register"
              className="inline-flex min-h-[44px] items-center whitespace-nowrap shrink-0 rounded-md border border-gold/80 bg-maroon-dark px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-maroon-light sm:text-sm"
            >
              ምዝገባ ጀምር
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
