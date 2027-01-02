import { ethiopianToIsoGregorian } from '@/lib/ethiopian-calendar';
import type { EthiopianDate, RegistrationDraft } from '@/lib/types';

function datePayload(prefix: string, value: EthiopianDate | null, ecSegment = ''): Record<string, number | string> {
  const sep = ecSegment ? `${ecSegment}_` : '';
  if (!value) {
    return {
      [`${prefix}_${sep}year`]: '',
      [`${prefix}_${sep}month`]: '',
      [`${prefix}_${sep}day`]: '',
      [`${prefix}_date_gregorian`]: '',
    };
  }
  return {
    [`${prefix}_${sep}year`]: value.year,
    [`${prefix}_${sep}month`]: value.month,
    [`${prefix}_${sep}day`]: value.day,
    [`${prefix}_date_gregorian`]: ethiopianToIsoGregorian(value),
  };
}

function entryDates(startDate: EthiopianDate | null, endDate: EthiopianDate | null) {
  return {
    ...datePayload('start', startDate),
    ...datePayload('end', endDate),
  };
}

function normalizeCustomOption(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}

function addCustomOption(
  options: Array<Record<string, string>>,
  field: string,
  rawValue: string,
  unverified: boolean,
) {
  const normalizedValue = normalizeCustomOption(rawValue);
  if (!unverified || !normalizedValue) return;
  options.push({ field, raw_value: rawValue.trim(), normalized_value: normalizedValue });
}

export function toRegistrationPayload(draft: RegistrationDraft, consentAcceptedAt: string) {
  const customOptions: Array<Record<string, string>> = [];
  addCustomOption(customOptions, 'city', draft.address.city, draft.address.cityUnverified);
  addCustomOption(customOptions, 'subCity', draft.address.subCity, draft.address.subCityUnverified);
  for (const entry of draft.education) {
    addCustomOption(customOptions, 'educationField', entry.field, entry.fieldUnverified);
    addCustomOption(customOptions, 'educationInstitution', entry.institution, entry.institutionUnverified);
  }
  for (const entry of draft.spiritual) {
    addCustomOption(customOptions, 'spiritualEducation', entry.spiritualEducation, entry.spiritualEducationUnverified);
    addCustomOption(customOptions, 'spiritualPlace', entry.place, entry.placeUnverified);
    addCustomOption(customOptions, 'spiritualTeacher', entry.grantedBy, entry.grantedByUnverified);
  }

  const contacts = [
    draft.personal.confessorPhone.trim()
      ? {
        contact_type: 'confessor',
        name: draft.personal.confessorName,
        relationship: 'Confessor',
        phone: draft.personal.confessorPhone,
        sort_order: 0,
      }
      : null,
    draft.personal.emergencyPhone.trim()
      ? {
        contact_type: 'emergency',
        name: draft.personal.emergencyName,
        relationship: draft.personal.emergencyRelationship,
        phone: draft.personal.emergencyPhone,
        sort_order: 0,
      }
      : null,
    ...draft.gubae.formerContacts
      .filter((contact) => Boolean(contact.phone.trim()))
      .map((contact, index) => ({
        contact_type: 'gubae_former_member',
        name: contact.name,
        relationship: 'Former Gubae member',
        phone: contact.phone,
        sort_order: index,
      })),
  ].filter(Boolean);

  return {
    submission_id: draft.id,
    first_name: draft.account.name,
    father_name: draft.account.fatherName,
    membership_type: draft.membershipType,
    email: draft.account.email,
    phone: draft.account.phone,
    grandfather_name: draft.personal.grandfatherName,
    rank: draft.personal.rank,
    mother_full_name: draft.personal.motherFullName,
    ...datePayload('birth', draft.personal.birthDate, 'ec'),
    baptism_name: draft.personal.baptismName,
    baptism_church: draft.personal.baptismChurch,
    ...datePayload('registration', draft.personal.registrationDate, 'ec'),
    gender: draft.personal.gender,
    marital_status: draft.personal.maritalStatus,
    registration_type: draft.personal.registrationType,
    consent_accepted_at: consentAcceptedAt,
    consent_version: 'v1',
    country: draft.address.country,
    city: draft.address.city,
    city_unverified: draft.address.cityUnverified,
    sub_city: draft.address.subCity,
    sub_city_unverified: draft.address.subCityUnverified,
    woreda: draft.address.woreda,
    sefer: draft.address.sefer,
    house_number: draft.address.houseNumber,
    secondary_phone: draft.address.secondaryPhone,
    education: draft.education.map((entry, index) => ({
      level: entry.level,
      field: entry.field,
      field_unverified: entry.fieldUnverified,
      institution: entry.institution,
      institution_unverified: entry.institutionUnverified,
      ...entryDates(entry.startDate, entry.tillPresent ? null : entry.endDate),
      sort_order: index,
      till_present: entry.tillPresent,
    })),
    spiritual_education: draft.spiritual.map((entry, index) => ({
      spiritual_education: entry.spiritualEducation,
      spiritual_education_unverified: entry.spiritualEducationUnverified,
      place: entry.place,
      place_unverified: entry.placeUnverified,
      granted_by: entry.grantedBy,
      granted_by_unverified: entry.grantedByUnverified,
      ...entryDates(entry.startDate, entry.endDate),
      sort_order: index,
    })),
    professional: draft.professional.map((entry, index) => ({
      occupation: entry.occupation,
      employer: entry.employer,
      role: entry.role,
      work_location: entry.workLocation,
      ...entryDates(entry.startDate, entry.currentlyWorking ? null : entry.endDate),
      currently_working: entry.currentlyWorking,
      sort_order: index,
    })),
    contacts,
    will_attend: draft.gubae.willAttend,
    family_members_count: draft.gubae.familyMembersCount,
    custom_options: customOptions,
  };
}
