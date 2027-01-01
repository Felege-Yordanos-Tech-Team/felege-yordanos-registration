'use client';

import { useEffect } from 'react';
import { X } from 'lucide-react';

interface RecordModalProps {
  open: boolean;
  titleAm: string;
  titleEn: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Renders full-screen (100dvh) on phones (< 640px) so inputs remain reachable
 * above the mobile virtual keyboard, and as a centered dialog on tablet/desktop.
 */
export function RecordModal({
  open,
  titleAm,
  titleEn,
  subtitle,
  onClose,
  children,
}: RecordModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-ink/50 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[100dvh] w-full flex-col bg-white sm:h-auto sm:max-h-[90vh] sm:max-w-2xl sm:rounded-lg sm:border sm:border-parchment-rule sm:shadow-xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-parchment-border bg-white px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h2
              id="record-modal-title"
              className="text-base font-bold text-maroon sm:text-lg"
            >
              {titleAm}{' '}
              <span className="font-serif text-sm font-normal text-ink-muted">
                / {titleEn}
              </span>
            </h2>
            {subtitle && (
              <p className="mt-1 text-xs text-ink-muted">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ዝጋ / Close"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-parchment hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6">
          {children}
        </div>
      </div>
    </div>
  );
}
