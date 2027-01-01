import rawOptions from './reference-options.json';

export const SCHOOL_INFO = {
  officialNameAm:
    'የቦሌ ደብረ ሳሌም መድኃኔዓለም መጥምቁ ቅዱስ ዮሐንስ ወአቡነ አረጋዊ ካቴድራል ፈለገ ዮርዳኖስ ሰንበት ትምህርት ቤት',
  shortNameAm: 'ፈለገ ዮርዳኖስ ሰንበት ትምህርት ቤት',
  shortNameEn: 'Felege Yordanos Sunday School',
  churchAffiliationEn:
    'Bole Debre Salem Medhanealem, St. John the Baptist & Abune Aregawi Cathedral — EOTC',
  cohortStartEC: 1972,
  cohortEndEC: 2019,
  birthMinYearEC: 1920,
  birthMaxYearEC: 2019,
  maxFormFileSizeBytes: 10 * 1024 * 1024, // 10 MB
} as const;

export const REFERENCE_OPTIONS = {
  rank: rawOptions['rank'] as string[],
  gender: rawOptions['gender'] as string[],
  maritalStatus: rawOptions['marital-status'] as string[],
  membershipType: rawOptions['membership-type'] as string[],
  status: rawOptions['status'] as string[],
  registrationType: rawOptions['registration-type'] as string[],
  city: rawOptions['city'] as string[],
  subCity: rawOptions['sub-city'] as string[], // Intentionally empty — reference file has 0 options
  educationLevel: rawOptions['education-level'] as string[],
  educationField: rawOptions['education-field'] as string[], // 117 exact options
  educationInstitution: rawOptions['education-institution'] as string[], // 152 exact options
  spiritualEducation: rawOptions['spiritual-education'] as string[],
  spiritualPlace: rawOptions['spiritual-place'] as string[],
  spiritualTeacher: rawOptions['spiritual-teacher'] as string[],
} as const;

export const GUBAE_ATTENDANCE_OPTIONS = [
  { value: 'yes', labelAm: 'አዎ', labelEn: 'Yes' },
  { value: 'no', labelAm: 'አይ', labelEn: 'No' },
  { value: 'not_sure', labelAm: 'እርግጠኛ አይደለሁም', labelEn: 'Not sure' },
] as const;

/**
 * The ONLY 7 fields allowed to accept member-submitted "ሌላ / Add it" custom values.
 * Gender, marital status, membership type, and status stay strictly fixed.
 */
export type CustomOptionFieldKey =
  | 'educationField'
  | 'educationInstitution'
  | 'spiritualEducation'
  | 'spiritualPlace'
  | 'spiritualTeacher'
  | 'city'
  | 'subCity';

export const CUSTOM_OPTION_FIELD_META: Record<
  CustomOptionFieldKey,
  { labelAm: string; labelEn: string }
> = {
  educationField: { labelAm: 'የትምህርት ዘርፍ', labelEn: 'Field of study' },
  educationInstitution: { labelAm: 'የትምህርት ተቋም', labelEn: 'Institution' },
  spiritualEducation: { labelAm: 'መንፈሳዊ ትምህርት', labelEn: 'Spiritual education' },
  spiritualPlace: {
    labelAm: 'መንፈሳዊ ትምህርት የተማሩበት አጥቢያ / ገዳም',
    labelEn: 'Parish / Monastery',
  },
  spiritualTeacher: {
    labelAm: 'መንፈሳዊ ማዕረጉን የሰጡት',
    labelEn: 'Granted by',
  },
  city: { labelAm: 'ከተማ', labelEn: 'City' },
  subCity: { labelAm: 'ክፍለ ከተማ', labelEn: 'Sub city' },
};

export const WIZARD_STEPS = [
  { number: 1, key: 'account', labelAm: 'መለያ', labelEn: 'Account' },
  { number: 2, key: 'personal', labelAm: 'የግል መረጃ', labelEn: 'Personal' },
  { number: 3, key: 'address', labelAm: 'አድራሻ', labelEn: 'Address' },
  { number: 4, key: 'education', labelAm: 'ትምህርት', labelEn: 'Education' },
  { number: 5, key: 'spiritual', labelAm: 'መንፈሳዊ ትምህርት', labelEn: 'Spiritual' },
  { number: 6, key: 'professional', labelAm: 'ሥራ', labelEn: 'Professional' },
  { number: 7, key: 'gubae', labelAm: 'ጉባኤ', labelEn: 'Gubae' },
  { number: 8, key: 'review', labelAm: 'ማረጋገጫ', labelEn: 'Review' },
] as const;

export const FIELD_LIMITS = {
  name: 80,
  motherFullName: 120,
  email: 160,
  phone: 24,
  churchOrPerson: 120,
  country: 80,
  addressShort: 40,
  sefer: 80,
  customOption: 120,
  occupationOrRole: 120,
  employer: 120,
  workLocation: 120,
  documentNumber: 40,
  reviewNote: 200,
  familyMembersMax: 50,
} as const;

/**
 * Removes ONLY invisible ASCII control characters (U+0000–U+001F, U+007F)
 * and Unicode bidi override/isolate controls (U+202A–U+202E, U+2066–U+2069),
 * then trims and collapses repeated whitespace.
 * All printable Unicode characters — including ALL Amharic/Ge'ez Fidel letters,
 * Ethiopic numerals, and Ethiopic punctuation (። ፣ ፤ ፡) — are preserved verbatim.
 */
export function stripUnsafeControls(value: string): string {
  return value.replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '');
}

export function normalizeOptionText(value: string): string {
  return stripUnsafeControls(value).trim().replace(/\s+/g, ' ');
}

function normalizeForCompare(value: string): string {
  return normalizeOptionText(value).toLowerCase();
}

/**
 * Simple match suggester that surfaces existing reference options first
 * before allowing a member to add an unverified custom entry.
 */
export function findSuggestedMatches(
  query: string,
  options: readonly string[],
  limit = 6
): string[] {
  const cleaned = normalizeForCompare(query);
  if (!cleaned) return options.slice(0, limit);

  const tokens = cleaned.split(' ').filter(Boolean);
  const scored: Array<{ option: string; score: number }> = [];

  for (const option of options) {
    const norm = normalizeForCompare(option);
    if (norm === cleaned) {
      scored.push({ option, score: 100 });
    } else if (norm.startsWith(cleaned)) {
      scored.push({ option, score: 85 });
    } else if (norm.includes(cleaned)) {
      scored.push({ option, score: 70 });
    } else {
      let tokenHits = 0;
      for (const token of tokens) {
        if (norm.includes(token)) tokenHits += 1;
      }
      if (tokenHits > 0) {
        scored.push({ option, score: (tokenHits / tokens.length) * 50 });
      }
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.option.localeCompare(b.option))
    .slice(0, limit)
    .map((s) => s.option);
}

export function isExactReferenceMatch(value: string, options: readonly string[]): boolean {
  const norm = normalizeForCompare(value);
  return options.some((opt) => normalizeForCompare(opt) === norm);
}
