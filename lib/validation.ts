import { compareEthiopianDates, isValidEthiopianDate } from './ethiopian-calendar';
import { LOCATION_NODES } from './location-tree';
import { FIELD_LIMITS, SCHOOL_INFO, normalizeOptionText } from './reference-data';
import type {
  EducationEntry,
  GubaeContactEntry,
  ProfessionalEntry,
  RegistrationDraft,
  SpiritualEducationEntry,
  UpdateMemberInput,
} from './types';

export type FieldErrors = Record<string, string>;

function selectedLocationIncludesType(locationId: string | undefined, type: string): boolean {
  if (!locationId) return false;
  const byId = new Map(LOCATION_NODES.map((node) => [node[0], node]));
  const seen = new Set<string>();
  let current = byId.get(locationId);
  while (current && !seen.has(current[0])) {
    if (current[3] === type) return true;
    seen.add(current[0]);
    current = byId.get(current[4]);
  }
  return false;
}

/**
 * Strips spaces, hyphens, and parentheses for validation, keeping leading +.
 */
export function cleanPhoneInput(raw: string): string {
  return raw.trim().replace(/[\s\-()]/g, '');
}

/**
 * Validates Ethiopian phone formats:
 *  - +2519XXXXXXXX or +2517XXXXXXXX (13 chars)
 *  - 09XXXXXXXX or 07XXXXXXXX (10 chars)
 */
export function isValidEthiopianPhone(raw: string): boolean {
  if (raw.length > FIELD_LIMITS.phone) return false;
  const cleaned = cleanPhoneInput(raw);
  if (!cleaned) return false;
  return /^\+251[79]\d{8}$/.test(cleaned) || /^0[79]\d{8}$/.test(cleaned);
}

/**
 * Formats a phone number cleanly while preserving the user's chosen prefix (+251, 09, or 07).
 */
export function normalizePhoneForStorage(raw: string): string {
  return cleanPhoneInput(raw).slice(0, FIELD_LIMITS.phone);
}

/**
 * Restricts phone input to digits (and an optional leading '+'),
 * capped at 10 digits for local 09/07 numbers or 13 characters for +251 numbers.
 */
export function sanitizePhoneTyping(raw: string): string {
  const hasPlus = raw.trimStart().startsWith('+');
  const digits = raw.replace(/\D/g, '');
  const cleaned = hasPlus ? `+${digits}` : digits;
  const maxLen = cleaned.startsWith('+') ? 13 : 10;
  return cleaned.slice(0, maxLen);
}

