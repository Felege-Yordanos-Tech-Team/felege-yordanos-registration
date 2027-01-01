import type { EthiopianDate } from './types';

export interface EthiopianMonthMeta {
  number: number;
  nameAm: string;
  nameEn: string;
  days: number;
}

export const ETHIOPIAN_MONTHS: readonly EthiopianMonthMeta[] = [
  { number: 1, nameAm: 'መስከረም', nameEn: 'Meskerem', days: 30 },
  { number: 2, nameAm: 'ጥቅምት', nameEn: 'Tikimt', days: 30 },
  { number: 3, nameAm: 'ኅዳር', nameEn: 'Hidar', days: 30 },
  { number: 4, nameAm: 'ታኅሣሥ', nameEn: 'Tahsas', days: 30 },
  { number: 5, nameAm: 'ጥር', nameEn: 'Tir', days: 30 },
  { number: 6, nameAm: 'የካቲት', nameEn: 'Yekatit', days: 30 },
  { number: 7, nameAm: 'መጋቢት', nameEn: 'Megabit', days: 30 },
  { number: 8, nameAm: 'ሚያዝያ', nameEn: 'Miyazya', days: 30 },
  { number: 9, nameAm: 'ግንቦት', nameEn: 'Ginbot', days: 30 },
  { number: 10, nameAm: 'ሰኔ', nameEn: 'Sene', days: 30 },
  { number: 11, nameAm: 'ሐምሌ', nameEn: 'Hamle', days: 30 },
  { number: 12, nameAm: 'ነሐሴ', nameEn: 'Nehase', days: 30 },
  { number: 13, nameAm: 'ጳጉሜ', nameEn: 'Pagume', days: 5 },
] as const;

/**
 * In the Ethiopian calendar, a year is a leap year when (year % 4 === 3),
 * giving ጳጉሜ (month 13) 6 days instead of 5 (e.g., 1923, 2011, 2015, 2019 E.C.).
 */
export function isEthiopianLeapYear(ethYear: number): boolean {
  return ((ethYear % 4) + 4) % 4 === 3;
}

export function getDaysInEthiopianMonth(ethYear: number, ethMonth: number): number {
  if (ethMonth < 1 || ethMonth > 13) return 0;
  if (ethMonth === 13) return isEthiopianLeapYear(ethYear) ? 6 : 5;
  return 30;
}

export function isValidEthiopianDate(date: EthiopianDate | null | undefined): date is EthiopianDate {
  if (!date) return false;
  if (!Number.isInteger(date.year) || !Number.isInteger(date.month) || !Number.isInteger(date.day)) {
    return false;
  }
  if (date.year < 1900 || date.year > 2100) return false;
  if (date.month < 1 || date.month > 13) return false;
  const maxDay = getDaysInEthiopianMonth(date.year, date.month);
  return date.day >= 1 && date.day <= maxDay;
}

/**
 * Julian Day Number epoch for 1 Meskerem 1 E.C.
 * Standard astronomical offset: 1723856
 */
const ETHIOPIC_EPOCH_JDN = 1723856;

export function ethiopianToJdn(date: EthiopianDate): number {
  return (
    ETHIOPIC_EPOCH_JDN +
    365 +
    365 * (date.year - 1) +
    Math.floor(date.year / 4) +
    30 * (date.month - 1) +
    (date.day - 1)
  );
}

function jdnToGregorian(jdn: number): { year: number; month: number; day: number } {
  const r = ((jdn + 68569) | 0);
  const n = Math.floor((4 * r) / 146097);
  const r2 = r - Math.floor((146097 * n + 3) / 4);
  const i = Math.floor((4000 * (r2 + 1)) / 1461001);
  const r3 = r2 - Math.floor((1461 * i) / 4) + 31;
  const j = Math.floor((80 * r3) / 2447);
  const day = r3 - Math.floor((2447 * j) / 80);
  const l = Math.floor(j / 11);
  const month = j + 2 - 12 * l;
  const year = 100 * (n - 49) + i + l;
  return { year, month, day };
}

function gregorianToJdn(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

export function ethiopianToIsoGregorian(date: EthiopianDate | null | undefined): string {
  if (!isValidEthiopianDate(date)) return '';
  const jdn = ethiopianToJdn(date);
  const g = jdnToGregorian(jdn);
  const yyyy = String(g.year).padStart(4, '0');
  const mm = String(g.month).padStart(2, '0');
  const dd = String(g.day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function gregorianToEthiopian(year: number, month: number, day: number): EthiopianDate {
  const jdn = gregorianToJdn(year, month, day);
  const r = (((jdn - ETHIOPIC_EPOCH_JDN) % 1461) + 1461) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const ethYear =
    4 * Math.floor((jdn - ETHIOPIC_EPOCH_JDN) / 1461) +
    Math.floor(r / 365) -
    Math.floor(r / 1460);
  const ethMonth = Math.floor(n / 30) + 1;
  const ethDay = (n % 30) + 1;
  return { year: ethYear, month: ethMonth, day: ethDay };
}

export function getTodayEthiopian(): EthiopianDate {
  const now = new Date();
  return gregorianToEthiopian(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function formatEthiopianDate(
  date: EthiopianDate | null | undefined,
  options?: { includeEnglish?: boolean; includeGregorian?: boolean }
): string {
  if (!date || !isValidEthiopianDate(date)) return '';
  const monthMeta = ETHIOPIAN_MONTHS[date.month - 1];
  const base = `${monthMeta.nameAm} ${date.day}፣ ${date.year} ዓ.ም.`;
  if (options?.includeEnglish && options?.includeGregorian) {
    return `${base} (${monthMeta.nameEn} ${date.day}, ${date.year} E.C. · ${ethiopianToIsoGregorian(date)})`;
  }
  if (options?.includeEnglish) {
    return `${base} (${monthMeta.nameEn} ${date.day}, ${date.year} E.C.)`;
  }
  return base;
}

export function compareEthiopianDates(a: EthiopianDate, b: EthiopianDate): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}
