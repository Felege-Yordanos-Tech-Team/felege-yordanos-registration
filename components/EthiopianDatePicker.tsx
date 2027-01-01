'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import Kenat, { MonthGrid, toGC } from 'kenat';
import {
  ETHIOPIAN_MONTHS,
  formatEthiopianDate,
  isValidEthiopianDate,
} from '@/lib/ethiopian-calendar';
import type { EthiopianDate } from '@/lib/types';
import { inputBaseClass, inputErrorClass } from './FormField';

interface EthiopianDatePickerProps {
  id: string;
  value: EthiopianDate | null;
  onChange: (next: EthiopianDate | null) => void;
  minYear: number;
  maxYear: number;
  disabled?: boolean;
  error?: string;
}

export function EthiopianDatePicker({
  id,
  value,
  onChange,
  minYear,
  maxYear,
  disabled = false,
  error,
}: EthiopianDatePickerProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const todayEC = useMemo(() => {
    const k = new Kenat();
    return k.getEthiopian();
  }, []);

  const defaultYear = useMemo(() => {
    if (value?.year && value.year >= minYear && value.year <= maxYear) return value.year;
    if (todayEC.year >= minYear && todayEC.year <= maxYear) return todayEC.year;
    return maxYear;
  }, [value?.year, minYear, maxYear, todayEC.year]);

  const [viewYear, setViewYear] = useState<number>(defaultYear);
  const [viewMonth, setViewMonth] = useState<number>(value?.month || todayEC.month || 1);

  const years = useMemo(() => {
    const arr: number[] = [];
    for (let y = maxYear; y >= minYear; y -= 1) {
      arr.push(y);
    }
    return arr;
  }, [minYear, maxYear]);

  // Sync calendar view when opened
  const toggleOpen = () => {
    if (disabled) return;
    if (!open) {
      setViewYear(defaultYear);
      setViewMonth(value?.month && value.month >= 1 && value.month <= 13 ? value.month : todayEC.month || 1);
    }
    setOpen((prev) => !prev);
  };

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const grid = useMemo(() => {
    const safeYear = Math.min(maxYear, Math.max(minYear, viewYear));
    const safeMonth = Math.min(13, Math.max(1, viewMonth));
    return MonthGrid.create({
      year: safeYear,
      month: safeMonth,
      useGeez: false,
      weekdayLang: 'amharic',
    });
  }, [viewYear, viewMonth, minYear, maxYear]);

  const goPrevMonth = () => {
    if (viewMonth > 1) {
      setViewMonth(viewMonth - 1);
    } else if (viewYear > minYear) {
      setViewYear(viewYear - 1);
      setViewMonth(13);
    }
  };

  const goNextMonth = () => {
    if (viewMonth < 13) {
      setViewMonth(viewMonth + 1);
    } else if (viewYear < maxYear) {
      setViewYear(viewYear + 1);
      setViewMonth(1);
    }
  };

  const handleSelectDay = (dayNum: number) => {
    onChange({
      year: viewYear,
      month: viewMonth,
      day: dayNum,
    });
    setOpen(false);
  };

  const handleSelectToday = () => {
    const clampedYear = Math.min(maxYear, Math.max(minYear, todayEC.year));
    setViewYear(clampedYear);
    setViewMonth(todayEC.month);
    onChange({
      year: clampedYear,
      month: todayEC.month,
      day: todayEC.day,
    });
    setOpen(false);
  };

  const valid = isValidEthiopianDate(value);
  const gregorianIso = useMemo(() => {
    if (!valid || !value) return '';
    try {
      const g = toGC(value.year, value.month, value.day);
      return `${String(g.year).padStart(4, '0')}-${String(g.month).padStart(2, '0')}-${String(g.day).padStart(2, '0')}`;
    } catch {
      return '';
    }
  }, [valid, value]);

  const canSelectToday = todayEC.year >= minYear && todayEC.year <= maxYear;

  return (
    <div id={id} ref={containerRef} className="relative space-y-1.5">
      {/* Trigger button */}
      <div className="relative flex items-center">
        <button
          type="button"
          disabled={disabled}
          onClick={toggleOpen}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-describedby={error ? `${id}-error` : undefined}
          className={`${inputBaseClass} flex items-center justify-between gap-2 pr-10 text-left ${error ? inputErrorClass : ''}`}
        >
          <span className={`truncate ${valid ? 'font-medium text-ink' : 'text-ink-muted/70'}`}>
            {valid ? formatEthiopianDate(value) : 'ቀን ይምረጡ / Select E.C. date'}
          </span>
          <Calendar className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
        </button>

        {valid && !disabled && (
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label="ቀን አጽዳ / Clear date"
            className="absolute right-9 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-ink-muted hover:bg-parchment hover:text-ink"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Sub-label showing Gregorian conversion */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
        {valid && gregorianIso ? (
          <span className="tabular-nums">
            የፈረንጆች / Gregorian: {gregorianIso}
          </span>
        ) : (
          <span>የኢትዮጵያ ዘመን አቆጣጠር (Kenat E.C.)</span>
        )}
      </div>

      {/* Visual Kenat Calendar Popover */}
      {open && (
        <div
          role="dialog"
          aria-label="Kenat Ethiopian Calendar date picker"
          className="absolute left-0 top-full z-50 mt-1.5 w-full min-w-[290px] max-w-[360px] rounded-xl border border-parchment-rule bg-surface p-3.5 shadow-xl ring-1 ring-black/5"
        >
          {/* Month / Year Controls */}
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={goPrevMonth}
              disabled={viewYear <= minYear && viewMonth <= 1}
              aria-label="ያለፈው ወር / Previous month"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-parchment-border bg-white text-ink hover:bg-parchment disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <select
                aria-label="ወር / Month"
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="h-9 min-w-0 flex-1 rounded-lg border border-parchment-border bg-white px-2 text-xs font-semibold text-ink focus:border-brand focus:outline-none"
              >
                {ETHIOPIAN_MONTHS.map((m) => (
                  <option key={m.number} value={m.number}>
                    {m.nameAm}
                  </option>
                ))}
              </select>

              <select
                aria-label="ዓመት / Year"
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="h-9 w-22 shrink-0 rounded-lg border border-parchment-border bg-white px-2 text-xs font-semibold text-ink tabular-nums focus:border-brand focus:outline-none"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={goNextMonth}
              disabled={viewYear >= maxYear && viewMonth >= 13}
              aria-label="ቀጣይ ወር / Next month"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-parchment-border bg-white text-ink hover:bg-parchment disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="mt-3 grid grid-cols-7 gap-1 text-center">
            {grid.headers.map((header) => (
              <div
                key={header}
                className="py-1 text-[11px] font-semibold text-ink-muted"
              >
                {header}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="mt-1 grid grid-cols-7 gap-1">
            {grid.days.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-9" />;
              }
              const dayNum = Number(cell.ethiopian.day);
              const isSelected =
                valid &&
                value?.year === viewYear &&
                value?.month === viewMonth &&
                value?.day === dayNum;

              return (
                <button
                  key={`${viewYear}-${viewMonth}-${dayNum}`}
                  type="button"
                  onClick={() => handleSelectDay(dayNum)}
                  className={`flex h-9 flex-col items-center justify-center rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-brand text-white shadow-xs'
                      : cell.isToday
                        ? 'border border-gold bg-gold-soft/50 text-ink hover:bg-gold-soft'
                        : 'text-ink hover:bg-parchment-deep'
                  }`}
                >
                  <span>{dayNum}</span>
                </button>
              );
            })}
          </div>

          {/* Footer */}
          <div className="mt-3 flex items-center justify-between border-t border-parchment-border pt-2.5 text-xs">
            {canSelectToday ? (
              <button
                type="button"
                onClick={handleSelectToday}
                className="font-semibold text-brand hover:underline"
              >
                ዛሬ / Today
              </button>
            ) : (
              <span className="text-ink-muted">
                {ETHIOPIAN_MONTHS[viewMonth - 1]?.nameEn} {viewYear} E.C.
              </span>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md px-2.5 py-1 font-medium text-ink-muted hover:bg-parchment hover:text-ink"
            >
              ዝጋ / Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