export function isValidEmail(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true; // Optional in reference
  if (trimmed.length > FIELD_LIMITS.email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

function checkMaxLength(
  errors: FieldErrors,
  key: string,
  value: string,
  max: number,
  labelAm: string,
  labelEn: string
): void {
  if (normalizeOptionText(value).length > max) {
    errors[key] = `እባክዎ ${labelAm} ከ${max} ፊደላት አያስበልጡ / ${labelEn} must be ${max} characters or fewer.`;
  }
}

export function validateStep1Account(draft: RegistrationDraft): FieldErrors {
  const errors: FieldErrors = {};
  const name = normalizeOptionText(draft.account.name);
  const fatherName = normalizeOptionText(draft.account.fatherName);

  if (!name) {
    errors.name = 'እባክዎ ስምዎን ያስገቡ / Please enter your first name.';
  } else {
    checkMaxLength(errors, 'name', name, FIELD_LIMITS.name, 'ስም', 'First name');
  }

  if (!fatherName) {
    errors.fatherName = 'እባክዎ የአባት ስምዎን ያስገቡ / Please enter your father’s name.';
  } else {
    checkMaxLength(
      errors,
      'fatherName',
      fatherName,
      FIELD_LIMITS.name,
      'የአባት ስም',
      'Father’s name'
    );
  }

  if (draft.account.email.trim()) {
    if (draft.account.email.trim().length > FIELD_LIMITS.email) {
      errors.email = `እባክዎ ኢሜይል ከ${FIELD_LIMITS.email} ፊደላት አያስበልጡ / Email must be ${FIELD_LIMITS.email} characters or fewer.`;
    } else if (!isValidEmail(draft.account.email)) {
      errors.email = 'እባክዎ ትክክለኛ ኢሜይል ያስገቡ / Please enter a valid email address.';
    }
  }

  if (!draft.account.phone.trim()) {
    errors.phone = 'እባክዎ ስልክ ቁጥርዎን ያስገቡ / Please enter your phone number.';
  } else if (!isValidEthiopianPhone(draft.account.phone)) {
    errors.phone =
      'እባክዎ ትክክለኛ የኢትዮጵያ ስልክ ቁጥር ያስገቡ (+2519፣ +2517፣ 09 ወይም 07) / Enter a valid Ethiopian phone number.';
  }

  return errors;
}

export function validateStep2Personal(draft: RegistrationDraft): FieldErrors {
  const errors: FieldErrors = {};
  const p = draft.personal;

  if (!normalizeOptionText(p.grandfatherName)) {
    errors.grandfatherName =
      'እባክዎ የአያት ስምዎን ያስገቡ / Please enter your grandfather’s name.';
  } else {
    checkMaxLength(
      errors,
      'grandfatherName',
      p.grandfatherName,
      FIELD_LIMITS.name,
      'የአያት ስም',
      'Grandfather’s name'
    );
  }

  if (!normalizeOptionText(p.motherFullName)) {
    errors.motherFullName =
      'እባክዎ የእናትዎን ሙሉ ስም ያስገቡ / Please enter your mother’s full name.';
  } else {
    checkMaxLength(
      errors,
      'motherFullName',
      p.motherFullName,
      FIELD_LIMITS.motherFullName,
      'የእናት ሙሉ ስም',
      'Mother’s full name'
    );
  }

  checkMaxLength(
    errors,
    'baptismName',
    p.baptismName,
    FIELD_LIMITS.name,
    'የክርስትና ስም',
    'Baptism name'
  );
  checkMaxLength(
    errors,
    'baptismChurch',
    p.baptismChurch,
    FIELD_LIMITS.churchOrPerson,
    'ቤተክርስቲያን',
    'Baptism church'
  );
  checkMaxLength(
    errors,
    'confessorName',
    p.confessorName,
    FIELD_LIMITS.churchOrPerson,
    'የንስሐ አባት ስም',
    'Confessor father name'
  );
  checkMaxLength(
    errors,
    'emergencyName',
    p.emergencyName,
    FIELD_LIMITS.churchOrPerson,
    'የአደጋ ጊዜ ተጠሪ ስም',
    'Emergency contact name'
  );
  checkMaxLength(
    errors,
    'emergencyRelationship',
    p.emergencyRelationship,
    FIELD_LIMITS.addressShort,
    'ግንኙነት',
    'Relationship'
  );

  if (!isValidEthiopianDate(p.birthDate)) {
    errors.birthDate =
      'እባክዎ ትክክለኛ የትውልድ ቀን (ዓ.ም.) ይምረጡ / Please select a valid birth date (E.C.).';
  } else if (
    p.birthDate.year < SCHOOL_INFO.birthMinYearEC ||
    p.birthDate.year > SCHOOL_INFO.birthMaxYearEC
  ) {
    errors.birthDate = `የትውልድ ዓመት ከ${SCHOOL_INFO.birthMinYearEC} እስከ ${SCHOOL_INFO.birthMaxYearEC} ዓ.ም. መሆን አለበት / Birth year must be between ${SCHOOL_INFO.birthMinYearEC} and ${SCHOOL_INFO.birthMaxYearEC} E.C.`;
  }

  if (!isValidEthiopianDate(p.registrationDate)) {
    errors.registrationDate =
      'እባክዎ ትክክለኛ የአባልነት ምዝገባ ቀን (ዓ.ም.) ይምረጡ / Please select a valid registration date (E.C.).';
  } else if (
    p.registrationDate.year < SCHOOL_INFO.cohortStartEC ||
    p.registrationDate.year > SCHOOL_INFO.cohortEndEC
  ) {
    errors.registrationDate = `የምዝገባ ዓመት ከ${SCHOOL_INFO.cohortStartEC} እስከ ${SCHOOL_INFO.cohortEndEC} ዓ.ም. መሆን አለበት / Registration year must be between ${SCHOOL_INFO.cohortStartEC} and ${SCHOOL_INFO.cohortEndEC} E.C.`;
  }

  if (!p.gender) {
    errors.gender = 'እባክዎ ፆታ ይምረጡ / Please select gender.';
  }
  if (!p.maritalStatus) {
    errors.maritalStatus = 'እባክዎ የጋብቻ ሁኔታ ይምረጡ / Please select marital status.';
  }
  if (!p.registrationType) {
    errors.registrationType = 'እባክዎ የምዝገባ አይነት ይምረጡ / Please select registration type.';
  }
  if (!draft.membershipType) {
    errors.membershipType = 'Please select a membership type.';
  }
  if (p.confessorPhone.trim() && !isValidEthiopianPhone(p.confessorPhone)) {
    errors.confessorPhone =
      'እባክዎ ትክክለኛ የንስሐ አባት ስልክ ቁጥር ያስገቡ (+251፣ 09 ወይም 07) / Enter a valid Ethiopian phone number.';
  }
  if (p.emergencyPhone.trim() && !isValidEthiopianPhone(p.emergencyPhone)) {
    errors.emergencyPhone =
      'እባክዎ ትክክለኛ የአደጋ ጊዜ ተጠሪ ስልክ ያስገቡ (+251፣ 09 ወይም 07) / Enter a valid Ethiopian phone number.';
  }
  return errors;
}

export function validateStep3Address(draft: RegistrationDraft): FieldErrors {
  const errors: FieldErrors = {};
  if (!normalizeOptionText(draft.address.country)) {
    errors.country = 'እባክዎ ሀገር ያስገቡ / Please enter country.';
  } else {
    checkMaxLength(
      errors,
      'country',
      draft.address.country,
      FIELD_LIMITS.country,
      'ሀገር',
      'Country'
    );
  }
  if (draft.address.country.trim().toLowerCase() === 'ethiopia') {
    const countryId = LOCATION_NODES.find(([, name, , type]) => type === 'Country' && name === 'Ethiopia')?.[0] ?? '';
    const selectedArea = LOCATION_NODES.find(([, name, , type, parentId]) =>
      name === (draft.address.region ?? '') &&
      (type === 'Region' || (type === 'City Administration' && parentId === countryId)),
    );
    if (!selectedArea) {
      errors.region = 'Please select a region.';
    }
    if (selectedArea?.[3] !== 'City Administration' && !normalizeOptionText(draft.address.zone ?? '')) {
      errors.zone = 'Please select a zone or city administration.';
    }
  }
  const selectedCityAdministration = selectedLocationIncludesType(
    draft.address.locationId,
    'City Administration',
  );
  const cityRequired =
    draft.address.country.trim().toLowerCase() !== 'ethiopia' ||
    selectedCityAdministration ||
    Boolean(normalizeOptionText(draft.address.city));
  if (cityRequired && !normalizeOptionText(draft.address.city)) {
    errors.city = 'እባክዎ ከተማ ይምረጡ ወይም ያክሉ / Please select or add a city.';
  } else if (normalizeOptionText(draft.address.city)) {
    checkMaxLength(
      errors,
      'city',
      draft.address.city,
      FIELD_LIMITS.customOption,
      'ከተማ',
      'City'
    );
  }
  checkMaxLength(
    errors,
    'subCity',
    draft.address.subCity,
    FIELD_LIMITS.customOption,
    'ክፍለ ከተማ',
    'Sub city'
  );
  checkMaxLength(
    errors,
    'woreda',
    draft.address.woreda,
    FIELD_LIMITS.addressShort,
    'ወረዳ',
    'Woreda'
  );
  checkMaxLength(
    errors,
    'sefer',
    draft.address.sefer,
    FIELD_LIMITS.sefer,
    'ሰፈር',
    'Sefer'
  );
  checkMaxLength(
    errors,
    'houseNumber',
    draft.address.houseNumber,
    FIELD_LIMITS.addressShort,
    'የቤት ቁጥር',
    'House number'
  );

  if (
    draft.address.secondaryPhone.trim() &&
    !isValidEthiopianPhone(draft.address.secondaryPhone)
  ) {
    errors.secondaryPhone =
      'እባክዎ ትክክለኛ ተጨማሪ ስልክ ቁጥር ያስገቡ (+251፣ 09 ወይም 07) / Enter a valid Ethiopian phone number.';
  }
  return errors;
}

export function validateEducationEntry(entry: EducationEntry): FieldErrors {
  const errors: FieldErrors = {};
  if (!entry.level && !normalizeOptionText(entry.field) && !normalizeOptionText(entry.institution)) {
    errors.level =
      'እባክዎ ቢያንስ አንድ የትምህርት መረጃ ያስገቡ / Enter at least education level, field, or institution.';
  }
  checkMaxLength(
    errors,
    'field',
    entry.field,
    FIELD_LIMITS.customOption,
    'የትምህርት ዘርፍ',
    'Field of study'
  );
  checkMaxLength(
    errors,
    'institution',
    entry.institution,
    FIELD_LIMITS.customOption,
    'የትምህርት ተቋም',
    'Institution'
  );
  if (entry.startDate && !isValidEthiopianDate(entry.startDate)) {
    errors.startDate = 'እባክዎ ትክክለኛ የመጀመሪያ ቀን ይምረጡ / Select a valid start date.';
  }
  if (!entry.tillPresent && entry.endDate && !isValidEthiopianDate(entry.endDate)) {
    errors.endDate = 'እባክዎ ትክክለኛ የማጠናቀቂያ ቀን ይምረጡ / Select a valid end date.';
  }
  if (
    !entry.tillPresent &&
    entry.startDate &&
    entry.endDate &&
    isValidEthiopianDate(entry.startDate) &&
    isValidEthiopianDate(entry.endDate) &&
    compareEthiopianDates(entry.endDate, entry.startDate) < 0
  ) {
    errors.endDate =
      'የማጠናቀቂያ ቀን ከመጀመሪያ ቀን ሊቀድም አይችልም / End date cannot be earlier than start date.';
  }
  return errors;
}

export function validateSpiritualEntry(entry: SpiritualEducationEntry): FieldErrors {
  const errors: FieldErrors = {};
  if (
    !normalizeOptionText(entry.spiritualEducation) &&
    !normalizeOptionText(entry.place) &&
    !normalizeOptionText(entry.grantedBy)
  ) {
    errors.spiritualEducation =
      'እባክዎ ቢያንስ አንድ መንፈሳዊ መረጃ ያስገቡ / Enter at least one spiritual education detail.';
  }
  checkMaxLength(
    errors,
    'spiritualEducation',
    entry.spiritualEducation,
    FIELD_LIMITS.customOption,
    'መንፈሳዊ ትምህርት',
    'Spiritual education'
  );
  checkMaxLength(
    errors,
    'place',
    entry.place,
    FIELD_LIMITS.customOption,
    'አጥቢያ / ገዳም',
    'Parish / Monastery'
  );
  checkMaxLength(
    errors,
    'grantedBy',
    entry.grantedBy,
    FIELD_LIMITS.customOption,
    'መንፈሳዊ ማዕረጉን የሰጡት',
    'Granted by'
  );
  if (
    entry.startDate &&
    entry.endDate &&
    isValidEthiopianDate(entry.startDate) &&
    isValidEthiopianDate(entry.endDate) &&
    compareEthiopianDates(entry.endDate, entry.startDate) < 0
  ) {
    errors.endDate =
      'የማጠናቀቂያ ቀን ከመጀመሪያ ቀን ሊቀድም አይችልም / End date cannot be earlier than start date.';
  }
  return errors;
}

export function validateProfessionalEntry(entry: ProfessionalEntry): FieldErrors {
  const errors: FieldErrors = {};
  if (
    !normalizeOptionText(entry.occupation) &&
    !normalizeOptionText(entry.employer) &&
    !normalizeOptionText(entry.role)
  ) {
    errors.occupation =
      'እባክዎ ቢያንስ ሙያ፣ ቀጣሪ ወይም የሥራ ድርሻ ያስገቡ / Enter at least occupation, employer, or role.';
  }
  checkMaxLength(
    errors,
    'occupation',
    entry.occupation,
    FIELD_LIMITS.occupationOrRole,
    'ሙያ',
    'Occupation'
  );
  checkMaxLength(
    errors,
    'employer',
    entry.employer,
    FIELD_LIMITS.employer,
    'ቀጣሪ / ተቋም',
    'Employer'
  );
  checkMaxLength(
    errors,
    'role',
    entry.role,
    FIELD_LIMITS.occupationOrRole,
    'የሥራ ድርሻ',
    'Job role'
  );
  checkMaxLength(
    errors,
    'workLocation',
    entry.workLocation,
    FIELD_LIMITS.workLocation,
    'የሥራ ቦታ',
    'Work location'
  );
  if (
    !entry.currentlyWorking &&
    entry.startDate &&
    entry.endDate &&
    isValidEthiopianDate(entry.startDate) &&
    isValidEthiopianDate(entry.endDate) &&
    compareEthiopianDates(entry.endDate, entry.startDate) < 0
  ) {
    errors.endDate =
      'ያበቃበት ቀን ከጀመሩበት ቀን ሊቀድም አይችልም / End date cannot be earlier than start date.';
  }
  return errors;
}

export function validateGubaeContact(entry: GubaeContactEntry): FieldErrors {
  const errors: FieldErrors = {};
  if (!normalizeOptionText(entry.name)) {
    errors.name = 'እባክዎ ስም ያስገቡ / Please enter a name.';
  } else {
    checkMaxLength(errors, 'name', entry.name, FIELD_LIMITS.name, 'ስም', 'Name');
  }
  if (!entry.phone.trim()) {
    errors.phone = 'እባክዎ ስልክ ቁጥር ያስገቡ / Please enter a phone number.';
  } else if (!isValidEthiopianPhone(entry.phone)) {
    errors.phone =
      'እባክዎ ትክክለኛ የኢትዮጵያ ስልክ ቁጥር ያስገቡ (+251፣ 09 ወይም 07) / Enter a valid Ethiopian phone number.';
  }
  return errors;
}

export function validateStep7Gubae(draft: RegistrationDraft): FieldErrors {
  const errors: FieldErrors = {};
  if (!draft.gubae.willAttend) {
    errors.willAttend = 'እባክዎ በጉባኤው መሳተፍዎን ይምረጡ / Please select whether you will attend.';
  }
  if (
    !Number.isInteger(draft.gubae.familyMembersCount) ||
    draft.gubae.familyMembersCount < 0 ||
    draft.gubae.familyMembersCount > FIELD_LIMITS.familyMembersMax
  ) {
    errors.familyMembersCount = `እባክዎ ትክክለኛ ቁጥር (0–${FIELD_LIMITS.familyMembersMax}) ያስገቡ / Enter a valid count (0–${FIELD_LIMITS.familyMembersMax}).`;
  }
  if (draft.gubae.willAttend === 'no' && draft.gubae.familyMembersCount !== 0) {
    errors.familyMembersCount = 'Family members must be 0 when attendance is No.';
  }
  return errors;
}

/**
 * Validates the scalar member fields that staff may edit without allowing the
 * edit flow to touch admin-only, file, or verification metadata.
 */
export function validateEditableMember(input: UpdateMemberInput): FieldErrors {
  const draft: RegistrationDraft = {
    id: input.id,
    currentStep: 1,
    account: input.account,
    membershipType: 'existing',
    personal: {
      ...input.personal,
      photo: null,
      formFile: null,
    },
    address: {
      ...input.address,
      locationId: '',
      cityUnverified: false,
      subCityUnverified: false,
    },
    education: [],
    spiritual: [],
    professional: [],
    gubae: {
      ...input.gubae,
      formerContacts: [],
    },
    consentAccepted: true,
    updatedAt: new Date().toISOString(),
  };

  const errors = {
    ...validateStep1Account(draft),
    ...validateStep2Personal(draft),
    ...validateStep3Address(draft),
    ...validateStep7Gubae(draft),
  };

  if (!['yes', 'no', 'not_sure'].includes(draft.gubae.willAttend)) {
    errors.willAttend = 'Please select a valid Gubae attendance option.';
  }

  return errors;
}

export function validateAllForSubmit(draft: RegistrationDraft): {
  stepErrors: Record<number, FieldErrors>;
  isValid: boolean;
} {
  const stepErrors: Record<number, FieldErrors> = {
    1: validateStep1Account(draft),
    2: validateStep2Personal(draft),
    3: validateStep3Address(draft),
    7: validateStep7Gubae(draft),
  };

  if (!draft.consentAccepted) {
    stepErrors[8] = {
      consent:
        'እባክዎ ከማስረከብዎ በፊት የስምምነት ሳጥኑን ይምረጡ / Please accept the consent declaration before submitting.',
    };
  }

  const isValid = Object.values(stepErrors).every((errs) => Object.keys(errs).length === 0);
  return { stepErrors, isValid };
}
