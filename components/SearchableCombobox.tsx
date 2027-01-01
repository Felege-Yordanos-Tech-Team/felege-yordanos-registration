'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';
import {
  FIELD_LIMITS,
  findSuggestedMatches,
  isExactReferenceMatch,
  normalizeOptionText,
} from '@/lib/reference-data';
import { inputBaseClass, inputErrorClass } from './FormField';

interface SearchableComboboxProps {
  id: string;
  options: readonly string[];
  value: string;
  isUnverified?: boolean;
  onChange: (value: string, unverified: boolean) => void;
  placeholder?: string;
  allowCustom?: boolean;
  disabled?: boolean;
  error?: string;
  labelHint?: string;
}

export function SearchableCombobox({
  id,
  options,
  value,
  isUnverified = false,
  onChange,
  placeholder = 'አንዱን ይምረጡ / Select one',
  allowCustom = false,
  disabled = false,
  error,
  labelHint = 'አማራጭ ይምረጡ / Choose option',
}: SearchableComboboxProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const normalizedQuery = normalizeOptionText(query).slice(0, FIELD_LIMITS.customOption);

  const filteredOptions = useMemo(() => {
    if (!normalizedQuery) return [...options];
    return findSuggestedMatches(normalizedQuery, options, options.length);
  }, [normalizedQuery, options]);

  const exactMatchExists = useMemo(() => {
    if (!normalizedQuery) return true;
    return isExactReferenceMatch(normalizedQuery, options);
  }, [normalizedQuery, options]);

  const canAddCustom =
    allowCustom && Boolean(normalizedQuery) && !exactMatchExists;

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    const idFocus = window.setTimeout(() => searchRef.current?.focus(), 0);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.clearTimeout(idFocus);
    };
  }, [open]);

  const toggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setQuery('');
        setActiveIndex(0);
      }
      return next;
    });
  };

  const selectExisting = (opt: string) => {
    onChange(opt, false);
    setOpen(false);
    setQuery('');
  };

  const addCustomValue = () => {
    const cleaned = normalizeOptionText(query).slice(0, FIELD_LIMITS.customOption);
    if (!cleaned) return;
    const match = options.find((opt) => opt.trim().toLowerCase() === cleaned.toLowerCase());
    if (match) {
      selectExisting(match);
      return;
    }
    onChange(cleaned, true);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) return;
    const maxIdx = Math.max(0, filteredOptions.length - 1);
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(maxIdx, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredOptions[activeIndex]) {
        selectExisting(filteredOptions[activeIndex]);
      } else if (canAddCustom) {
        addCustomValue();
      }
    }
  };

  return (
    <div ref={containerRef} className="relative" onKeyDown={handleKeyDown}>
      <div className="flex items-stretch gap-1.5">
        <button
          id={id}
          type="button"
          role="combobox"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={`${id}-listbox`}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          onClick={toggleOpen}
          className={`${inputBaseClass} flex min-w-0 flex-1 items-center justify-between gap-2 text-left ${error ? inputErrorClass : ''}`}
        >
          <span className={`truncate ${value ? 'text-ink' : 'text-ink-muted/70'}`}>
            {value || placeholder}
            {value && isUnverified && (
              <span className="ml-2 text-xs font-medium text-gold-dark">
                (ያልተረጋገጠ)
              </span>
            )}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
        </button>

        {value && !disabled && (
          <button
            type="button"
            aria-label="ምርጫ አጽዳ / Clear selection"
            onClick={() => onChange('', false)}
            className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-md border border-parchment-rule bg-white text-ink-muted hover:bg-parchment hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex h-[100dvh] flex-col bg-white sm:absolute sm:inset-auto sm:left-0 sm:right-0 sm:z-40 sm:mt-1 sm:h-auto sm:max-h-96 sm:overflow-hidden sm:rounded-md sm:border sm:border-parchment-rule sm:shadow-lg"
        >
          {/* Mobile header */}
          <div className="flex shrink-0 items-center justify-between border-b border-parchment-border px-4 py-3 sm:hidden">
            <span className="text-sm font-bold text-maroon">{labelHint}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="ዝጋ / Close"
              className="flex h-11 w-11 items-center justify-center rounded-md text-ink-muted hover:bg-parchment"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Search input */}
          <div className="shrink-0 border-b border-parchment-border p-3 sm:p-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                type="text"
                maxLength={FIELD_LIMITS.customOption}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                placeholder={
                  allowCustom
                    ? 'ፈልግ ወይም አዲስ ጻፍ / Search or add...'
                    : 'ፈልግ / Search...'
                }
                className="w-full min-h-[44px] rounded border border-parchment-border bg-parchment/40 pl-9 pr-3 text-base text-ink placeholder:text-ink-muted/70 focus:border-maroon focus:bg-white focus:outline-none"
              />
            </div>
            {allowCustom && normalizedQuery && filteredOptions.length > 0 && (
              <p className="mt-1.5 text-xs text-ink-muted">
                መጀመሪያ ከታች ያሉትን ተዛማጅ አማራጮች ይመልከቱ / Check existing matches first.
              </p>
            )}
          </div>

          {/* Option list */}
          <ul
            id={`${id}-listbox`}
            role="listbox"
            className="flex-1 overflow-y-auto divide-y divide-parchment-border/50 sm:max-h-60"
          >
            {filteredOptions.length === 0 && (
              <li className="px-4 py-4 text-sm text-ink-muted">
                ምንም ተዛማጅ አማራጭ አልተገኘም / No matching option found.
              </li>
            )}

            {filteredOptions.slice(0, 160).map((opt, idx) => {
              const selected = value === opt && !isUnverified;
              const active = idx === activeIndex;
              return (
                <li key={opt} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onClick={() => selectExisting(opt)}
                    className={`flex min-h-[46px] w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm transition-colors sm:px-3 ${
                      selected
                        ? 'bg-maroon-tint font-medium text-maroon'
                        : active
                          ? 'bg-parchment text-ink'
                          : 'text-ink hover:bg-parchment/60'
                    }`}
                  >
                    <span className="break-words">{opt}</span>
                    {selected && (
                      <Check className="h-4 w-4 shrink-0 text-maroon" aria-hidden="true" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Sticky custom option footer */}
          {canAddCustom && (
            <div className="shrink-0 border-t border-parchment-border bg-parchment/60 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-2">
              <button
                type="button"
                onClick={addCustomValue}
                className="flex min-h-[46px] w-full items-center gap-2 rounded-md border border-dashed border-gold-dark bg-white px-3 py-2 text-left text-sm font-medium text-maroon transition-colors hover:bg-gold-soft/40"
              >
                <Plus className="h-4 w-4 shrink-0 text-gold-dark" aria-hidden="true" />
                <span className="min-w-0 break-words">
                  ሌላ / Add it: <strong>&ldquo;{normalizedQuery}&rdquo;</strong>
                  <span className="block text-xs font-normal text-ink-muted">
                    በዚህ አባል ላይ ብቻ ያልተረጋገጠ ሆኖ ይቀመጣል / Saved as unverified on this member only
                  </span>
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
