import {
  FIELD_LIMITS,
  normalizeOptionText,
  type CustomOptionFieldKey,
} from './reference-data';
import type {
  AdminStats,
  CustomOptionRecord,
  MemberFilter,
  MemberPageResult,
  MemberRecord,
  MemberRepository,
  RegistrationDraft,
  ResolveCustomOptionInput,
  UpdateMemberInput,
  UpdateAdminFieldsInput,
} from './types';
import { normalizePhoneForStorage, validateEditableMember } from './validation';

const DRAFT_STORAGE_KEY = 'felege_yordanos_reg_draft_v1';
const MEMBERS_STORAGE_KEY = 'felege_yordanos_mock_members_v1';
const APPROVED_OPTIONS_STORAGE_KEY = 'felege_yordanos_approved_custom_opts_v1';

export function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createEmptyDraft(): RegistrationDraft {
  return {
    id: createUuid(),
    currentStep: 1,
    account: {
      name: '',
      fatherName: '',
      email: '',
      phone: '',
    },
    personal: {
      photo: null,
      grandfatherName: '',
      rank: '',
      motherFullName: '',
      birthDate: null,
      baptismName: '',
      baptismChurch: '',
      registrationDate: null,
      gender: '',
      maritalStatus: '',
      registrationType: '',
      formFile: null,
      confessorName: '',
      confessorPhone: '',
      emergencyName: '',
      emergencyRelationship: '',
      emergencyPhone: '',
    },
    address: {
      country: 'Ethiopia',
      locationId: '',
      region: '',
      zone: '',
      city: '',
      cityUnverified: false,
      subCity: '',
      subCityUnverified: false,
      woreda: '',
      sefer: '',
      houseNumber: '',
      secondaryPhone: '',
    },
    education: [],
    spiritual: [],
    professional: [],
    gubae: {
      willAttend: '',
      familyMembersCount: 0,
      formerContacts: [],
    },
    consentAccepted: false,
    updatedAt: new Date().toISOString(),
  };
}

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function readStoredMembers(): MemberRecord[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(MEMBERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MemberRecord[];
    if (!Array.isArray(parsed)) return [];
    const realOnly = parsed.filter(
      (m) => !String(m?.referenceCode ?? '').startsWith('FY-SAMPLE-')
    );
    if (realOnly.length !== parsed.length) {
      window.localStorage.setItem(MEMBERS_STORAGE_KEY, JSON.stringify(realOnly));
    }
    return realOnly;
  } catch {
    return [];
  }
}

function writeStoredMembers(members: MemberRecord[]): void {
  if (!isBrowser()) return;
  window.localStorage.setItem(MEMBERS_STORAGE_KEY, JSON.stringify(members));
}

function readApprovedOptions(): Record<CustomOptionFieldKey, string[]> {
  const empty: Record<CustomOptionFieldKey, string[]> = {
    educationField: [],
    educationInstitution: [],
    spiritualEducation: [],
    spiritualPlace: [],
    spiritualTeacher: [],
    city: [],
    subCity: [],
  };
  if (!isBrowser()) return empty;
  try {
    const raw = window.localStorage.getItem(APPROVED_OPTIONS_STORAGE_KEY);
    if (!raw) return empty;
    return { ...empty, ...(JSON.parse(raw) as Partial<Record<CustomOptionFieldKey, string[]>>) };
  } catch {
    return empty;
  }
}

function writeApprovedOptions(map: Record<CustomOptionFieldKey, string[]>): void {
  if (!isBrowser()) return;
  window.localStorage.setItem(APPROVED_OPTIONS_STORAGE_KEY, JSON.stringify(map));
}

