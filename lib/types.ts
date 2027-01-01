import type { CustomOptionFieldKey } from './reference-data';

export interface EthiopianDate {
  year: number;
  month: number; // 1–13 (13 = ጳጉሜ)
  day: number; // 1–30 (or 1–5 / 1–6 in ጳጉሜ)
}

export interface StoredFileMeta {
  fileId?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  /** Future private Neon Object Storage path, e.g. members/{uuid}/form.pdf */
  storagePath: string;
  /** Used in mock mode only for previews */
  previewDataUrl?: string;
}

export interface CompressedPhotoMeta extends StoredFileMeta {
  originalSizeBytes: number;
  width: number;
  height: number;
}

export type OptionVerificationStatus = 'verified' | 'unverified';

export interface CustomOptionRecord {
  id: string;
  memberId: string;
  field: CustomOptionFieldKey;
  rawValue: string;
  normalizedValue: string;
  status: 'unverified' | 'approved' | 'merged' | 'rejected';
  mergedInto?: string;
  reviewNote?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface AccountInfo {
  name: string;
  fatherName: string;
  email: string;
  phone: string;
}

export interface PersonalInfo {
  photo: CompressedPhotoMeta | null;
  grandfatherName: string;
  rank: string;
  motherFullName: string;
  birthDate: EthiopianDate | null;
  baptismName: string;
  baptismChurch: string;
  registrationDate: EthiopianDate | null;
  gender: string;
  maritalStatus: string;
  registrationType: string;
  formFile: StoredFileMeta | null;
  confessorName: string;
  confessorPhone: string;
  emergencyName: string;
  emergencyRelationship: string;
  emergencyPhone: string;
}

export interface AddressInfo {
  country: string;
  locationId?: string;
  region?: string;
  zone?: string;
  city: string;
  cityUnverified: boolean;
  subCity: string;
  subCityUnverified: boolean;
  woreda: string;
  sefer: string;
  houseNumber: string;
  secondaryPhone: string;
}

export interface EducationEntry {
  id: string;
  level: string;
  field: string;
  fieldUnverified: boolean;
  institution: string;
  institutionUnverified: boolean;
  startDate: EthiopianDate | null;
  endDate: EthiopianDate | null;
  tillPresent: boolean;
}

export interface SpiritualEducationEntry {
  id: string;
  spiritualEducation: string;
  spiritualEducationUnverified: boolean;
  place: string;
  placeUnverified: boolean;
  startDate: EthiopianDate | null;
  endDate: EthiopianDate | null;
  grantedBy: string;
  grantedByUnverified: boolean;
}

/**
 * NOTE: Reference HTML marked Professional fields as estimated because the
 * source Add dialog did not open. Preserved verbatim for review.
 */
export interface ProfessionalEntry {
  id: string;
  occupation: string;
  employer: string;
  role: string;
  workLocation: string;
  startDate: EthiopianDate | null;
  endDate: EthiopianDate | null;
  currentlyWorking: boolean;
}

export interface GubaeContactEntry {
  id: string;
  name: string;
  phone: string;
}

export type GubaeAttendance = 'yes' | 'no' | 'not_sure' | '';

export interface GubaeInfo {
  willAttend: GubaeAttendance;
  familyMembersCount: number;
  formerContacts: GubaeContactEntry[];
}

export interface RegistrationDraft {
  id: string; // UUID generated when draft starts (matches future Neon row id)
  currentStep: number; // 1–8
  account: AccountInfo;
  personal: PersonalInfo;
  address: AddressInfo;
  education: EducationEntry[];
  spiritual: SpiritualEducationEntry[];
  professional: ProfessionalEntry[];
  gubae: GubaeInfo;
  consentAccepted: boolean;
  updatedAt: string;
}

export interface AdminOnlyFields {
  documentNumber: string;
  membershipType: string;
  status: 'Active' | 'Inactive';
}

export interface MemberRecord extends AdminOnlyFields {
  id: string;
  referenceCode: string;
  account: AccountInfo;
  personal: PersonalInfo;
  address: AddressInfo;
  education: EducationEntry[];
  spiritual: SpiritualEducationEntry[];
  professional: ProfessionalEntry[];
  gubae: GubaeInfo;
  consentAcceptedAt: string;
  submittedAt: string;
  updatedAt: string; // Used for optimistic concurrency control (20+ concurrent users)
  customOptions: CustomOptionRecord[];
  isSampleData?: boolean;
}

export interface MemberFilter {
  search?: string;
  membershipType?: string;
  status?: 'All' | 'Active' | 'Inactive';
  registrationType?: string;
  cohortYearEC?: number | '';
  gubaeAttendance?: 'All' | 'yes' | 'no' | 'not_sure';
  onlyWithUnverifiedOptions?: boolean;
  page?: number;
  pageSize?: number;
}

export interface MemberPageResult {
  items: MemberRecord[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminStats {
  total: number;
  active: number;
  inactive: number;
  pendingUnverifiedOptions: number;
  gubaeYes: number;
  gubaeFamilyTotal: number;
}

export interface UpdateAdminFieldsInput {
  id: string;
  expectedUpdatedAt: string;
  documentNumber: string;
  membershipType: string;
  status: 'Active' | 'Inactive';
}

export type EditableAccountInfo = Pick<AccountInfo, 'name' | 'fatherName' | 'email' | 'phone'>;

export type EditablePersonalInfo = Pick<
  PersonalInfo,
  | 'grandfatherName'
  | 'rank'
  | 'motherFullName'
  | 'birthDate'
  | 'baptismName'
  | 'baptismChurch'
  | 'registrationDate'
  | 'gender'
  | 'maritalStatus'
  | 'registrationType'
  | 'confessorName'
  | 'confessorPhone'
  | 'emergencyName'
  | 'emergencyRelationship'
  | 'emergencyPhone'
>;

export type EditableAddressInfo = Pick<
  AddressInfo,
  | 'country'
  | 'region'
  | 'zone'
  | 'city'
  | 'subCity'
  | 'woreda'
  | 'sefer'
  | 'houseNumber'
  | 'secondaryPhone'
>;

export type EditableGubaeInfo = Pick<GubaeInfo, 'willAttend' | 'familyMembersCount'>;

export interface UpdateMemberInput {
  id: string;
  expectedUpdatedAt: string;
  account: EditableAccountInfo;
  personal: EditablePersonalInfo;
  address: EditableAddressInfo;
  gubae: EditableGubaeInfo;
}

export interface ResolveCustomOptionInput {
  memberId: string;
  optionId: string;
  action: 'approve' | 'merge' | 'reject';
  mergedInto?: string;
  reviewNote?: string;
}

/**
 * Single Data Access Layer contract.
 * Replace MockMemberRepository with a NeonMemberRepository (Postgres + private Object Storage)
 * when connecting production backend — zero UI changes required.
 */
export interface MemberRepository {
  loadDraft(): RegistrationDraft | null;
  saveDraft(draft: RegistrationDraft): RegistrationDraft;
  clearDraft(): void;

  submitMember(draft: RegistrationDraft): Promise<MemberRecord>;
  listMembers(filter?: MemberFilter): Promise<MemberPageResult>;
  getMember(id: string): Promise<MemberRecord | null>;
  getStats(): Promise<AdminStats>;
  getApprovedCustomOptions(field: CustomOptionFieldKey): Promise<string[]>;

  updateMember(input: UpdateMemberInput): Promise<MemberRecord>;
  updateAdminFields(input: UpdateAdminFieldsInput): Promise<MemberRecord>;
  resolveCustomOption(input: ResolveCustomOptionInput): Promise<MemberRecord>;
  listAllForExport(filter?: MemberFilter): Promise<MemberRecord[]>;
}
