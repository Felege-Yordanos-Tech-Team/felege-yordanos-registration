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
  /** Internal private object path. Browser member APIs do not return it. */
  storagePath?: string;
  /** In-memory preview only; never persisted in the database. */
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
  id: string; // Idempotency key sent with the Neon registration request
  currentStep: number; // 1–8
  account: AccountInfo;
  membershipType: string;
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
  membershipType: string;
  status: 'Active' | 'Inactive';
}

export interface MemberRecord extends AdminOnlyFields {
  id: string;
  version: number;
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
  updatedAt: string; // Timestamp from Neon; writes use the version field.
  customOptions: CustomOptionRecord[];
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

export interface TrashMemberRecord {
  id: string;
  referenceCode: string;
  fullName: string;
  phone: string;
  status: 'Active' | 'Inactive';
  membershipType: string;
  submittedAt: string;
  deletedAt: string;
  deletionReason: string;
}

export interface AdminStats {
  total: number;
  active: number;
  inactive: number;
  pendingUnverifiedOptions: number;
  gubaeYes: number;
  gubaeFamilyTotal: number;
  membershipTypeDistribution: Array<{ label: string; count: number }>;
}

export interface UpdateAdminFieldsInput {
  id: string;
  expectedVersion: number;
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
  expectedVersion: number;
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

/** Browser-facing client for authenticated server APIs backed by Neon PostgreSQL. */
export interface MemberRepository {
  listMembers(filter?: MemberFilter): Promise<MemberPageResult>;
  getMember(id: string): Promise<MemberRecord | null>;
  getStats(): Promise<AdminStats>;
  getApprovedCustomOptions(field: CustomOptionFieldKey): Promise<string[]>;

  updateMember(input: UpdateMemberInput): Promise<MemberRecord>;
  updateAdminFields(input: UpdateAdminFieldsInput): Promise<MemberRecord>;
  resolveCustomOption(input: ResolveCustomOptionInput): Promise<MemberRecord>;
  exportCsv(filter?: MemberFilter): Promise<string>;
  deleteMember(id: string): Promise<void>;
  listTrashMembers(filter?: Pick<MemberFilter, 'search' | 'page' | 'pageSize'>): Promise<{ items: TrashMemberRecord[]; total: number; page: number; pageSize: number }>;
  restoreMember(id: string): Promise<void>;
  permanentlyDeleteMember(id: string): Promise<void>;
}
