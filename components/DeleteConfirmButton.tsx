'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';

interface DeleteConfirmButtonProps {
  labelAm?: string;
  labelEn?: string;
  confirmTextAm?: string;
  onConfirm: () => void;
  disabled?: boolean;
}

/**
 * Calm inline two-step delete button (never uses window.confirm)
 * ensuring users are warned before removing any record, photo, or file.
 */
export function DeleteConfirmButton({
  labelAm = 'አጥፋ',
  labelEn = 'Delete',
  confirmTextAm = 'እርግጠኛ ነዎት?',
  onConfirm,
  disabled = false,
}: DeleteConfirmButtonProps) {
  const [armed, setArmed] = useState(false);

  if (armed) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-medium text-danger">{confirmTextAm}</span>
        <button
          type="button"
          onClick={() => setArmed(false)}
          className="min-h-[44px] rounded-md border border-parchment-rule bg-white px-3 text-xs font-medium text-ink hover:bg-parchment"
        >
          ተው
        </button>
        <button
          type="button"
          onClick={() => {
            setArmed(false);
            onConfirm();
          }}
          className="min-h-[44px] rounded-md bg-danger px-3 text-xs font-semibold text-white hover:opacity-90"
        >
          አዎ አጥፋ
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => setArmed(true)}
      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-danger/35 px-3 py-2 text-xs font-medium text-danger hover:bg-danger-tint disabled:opacity-40"
    >
      <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>
        {labelAm} / {labelEn}
      </span>
    </button>
  );
}
