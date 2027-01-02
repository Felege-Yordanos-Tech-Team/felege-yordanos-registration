import { FIELD_LIMITS, normalizeOptionText, type CustomOptionFieldKey } from './reference-data';
import { normalizePhoneForStorage, validateEditableMember } from './validation';
import type {
  AdminStats,
  MemberFilter,
  MemberPageResult,
  MemberRecord,
  MemberRepository,
  RegistrationDraft,
  ResolveCustomOptionInput,
  TrashMemberRecord,
  UpdateAdminFieldsInput,
  UpdateMemberInput,
} from './types';

export function createUuid(): string {
  return crypto.randomUUID();
}

export function createEmptyDraft(): RegistrationDraft {
  return {
    id: createUuid(), currentStep: 1,
    account: { name: '', fatherName: '', email: '', phone: '' },
    membershipType: '',
    personal: {
      photo: null, grandfatherName: '', rank: '', motherFullName: '', birthDate: null, baptismName: '',
      baptismChurch: '', registrationDate: null, gender: '', maritalStatus: '', registrationType: '', formFile: null,
      confessorName: '', confessorPhone: '', emergencyName: '', emergencyRelationship: '', emergencyPhone: '',
    },
    address: {
      country: 'Ethiopia', locationId: '', region: '', zone: '', city: '', cityUnverified: false, subCity: '',
      subCityUnverified: false, woreda: '', sefer: '', houseNumber: '', secondaryPhone: '',
    },
    education: [], spiritual: [], professional: [],
    gubae: { willAttend: '', familyMembersCount: 0, formerContacts: [] },
    consentAccepted: false, updatedAt: new Date().toISOString(),
  };
}

export function normalizeMemberUpdateInput(input: UpdateMemberInput): UpdateMemberInput {
  const clamp = (value: string, max: number) => normalizeOptionText(value).slice(0, max);
  return {
    id: input.id,
    expectedVersion: input.expectedVersion,
    account: {
      name: clamp(input.account.name, FIELD_LIMITS.name), fatherName: clamp(input.account.fatherName, FIELD_LIMITS.name),
      email: clamp(input.account.email, FIELD_LIMITS.email), phone: normalizePhoneForStorage(input.account.phone),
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
      confessorPhone: input.personal.confessorPhone.trim() ? normalizePhoneForStorage(input.personal.confessorPhone) : '',
      emergencyName: clamp(input.personal.emergencyName, FIELD_LIMITS.churchOrPerson),
      emergencyRelationship: clamp(input.personal.emergencyRelationship, FIELD_LIMITS.addressShort),
      emergencyPhone: input.personal.emergencyPhone.trim() ? normalizePhoneForStorage(input.personal.emergencyPhone) : '',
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
      secondaryPhone: input.address.secondaryPhone.trim() ? normalizePhoneForStorage(input.address.secondaryPhone) : '',
    },
    gubae: {
      willAttend: input.gubae.willAttend,
      familyMembersCount: input.gubae.willAttend === 'no' ? 0 : Math.max(0, Math.min(FIELD_LIMITS.familyMembersMax, Math.trunc(input.gubae.familyMembersCount || 0))),
    },
  };
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, cache: 'no-store', headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers } });
  const payload = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? 'The database request failed.');
  return payload;
}

function filterQuery(filter?: MemberFilter): string {
  const params = new URLSearchParams();
  for (const key of ['search', 'membershipType', 'status', 'registrationType', 'gubaeAttendance'] as const) {
    const value = filter?.[key];
    if (value) params.set(key, value);
  }
  if (filter?.cohortYearEC) params.set('cohortYearEC', String(filter.cohortYearEC));
  if (filter?.onlyWithUnverifiedOptions) params.set('onlyWithUnverifiedOptions', 'true');
  if (filter?.page) params.set('page', String(filter.page));
  if (filter?.pageSize) params.set('pageSize', String(filter.pageSize));
  return params.toString();
}

class NeonMemberRepository implements MemberRepository {
  async listMembers(filter?: MemberFilter): Promise<MemberPageResult> {
    return requestJson<MemberPageResult>(`/api/admin/members?${filterQuery(filter)}`);
  }

  async getMember(id: string): Promise<MemberRecord | null> {
    try { return (await requestJson<{ member: MemberRecord }>(`/api/admin/members/${encodeURIComponent(id)}`)).member; }
    catch (error) { if (error instanceof Error && error.message === 'Member not found.') return null; throw error; }
  }

  async getStats(): Promise<AdminStats> {
    return requestJson<AdminStats>('/api/admin/members/stats');
  }

  async getApprovedCustomOptions(field: CustomOptionFieldKey): Promise<string[]> {
    return (await requestJson<{ options: string[] }>(`/api/admin/reference-options?field=${encodeURIComponent(field)}`)).options;
  }

  async updateMember(input: UpdateMemberInput): Promise<MemberRecord> {
    return (await requestJson<{ member: MemberRecord }>(`/api/admin/members/${encodeURIComponent(input.id)}`, { method: 'PATCH', body: JSON.stringify(input) })).member;
  }

  async updateAdminFields(input: UpdateAdminFieldsInput): Promise<MemberRecord> {
    return (await requestJson<{ member: MemberRecord }>(`/api/admin/members/${encodeURIComponent(input.id)}/admin-fields`, { method: 'PATCH', body: JSON.stringify(input) })).member;
  }

  async resolveCustomOption(input: ResolveCustomOptionInput): Promise<MemberRecord> {
    return (await requestJson<{ member: MemberRecord }>(`/api/admin/members/${encodeURIComponent(input.memberId)}/custom-options/${encodeURIComponent(input.optionId)}`, { method: 'PATCH', body: JSON.stringify(input) })).member;
  }

  async exportCsv(filter?: MemberFilter): Promise<string> {
    const response = await fetch(`/api/admin/members/export${filterQuery(filter) ? `?${filterQuery(filter)}` : ''}`, { cache: 'no-store' });
    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { error?: string };
      throw new Error(body.error ?? 'Could not export member records.');
    }
    return response.text();
  }

  async deleteMember(id: string): Promise<void> {
    await requestJson<{ trashed: boolean }>(`/api/admin/members/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  async listTrashMembers(filter?: Pick<MemberFilter, 'search' | 'page' | 'pageSize'>): Promise<{ items: TrashMemberRecord[]; total: number; page: number; pageSize: number }> {
    const params = new URLSearchParams();
    if (filter?.search) params.set('search', filter.search);
    if (filter?.page) params.set('page', String(filter.page));
    if (filter?.pageSize) params.set('pageSize', String(filter.pageSize));
    return requestJson<{ items: TrashMemberRecord[]; total: number; page: number; pageSize: number }>(`/api/admin/members/trash?${params}`);
  }

  async restoreMember(id: string): Promise<void> {
    await requestJson<{ restored: boolean }>(`/api/admin/members/${encodeURIComponent(id)}/restore`, { method: 'POST' });
  }

  async permanentlyDeleteMember(id: string): Promise<void> {
    await requestJson<{ deleted: boolean }>(`/api/admin/members/${encodeURIComponent(id)}/permanent`, { method: 'DELETE' });
  }
}

export const memberRepository: MemberRepository = new NeonMemberRepository();
