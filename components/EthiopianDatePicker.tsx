'use client';

import { useEffect, useMemo, useState } from 'react';
import { Calendar, X } from 'lucide-react';
import {
  ETHIOPIAN_MONTHS,
  ethiopianToIsoGregorian,
  formatEthiopianDate,
  getDaysInEthiopianMonth,
  isEthiopianLeapYear,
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
  const [mobileOpen, setMobileOpen] = useState(false);

  const years = useMemo(() => {
    const arr: number[] = [];
    for (let y = maxYear; y >= minYear; y -= 1) {
      arr.push(y);
    }
    return arr;
  }, [minYear, maxYear]);

  const currentYear = value?.year ?? 0;
  const currentMonth = value?.month ?? 0;
  const currentDay = value?.day ?? 0;

  const [draftYear, setDraftYear] = useState<number>(currentYear || maxYear);
  const [draftMonth, setDraftMonth] = useState<number>(currentMonth || 1);
  const [draftDay, setDraftDay] = useState<number>(currentDay || 1);

  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  const openMobileSheet = () => {
    setDraftYear(currentYear || maxYear);
    setDraftMonth(currentMonth || 1);
    setDraftDay(currentDay || 1);
    setMobileOpen(true);
  };

  const maxDay =
    currentYear && currentMonth
      ? getDaysInEthiopianMonth(currentYear, currentMonth)
      : currentMonth === 13
        ? 6
        : 30;

  const days = useMemo(() => {
    const arr: number[] = [];
    for (let d = 1; d <= maxDay; d += 1) arr.push(d);
    return arr;
  }, [maxDay]);

  const draftMaxDay = getDaysInEthiopianMonth(draftYear, draftMonth);
  const draftDays = useMemo(() => {
    const arr: number[] = [];
    for (let d = 1; d <= draftMaxDay; d += 1) arr.push(d);
    return arr;
  }, [draftMaxDay]);

  const handlePartChange = (part: 'year' | 'month' | 'day', rawVal: string) => {
    const num = Number(rawVal);
    if (!rawVal || Number.isNaN(num)) {
      if (part === 'year') {
        onChange(null);
      } else {
        onChange({
          year: currentYear,
          month: part === 'month' ? 0 : currentMonth,
          day: part === 'day' ? 0 : currentDay,
        });
      }
      return;
    }

    const nextYear = part === 'year' ? num : currentYear;
    const nextMonth = part === 'month' ? num : currentMonth;
    let nextDay = part === 'day' ? num : currentDay;

    if (nextYear && nextMonth && nextDay) {
      const limit = getDaysInEthiopianMonth(nextYear, nextMonth);
      if (nextDay > limit) nextDay = limit;
    }

    onChange({
      year: nextYear,
      month: nextMonth,
      day: nextDay,
    });
  };

  const applyMobileSelection = () => {
    const clampedDay = Math.min(draftDay, draftMaxDay);
    onChange({ year: draftYear, month: draftMonth, day: clampedDay });
    setMobileOpen(false);
  };

  const valid = isValidEthiopianDate(value);
  const showLeapHint = currentMonth === 13 && currentYear >= minYear;
  const leap = currentYear ? isEthiopianLeapYear(currentYear) : false;

  return (
    <div id={id} className="space-y-1.5">
      {/* Mobile trigger -> opens full-screen Ethiopian Calendar sheet */}
      <div className="sm:hidden">
        <button
          type="button"
          disabled={disabled}
          onClick={openMobileSheet}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`${inputBaseClass} flex items-center justify-between gap-2 text-left ${error ? inputErrorClass : ''}`}
        >
          <span className={`truncate ${valid ? 'text-ink' : 'text-ink-muted/70'}`}>
            {valid ? formatEthiopianDate(value) : 'ቀን ይምረጡ (ዓ.ም.) / Select E.C. date'}
          </span>
          <Calendar className="h-5 w-5 shrink-0 text-maroon" aria-hidden="true" />
        </button>
      </div>

      {/* Tablet / Desktop 3-column inline picker */}
      <div className="hidden grid-cols-3 gap-2 sm:grid">
        <select
          aria-label="ዓመት (E.C. Year)"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          disabled={disabled}
          value={currentYear || ''}
          onChange={(e) => handlePartChange('year', e.target.value)}
          className={`${inputBaseClass} tabular-nums ${error ? inputErrorClass : ''}`}
        >
          <option value="">ዓመት / Year</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y} ዓ.ም.
            </option>
          ))}
        </select>

        <select
          aria-label="ወር (Month)"
          aria-invalid={Boolean(error)}
          disabled={disabled}
          value={currentMonth || ''}
          onChange={(e) => handlePartChange('month', e.target.value)}
          className={`${inputBaseClass} ${error ? inputErrorClass : ''}`}
        >
          <option value="">ወር / Month</option>
          {ETHIOPIAN_MONTHS.map((m) => (
            <option key={m.number} value={m.number}>
              {m.nameAm} ({m.nameEn})
            </option>
          ))}
        </select>

        <select
          aria-label="ቀን (Day)"
          aria-invalid={Boolean(error)}
          disabled={disabled}
          value={currentDay || ''}
          onChange={(e) => handlePartChange('day', e.target.value)}
          className={`${inputBaseClass} tabular-nums ${error ? inputErrorClass : ''}`}
        >
          <option value="">ቀን / Day</option>
          {days.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
        {valid ? (
          <span className="tabular-nums">
            የፈረንጆች / Gregorian: {ethiopianToIsoGregorian(value)}
          </span>
        ) : (
          <span>የኢትዮጵያ ዘመን አቆጣጠር (E.C.)</span>
        )}
        {showLeapHint && (
          <span className="text-gold-dark">
            {leap ? 'ጳጉሜ 6 ቀናት (Leap year)' : 'ጳጉሜ 5 ቀናት'}
          </span>
        )}
      </div>

      {/* Full-screen mobile Ethiopian Calendar dialog */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ethiopian Calendar date picker"
          className="fixed inset-0 z-50 flex h-[100dvh] flex-col bg-white sm:hidden"
        >
          <div className="flex shrink-0 items-center justify-between border-b border-parchment-border px-4 py-3">
            <div>
              <h3 className="text-base font-bold text-maroon">የኢትዮጵያ ካላንደር</h3>
              <p className="text-xs text-ink-muted tabular-nums">
                {ETHIOPIAN_MONTHS[draftMonth - 1]?.nameAm} {Math.min(draftDay, draftMaxDay)}፣ {draftYear} ዓ.ም.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="ዝጋ / Close"
              className="flex h-11 w-11 items-center justify-center rounded-md text-ink-muted hover:bg-parchment"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
            <div>
              <label htmlFor={`${id}-mobile-year`} className="mb-1.5 block text-sm font-semibold text-ink">
                ዓመት / Year (E.C.)
              </label>
              <select
                id={`${id}-mobile-year`}
                value={draftYear}
                onChange={(e) => {
                  const nextY = Number(e.target.value);
                  setDraftYear(nextY);
                  const limit = getDaysInEthiopianMonth(nextY, draftMonth);
                  if (draftDay > limit) setDraftDay(limit);
                }}
                className={`${inputBaseClass} tabular-nums`}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y} ዓ.ም.
                  </option>
                ))}
              </select>
            </div>

            <div>
              <p className="mb-2 text-sm font-semibold text-ink">ወር / Month</p>
              <div className="grid grid-cols-2 gap-2">
                {ETHIOPIAN_MONTHS.map((m) => {
                  const active = draftMonth === m.number;
                  return (
                    <button
                      key={m.number}
                      type="button"
                      onClick={() => {
                        setDraftMonth(m.number);
                        const limit = getDaysInEthiopianMonth(draftYear, m.number);
                        if (draftDay > limit) setDraftDay(limit);
                      }}
                      className={`min-h-[44px] rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                        active
                          ? 'border-maroon bg-maroon font-semibold text-white'
                          : 'border-parchment-rule bg-white text-ink hover:bg-parchment'
                      }`}
                    >
                      <span>{m.nameAm}</span>
                      <span className={`ml-1.5 text-xs ${active ? 'text-parchment/90' : 'text-ink-muted'}`}>
                        {m.nameEn}
                      </span>
                    </button>
                  );
                })}
              </div>
              {draftMonth === 13 && (
                <p className="mt-2 text-xs text-gold-dark">
                  {isEthiopianLeapYear(draftYear)
                    ? `${draftYear} ዓ.ም. የዘመን መለወጫ ነው — ጳጉሜ 6 ቀናት አላት።`
                    : `${draftYear} ዓ.ም. — ጳጉሜ 5 ቀናት አላት።`}
                </p>
              )}
            </div>

            <div>
              <p className="mb-2 text-sm font-semibold text-ink">ቀን / Day</p>
              <div className="grid grid-cols-5 gap-2">
                {draftDays.map((d) => {
                  const active = Math.min(draftDay, draftMaxDay) === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDraftDay(d)}
                      className={`flex min-h-[44px] items-center justify-center rounded-md border text-base font-medium tabular-nums transition-colors ${
                        active
                          ? 'border-maroon bg-maroon font-bold text-white'
                          : 'border-parchment-rule bg-white text-ink hover:bg-parchment'
                      }`}
                    >
                      {d}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 border-t border-parchment-border bg-parchment/50 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setMobileOpen(false);
              }}
              className="min-h-[46px] rounded-md border border-parchment-rule bg-white px-4 text-sm font-medium text-ink"
            >
              አጽዳ / Clear
            </button>
            <button
              type="button"
              onClick={applyMobileSelection}
              className="min-h-[46px] flex-1 rounded-md bg-maroon px-4 text-sm font-semibold text-white"
            >
              ቀኑን ምረጥ / Select Date
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