function collectCustomOptions(draft: RegistrationDraft, nowIso: string): CustomOptionRecord[] {
  const records: CustomOptionRecord[] = [];
  const pushOption = (field: CustomOptionFieldKey, value: string, isUnverified: boolean) => {
    const normalizedValue = normalizeOptionText(value);
    if (!isUnverified || !normalizedValue) return;
    records.push({
      id: createUuid(),
      memberId: draft.id,
      field,
      rawValue: value,
      normalizedValue,
      status: 'unverified',
      createdAt: nowIso,
    });
  };

  pushOption('city', draft.address.city, draft.address.cityUnverified);
  pushOption('subCity', draft.address.subCity, draft.address.subCityUnverified);

  for (const edu of draft.education) {
    pushOption('educationField', edu.field, edu.fieldUnverified);
    pushOption('educationInstitution', edu.institution, edu.institutionUnverified);
  }

  for (const spir of draft.spiritual) {
    pushOption('spiritualEducation', spir.spiritualEducation, spir.spiritualEducationUnverified);
    pushOption('spiritualPlace', spir.place, spir.placeUnverified);
    pushOption('spiritualTeacher', spir.grantedBy, spir.grantedByUnverified);
  }

  return records;
}

function applyMemberFilter(members: MemberRecord[], filter?: MemberFilter): MemberRecord[] {
  if (!filter) return members;
  const search = (filter.search ?? '').trim().toLowerCase();

  return members.filter((m) => {
    if (filter.status && filter.status !== 'All' && m.status !== filter.status) {
      return false;
    }
    if (filter.membershipType && m.membershipType !== filter.membershipType) {
      return false;
    }
    if (filter.registrationType && m.personal.registrationType !== filter.registrationType) {
      return false;
    }
    if (filter.cohortYearEC && m.personal.registrationDate?.year !== filter.cohortYearEC) {
      return false;
    }
    if (filter.gubaeAttendance && filter.gubaeAttendance !== 'All') {
      if (m.gubae.willAttend !== filter.gubaeAttendance) return false;
    }
    if (filter.onlyWithUnverifiedOptions) {
      const hasUnverified = m.customOptions.some((o) => o.status === 'unverified');
      if (!hasUnverified) return false;
    }
    if (search) {
      const haystack = [
        m.referenceCode,
        m.documentNumber,
        m.account.name,
        m.account.fatherName,
        m.personal.grandfatherName,
        m.personal.motherFullName,
        m.personal.baptismName,
        m.account.phone,
        m.address.secondaryPhone,
        m.account.email,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });
}

export function normalizeMemberUpdateInput(input: UpdateMemberInput): UpdateMemberInput {
  const clamp = (value: string, max: number) => normalizeOptionText(value).slice(0, max);

  return {
    id: input.id,
    expectedUpdatedAt: input.expectedUpdatedAt,
    account: {
      name: clamp(input.account.name, FIELD_LIMITS.name),
      fatherName: clamp(input.account.fatherName, FIELD_LIMITS.name),
      email: clamp(input.account.email, FIELD_LIMITS.email),
      phone: normalizePhoneForStorage(input.account.phone),
    },
    personal: {
      grandfatherName: clamp(input.personal.grandfatherName, FIELD_LIMITS.name),
      rank: clamp(input.personal.rank, FIELD_LIMITS.occupationOrRole),
      motherFullName: clamp(input.personal.motherFullName, FIELD_LIMITS.motherFullName),
      birthDate: input.personal.birthDate ? { ...input.personal.birthDate } : null,
      baptismName: clamp(input.personal.baptismName, FIELD_LIMITS.name),
      baptismChurch: clamp(input.personal.baptismChurch, FIELD_LIMITS.churchOrPerson),
      registrationDate: input.personal.registrationDate ? { ...input.personal.registrationDate } : null,
      gender: clamp(input.personal.gender, FIELD_LIMITS.customOption),
      maritalStatus: clamp(input.personal.maritalStatus, FIELD_LIMITS.customOption),
      registrationType: clamp(input.personal.registrationType, FIELD_LIMITS.customOption),
      confessorName: clamp(input.personal.confessorName, FIELD_LIMITS.churchOrPerson),
      confessorPhone: input.personal.confessorPhone.trim()
        ? normalizePhoneForStorage(input.personal.confessorPhone)
        : '',
      emergencyName: clamp(input.personal.emergencyName, FIELD_LIMITS.churchOrPerson),
      emergencyRelationship: clamp(input.personal.emergencyRelationship, FIELD_LIMITS.addressShort),
      emergencyPhone: input.personal.emergencyPhone.trim()
        ? normalizePhoneForStorage(input.personal.emergencyPhone)
        : '',
    },
    address: {
      country: clamp(input.address.country, FIELD_LIMITS.country),
      region: clamp(input.address.region ?? '', FIELD_LIMITS.country),
      zone: clamp(input.address.zone ?? '', FIELD_LIMITS.country),
      city: clamp(input.address.city, FIELD_LIMITS.customOption),
      subCity: clamp(input.address.subCity, FIELD_LIMITS.customOption),
      woreda: clamp(input.address.woreda, FIELD_LIMITS.addressShort),
      sefer: clamp(input.address.sefer, FIELD_LIMITS.sefer),
      houseNumber: clamp(input.address.houseNumber, FIELD_LIMITS.addressShort),
      secondaryPhone: input.address.secondaryPhone.trim()
        ? normalizePhoneForStorage(input.address.secondaryPhone)
        : '',
    },
    gubae: {
      willAttend: input.gubae.willAttend,
      familyMembersCount: input.gubae.willAttend === 'no' ? 0 : Math.max(
        0,
        Math.min(FIELD_LIMITS.familyMembersMax, Math.trunc(input.gubae.familyMembersCount || 0))
      ),
    },
  };
}

class MockMemberRepository implements MemberRepository {
  loadDraft(): RegistrationDraft | null {
    if (!isBrowser()) return null;
    try {
      const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as RegistrationDraft;
      if (!parsed?.id || !parsed?.account) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  saveDraft(draft: RegistrationDraft): RegistrationDraft {
    const updated: RegistrationDraft = {
      ...draft,
      updatedAt: new Date().toISOString(),
    };
    if (isBrowser()) {
      try {
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore quota errors gracefully; form state stays active in memory.
      }
    }
    return updated;
  }

  clearDraft(): void {
    if (isBrowser()) {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    }
  }

  async submitMember(draft: RegistrationDraft): Promise<MemberRecord> {
    const nowIso = new Date().toISOString();
    const members = readStoredMembers();

    const refSuffix = String(members.length + 1).padStart(4, '0');
    const yearEC = draft.personal.registrationDate?.year ?? 2019;
    const referenceCode = `FY-${yearEC}-${refSuffix}`;

    const clamp = (val: string, max: number) => normalizeOptionText(val).slice(0, max);

    const normalizedDraft: RegistrationDraft = {
      ...draft,
      account: {
        ...draft.account,
        name: clamp(draft.account.name, FIELD_LIMITS.name),
        fatherName: clamp(draft.account.fatherName, FIELD_LIMITS.name),
        email: draft.account.email.trim().slice(0, FIELD_LIMITS.email),
        phone: normalizePhoneForStorage(draft.account.phone),
      },
      personal: {
        ...draft.personal,
        grandfatherName: clamp(draft.personal.grandfatherName, FIELD_LIMITS.name),
        motherFullName: clamp(draft.personal.motherFullName, FIELD_LIMITS.motherFullName),
        baptismName: clamp(draft.personal.baptismName, FIELD_LIMITS.name),
        baptismChurch: clamp(draft.personal.baptismChurch, FIELD_LIMITS.churchOrPerson),
        confessorName: clamp(draft.personal.confessorName, FIELD_LIMITS.churchOrPerson),
        confessorPhone: draft.personal.confessorPhone.trim()
          ? normalizePhoneForStorage(draft.personal.confessorPhone)
          : '',
        emergencyName: clamp(draft.personal.emergencyName, FIELD_LIMITS.churchOrPerson),
        emergencyRelationship: clamp(draft.personal.emergencyRelationship, FIELD_LIMITS.addressShort),
        emergencyPhone: draft.personal.emergencyPhone.trim()
          ? normalizePhoneForStorage(draft.personal.emergencyPhone)
          : '',
      },
      address: {
        ...draft.address,
        country: clamp(draft.address.country, FIELD_LIMITS.country),
        locationId: clamp(draft.address.locationId ?? '', FIELD_LIMITS.addressShort),
        region: clamp(draft.address.region ?? '', FIELD_LIMITS.country),
        zone: clamp(draft.address.zone ?? '', FIELD_LIMITS.country),
        city: clamp(draft.address.city, FIELD_LIMITS.customOption),
        subCity: clamp(draft.address.subCity, FIELD_LIMITS.customOption),
        woreda: clamp(draft.address.woreda, FIELD_LIMITS.addressShort),
        sefer: clamp(draft.address.sefer, FIELD_LIMITS.sefer),
        houseNumber: clamp(draft.address.houseNumber, FIELD_LIMITS.addressShort),
        secondaryPhone: draft.address.secondaryPhone.trim()
          ? normalizePhoneForStorage(draft.address.secondaryPhone)
          : '',
      },
      education: draft.education.map((e) => ({
        ...e,
        field: clamp(e.field, FIELD_LIMITS.customOption),
        institution: clamp(e.institution, FIELD_LIMITS.customOption),
      })),
      spiritual: draft.spiritual.map((s) => ({
        ...s,
        spiritualEducation: clamp(s.spiritualEducation, FIELD_LIMITS.customOption),
        place: clamp(s.place, FIELD_LIMITS.customOption),
        grantedBy: clamp(s.grantedBy, FIELD_LIMITS.customOption),
      })),
      professional: draft.professional.map((p) => ({
        ...p,
        occupation: clamp(p.occupation, FIELD_LIMITS.occupationOrRole),
        employer: clamp(p.employer, FIELD_LIMITS.employer),
        role: clamp(p.role, FIELD_LIMITS.occupationOrRole),
        workLocation: clamp(p.workLocation, FIELD_LIMITS.workLocation),
      })),
      gubae: {
        ...draft.gubae,
        familyMembersCount: Math.max(
          0,
          Math.min(FIELD_LIMITS.familyMembersMax, Math.trunc(draft.gubae.familyMembersCount || 0))
        ),
        formerContacts: draft.gubae.formerContacts.map((c) => ({
          ...c,
          name: clamp(c.name, FIELD_LIMITS.name),
          phone: normalizePhoneForStorage(c.phone),
        })),
      },
    };

    const newRecord: MemberRecord = {
      id: normalizedDraft.id || createUuid(),
      referenceCode,
      // Admin-only fields: new registrations ALWAYS start as Inactive until verified.
      documentNumber: '',
      membershipType: '',
      status: 'Inactive',
      account: normalizedDraft.account,
      personal: normalizedDraft.personal,
      address: normalizedDraft.address,
      education: normalizedDraft.education,
      spiritual: normalizedDraft.spiritual,
      professional: normalizedDraft.professional,
      gubae: normalizedDraft.gubae,
      consentAcceptedAt: nowIso,
      submittedAt: nowIso,
      updatedAt: nowIso,
      customOptions: collectCustomOptions(normalizedDraft, nowIso),
    };

    members.unshift(newRecord);
    writeStoredMembers(members);
    // Delete draft automatically upon submission
    this.clearDraft();

    return newRecord;
  }

  async listMembers(filter?: MemberFilter): Promise<MemberPageResult> {
    const all = readStoredMembers().sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
    const filtered = applyMemberFilter(all, filter);
    const pageSize = filter?.pageSize ?? 20;
    const page = Math.max(1, filter?.page ?? 1);
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page,
      pageSize,
    };
  }

  async getMember(id: string): Promise<MemberRecord | null> {
    const all = readStoredMembers();
    return all.find((m) => m.id === id) ?? null;
  }

  async getStats(): Promise<AdminStats> {
    const all = readStoredMembers();
    let active = 0;
    let inactive = 0;
    let pendingUnverifiedOptions = 0;
    let gubaeYes = 0;
    let gubaeFamilyTotal = 0;

    for (const m of all) {
      if (m.status === 'Active') active += 1;
      else inactive += 1;
      pendingUnverifiedOptions += m.customOptions.filter((o) => o.status === 'unverified').length;
      if (m.gubae.willAttend === 'yes') {
        gubaeYes += 1;
        gubaeFamilyTotal += m.gubae.familyMembersCount;
      }
    }

    return {
      total: all.length,
      active,
      inactive,
      pendingUnverifiedOptions,
      gubaeYes,
      gubaeFamilyTotal,
    };
  }

  async getApprovedCustomOptions(field: CustomOptionFieldKey): Promise<string[]> {
    const map = readApprovedOptions();
    return map[field] ?? [];
  }

  async updateMember(input: UpdateMemberInput): Promise<MemberRecord> {
    const members = readStoredMembers();
    const idx = members.findIndex((m) => m.id === input.id);
    if (idx === -1) {
      throw new Error('Member not found.');
    }

    const existing = members[idx];
    if (existing.updatedAt !== input.expectedUpdatedAt) {
      throw new Error(
        'Record was modified concurrently. Please reload the latest member data and try again.'
      );
    }

    const normalized = normalizeMemberUpdateInput(input);
    const errors = validateEditableMember(normalized);
    if (Object.keys(errors).length > 0) {
      throw new Error('Member data is invalid. Please correct the highlighted fields and try again.');
    }

    const addressChanged = ['country', 'region', 'zone', 'city', 'subCity'].some(
      (field) => existing.address[field as keyof typeof existing.address] !== normalized.address[field as keyof typeof normalized.address],
    );
    const updated: MemberRecord = {
      ...existing,
      account: {
        ...existing.account,
        ...normalized.account,
      },
      personal: {
        ...existing.personal,
        ...normalized.personal,
      },
      address: {
        ...existing.address,
        ...normalized.address,
        locationId: addressChanged ? '' : existing.address.locationId,
      },
      gubae: {
        ...existing.gubae,
        ...normalized.gubae,
      },
      updatedAt: new Date().toISOString(),
    };

    members[idx] = updated;
    writeStoredMembers(members);
    return updated;
  }

  async updateAdminFields(input: UpdateAdminFieldsInput): Promise<MemberRecord> {
    const members = readStoredMembers();
    const idx = members.findIndex((m) => m.id === input.id);
    if (idx === -1) {
      throw new Error('Member not found.');
    }
    const existing = members[idx];

    // Optimistic concurrency guard ready for 20+ concurrent admins in Neon Postgres
    if (input.expectedUpdatedAt && existing.updatedAt !== input.expectedUpdatedAt) {
      throw new Error(
        'ይህ መረጃ በሌላ አስተዳዳሪ ተቀይሯል፣ እባክዎ ገጹን ያድሱ / Record was modified concurrently. Please refresh and try again.'
      );
    }

    const docTrimmed = normalizeOptionText(input.documentNumber).slice(
      0,
      FIELD_LIMITS.documentNumber
    );
    if (docTrimmed) {
      const duplicate = members.find(
        (m) => m.id !== input.id && normalizeOptionText(m.documentNumber).toLowerCase() === docTrimmed.toLowerCase()
      );
      if (duplicate) {
        throw new Error(
          `የዶክመንት ቁጥር "${docTrimmed}" ቀድሞ ተመዝግቧል / Document number is already assigned to another member.`
        );
      }
    }

    const updated: MemberRecord = {
      ...existing,
      documentNumber: docTrimmed,
      membershipType: input.membershipType,
      status: input.status,
      updatedAt: new Date().toISOString(),
    };

    members[idx] = updated;
    writeStoredMembers(members);
    return updated;
  }

  async resolveCustomOption(input: ResolveCustomOptionInput): Promise<MemberRecord> {
    const members = readStoredMembers();
    const idx = members.findIndex((m) => m.id === input.memberId);
    if (idx === -1) throw new Error('Member not found.');

    const member = members[idx];
    const optIdx = member.customOptions.findIndex((o) => o.id === input.optionId);
    if (optIdx === -1) throw new Error('Custom option not found.');

    const option = member.customOptions[optIdx];
    const nowIso = new Date().toISOString();
    const replacementValue =
      input.action === 'merge' && input.mergedInto
        ? normalizeOptionText(input.mergedInto)
        : input.action === 'reject'
          ? ''
          : option.normalizedValue;

    const updatedOption: CustomOptionRecord = {
      ...option,
      status:
        input.action === 'approve'
          ? 'approved'
          : input.action === 'merge'
            ? 'merged'
            : 'rejected',
      mergedInto: input.action === 'merge' ? replacementValue : undefined,
      reviewNote: input.reviewNote
        ? normalizeOptionText(input.reviewNote).slice(0, FIELD_LIMITS.reviewNote)
        : undefined,
      reviewedAt: nowIso,
    };

    const nextCustomOptions = [...member.customOptions];
    nextCustomOptions[optIdx] = updatedOption;

    // Promote approved option to shared mock catalog (future Neon reference_options table)
    if (input.action === 'approve') {
      const approvedMap = readApprovedOptions();
      const existingList = approvedMap[option.field] ?? [];
      if (!existingList.some((v) => v.toLowerCase() === option.normalizedValue.toLowerCase())) {
        approvedMap[option.field] = [...existingList, option.normalizedValue];
        writeApprovedOptions(approvedMap);
      }
    }

    // Apply value update to the member's own record
    const matchesOption = (val: string) =>
      normalizeOptionText(val).toLowerCase() === option.normalizedValue.toLowerCase();

    const nextAddress = { ...member.address };
    if (option.field === 'city' && matchesOption(nextAddress.city)) {
      nextAddress.city = replacementValue;
      nextAddress.cityUnverified = false;
    }
    if (option.field === 'subCity' && matchesOption(nextAddress.subCity)) {
      nextAddress.subCity = replacementValue;
      nextAddress.subCityUnverified = false;
    }

    const nextEducation = member.education.map((edu) => {
      const copy = { ...edu };
      if (option.field === 'educationField' && matchesOption(copy.field)) {
        copy.field = replacementValue;
        copy.fieldUnverified = false;
      }
      if (option.field === 'educationInstitution' && matchesOption(copy.institution)) {
        copy.institution = replacementValue;
        copy.institutionUnverified = false;
      }
      return copy;
    });

    const nextSpiritual = member.spiritual.map((spir) => {
      const copy = { ...spir };
      if (option.field === 'spiritualEducation' && matchesOption(copy.spiritualEducation)) {
        copy.spiritualEducation = replacementValue;
        copy.spiritualEducationUnverified = false;
      }
      if (option.field === 'spiritualPlace' && matchesOption(copy.place)) {
        copy.place = replacementValue;
        copy.placeUnverified = false;
      }
      if (option.field === 'spiritualTeacher' && matchesOption(copy.grantedBy)) {
        copy.grantedBy = replacementValue;
        copy.grantedByUnverified = false;
      }
      return copy;
    });

    const updatedMember: MemberRecord = {
      ...member,
      address: nextAddress,
      education: nextEducation,
      spiritual: nextSpiritual,
      customOptions: nextCustomOptions,
      updatedAt: nowIso,
    };

    members[idx] = updatedMember;
    writeStoredMembers(members);
    return updatedMember;
  }

  async listAllForExport(filter?: MemberFilter): Promise<MemberRecord[]> {
    const all = readStoredMembers().sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
    return applyMemberFilter(all, filter);
  }
}

export const memberRepository: MemberRepository = new MockMemberRepository();
