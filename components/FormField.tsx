'use client';

import { AlertCircle } from 'lucide-react';

interface FormFieldProps {
  id: string;
  labelAm: string;
  labelEn?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  unverified?: boolean;
  autoFilled?: boolean;
  fullWidth?: boolean;
  children: React.ReactNode;
}

export function FormField({
  id,
  labelAm,
  labelEn,
  required = false,
  hint,
  error,
  unverified = false,
  autoFilled = false,
  fullWidth = false,
  children,
}: FormFieldProps) {
  return (
    <div className={fullWidth ? 'min-w-0 sm:col-span-2' : 'min-w-0'}>
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
        <label
          htmlFor={id}
          className="text-sm font-semibold text-ink break-words"
        >
          <span>{labelAm}</span>
          {labelEn && (
            <span className="ml-1.5 text-xs font-normal text-ink-muted">
              {labelEn}
            </span>
          )}
          {required && (
            <span className="ml-1 font-bold text-danger" aria-hidden="true">
              *
            </span>
          )}
        </label>

        {autoFilled && (
          <span className="text-xs text-ink-muted">
            ከመለያ የተሞላ · Auto-filled
          </span>
        )}
        {unverified && (
          <span className="text-xs font-medium text-gold-dark">
            ያልተረጋገጠ · Unverified
          </span>
        )}
      </div>

      {children}

      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs leading-relaxed text-ink-muted break-words">
          {hint}
        </p>
      )}

      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1.5 flex items-start gap-1.5 text-xs font-medium leading-relaxed text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="break-words">{error}</span>
        </p>
      )}
    </div>
  );
}

/**
 * 16px (text-base) on ALL viewports prevents unwanted mobile browser zoom on focus,
 * and min-h-[46px] meets mobile >= 44px touch target requirements comfortably.
 */
export const inputBaseClass =
  'block w-full min-h-[46px] rounded-md border border-parchment-rule bg-white px-3.5 py-2.5 text-base text-ink placeholder:text-ink-muted/60 transition-colors focus:border-maroon focus:outline-none focus:ring-2 focus:ring-gold/50 disabled:cursor-not-allowed disabled:bg-parchment-deep/60 disabled:text-ink-muted';

export const inputErrorClass =
  'border-danger focus:border-danger focus:ring-danger/25';
