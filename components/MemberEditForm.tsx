'use client';

import { useState } from 'react';
import {
  FIELD_LIMITS,
  GUBAE_ATTENDANCE_OPTIONS,
  REFERENCE_OPTIONS,
  SCHOOL_INFO,
} from '@/lib/reference-data';
import { memberRepository, normalizeMemberUpdateInput } from '@/lib/repository';
import { sanitizePhoneTyping, validateEditableMember, type FieldErrors } from '@/lib/validation';
import type {
  EditableAccountInfo,
  EditableAddressInfo,
  EditableGubaeInfo,
  EditablePersonalInfo,
  EthiopianDate,
  MemberRecord,
  UpdateMemberInput,
} from '@/lib/types';
import { EthiopianDatePicker } from './EthiopianDatePicker';
import { FormField, inputBaseClass } from './FormField';
import { SearchableCombobox } from './SearchableCombobox';

interface MemberEditFormState {
  account: EditableAccountInfo;
  personal: EditablePersonalInfo;
  address: EditableAddressInfo;
  gubae: EditableGubaeInfo;
}

interface MemberEditFormProps {
  member: MemberRecord;
  onSaved: (member: MemberRecord) => void;
  onReloadLatest: (member: MemberRecord) => void;
  onDirtyChange: (dirty: boolean) => void;
  onCancel: () => void;
}

interface EditFeedback {
  type: 'ok' | 'err';
  text: string;
  conflict?: boolean;
}

function createFormState(member: MemberRecord): MemberEditFormState {
  return {
    account: {
      name: member.account.name,
      fatherName: member.account.fatherName,
      email: member.account.email,
      phone: member.account.phone,
    },
    personal: {
      grandfatherName: member.personal.grandfatherName,
      rank: member.personal.rank,
      motherFullName: member.personal.motherFullName,
      birthDate: member.personal.birthDate ? { ...member.personal.birthDate } : null,
      baptismName: member.personal.baptismName,
      baptismChurch: member.personal.baptismChurch,
      registrationDate: member.personal.registrationDate
        ? { ...member.personal.registrationDate }
        : null,
      gender: member.personal.gender,
      maritalStatus: member.personal.maritalStatus,
      registrationType: member.personal.registrationType,
      confessorName: member.personal.confessorName,
      confessorPhone: member.personal.confessorPhone,
      emergencyName: member.personal.emergencyName,
      emergencyRelationship: member.personal.emergencyRelationship,
      emergencyPhone: member.personal.emergencyPhone,
    },
    address: {
      country: member.address.country,
      region: member.address.region ?? '',
      zone: member.address.zone ?? '',
      city: member.address.city,
      subCity: member.address.subCity,
      woreda: member.address.woreda,
      sefer: member.address.sefer,
      houseNumber: member.address.houseNumber,
      secondaryPhone: member.address.secondaryPhone,
    },
    gubae: {
      willAttend: member.gubae.willAttend,
      familyMembersCount: member.gubae.familyMembersCount,
    },
  };
}

function optionsWithCurrent(options: readonly string[], current: string): string[] {
  return current && !options.includes(current) ? [current, ...options] : [...options];
}

export function MemberEditForm({
  member,
  onSaved,
  onReloadLatest,
  onDirtyChange,
  onCancel,
}: MemberEditFormProps) {
  const [form, setForm] = useState<MemberEditFormState>(() => createFormState(member));
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [feedback, setFeedback] = useState<EditFeedback | null>(null);
  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);

  const updateField = <
    Section extends keyof MemberEditFormState,
    Field extends keyof MemberEditFormState[Section],
  >(
    section: Section,
    field: Field,
    value: MemberEditFormState[Section][Field]
  ) => {
    setForm((previous) => ({
      ...previous,
      [section]: {
        ...previous[section],
        [field]: value,
      },
    }));
    setFieldErrors((previous) => {
      const next = { ...previous };
      delete next[String(field)];
      return next;
    });
    setFeedback(null);
    onDirtyChange(true);
  };

  const updatePhone = (
    section: 'account' | 'personal' | 'address',
    field: 'phone' | 'confessorPhone' | 'emergencyPhone' | 'secondaryPhone',
    value: string
  ) => {
    updateField(section, field as never, sanitizePhoneTyping(value) as never);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;

    const input: UpdateMemberInput = {
      id: member.id,
      expectedUpdatedAt: member.updatedAt,
      account: { ...form.account },
      personal: { ...form.personal },
      address: { ...form.address },
      gubae: { ...form.gubae },
    };
    const normalized = normalizeMemberUpdateInput(input);
    const errors = validateEditableMember(normalized);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFeedback({
        type: 'err',
        text: 'Please correct the highlighted fields before saving.',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const updated = await memberRepository.updateMember(normalized);
      onSaved(updated);
    } catch (error) {
      const text = error instanceof Error ? error.message : 'Failed to update member.';
      const conflict = text.toLowerCase().includes('concurrent');
      setFeedback({ type: 'err', text, conflict });
    } finally {
      setSaving(false);
    }
  };

  const handleReloadLatest = async () => {
    if (reloading) return;
    setReloading(true);
    try {
      const latest = await memberRepository.getMember(member.id);
      if (!latest) {
        setFeedback({ type: 'err', text: 'The member record no longer exists.' });
        return;
      }
      setForm(createFormState(latest));
      setFieldErrors({});
      setFeedback({ type: 'ok', text: 'Latest member data loaded. Review it before saving again.' });
      onDirtyChange(false);
      onReloadLatest(latest);
    } catch {
      setFeedback({ type: 'err', text: 'Could not reload the latest member data.' });
    } finally {
      setReloading(false);
    }
  };

  const selectOptions = {
    rank: optionsWithCurrent(REFERENCE_OPTIONS.rank, form.personal.rank),
    gender: optionsWithCurrent(REFERENCE_OPTIONS.gender, form.personal.gender),
    maritalStatus: optionsWithCurrent(REFERENCE_OPTIONS.maritalStatus, form.personal.maritalStatus),
    registrationType: optionsWithCurrent(
      REFERENCE_OPTIONS.registrationType,
      form.personal.registrationType
    ),
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="rounded-xl border border-brand/25 bg-brand-tint/25 p-4 sm:p-5">
        <h3 className="text-sm font-bold text-ink">Edit member details</h3>
        <p className="mt-1 text-xs text-ink-muted">
          Account, personal/contact, address, and Gubae scalar fields can be updated. Uploaded files,
          custom-option review state, and verification flags stay unchanged.
        </p>
      </div>

      <section className="space-y-4 rounded-xl border border-parchment-border bg-white p-4 shadow-sm sm:p-5">
        <h3 className="text-sm font-bold text-ink">Account</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id="edit-account-name" labelAm="ስም" labelEn="First name" required error={fieldErrors.name}>
            <input
              id="edit-account-name"
              value={form.account.name}
              maxLength={FIELD_LIMITS.name}
              onChange={(event) => updateField('account', 'name', event.target.value)}
              className={inputBaseClass}
            />
          </FormField>
          <FormField
            id="edit-account-father-name"
            labelAm="የአባት ስም"
            labelEn="Father's name"
            required
            error={fieldErrors.fatherName}
          >
            <input
              id="edit-account-father-name"
              value={form.account.fatherName}
              maxLength={FIELD_LIMITS.name}
              onChange={(event) => updateField('account', 'fatherName', event.target.value)}
              className={inputBaseClass}
            />
          </FormField>
          <FormField id="edit-account-phone" labelAm="ስልክ" labelEn="Phone" required error={fieldErrors.phone}>
            <input
              id="edit-account-phone"
              type="tel"
              inputMode="tel"
              value={form.account.phone}
              maxLength={FIELD_LIMITS.phone}
              onChange={(event) => updatePhone('account', 'phone', event.target.value)}
              className={inputBaseClass}
            />
          </FormField>
          <FormField id="edit-account-email" labelAm="ኢሜይል" labelEn="Email" error={fieldErrors.email}>
            <input
              id="edit-account-email"
              type="email"
              inputMode="email"
              value={form.account.email}
              maxLength={FIELD_LIMITS.email}
              onChange={(event) => updateField('account', 'email', event.target.value)}
              className={inputBaseClass}
            />
          </FormField>
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-parchment-border bg-white p-4 shadow-sm sm:p-5">
        <h3 className="text-sm font-bold text-ink">Personal and contact</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id="edit-grandfather-name" labelAm="የአያት ስም" labelEn="Grandfather's name" required error={fieldErrors.grandfatherName}>
            <input
              id="edit-grandfather-name"
              value={form.personal.grandfatherName}
              maxLength={FIELD_LIMITS.name}
              onChange={(event) => updateField('personal', 'grandfatherName', event.target.value)}
              className={inputBaseClass}
            />
          </FormField>
          <FormField id="edit-rank" labelAm="ማዕረግ" labelEn="Title">
            <select
              id="edit-rank"
              value={form.personal.rank}
              onChange={(event) => updateField('personal', 'rank', event.target.value)}
              className={inputBaseClass}
            >
              <option value="">Select one</option>
              {selectOptions.rank.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </FormField>
          <FormField id="edit-mother-name" labelAm="የእናት ሙሉ ስም" labelEn="Mother's full name" required error={fieldErrors.motherFullName}>
            <input
              id="edit-mother-name"
              value={form.personal.motherFullName}
              maxLength={FIELD_LIMITS.motherFullName}
              onChange={(event) => updateField('personal', 'motherFullName', event.target.value)}
              className={inputBaseClass}
            />
          </FormField>
          <FormField id="edit-baptism-name" labelAm="የክርስትና ስም" labelEn="Baptism name" error={fieldErrors.baptismName}>
            <input
              id="edit-baptism-name"
              value={form.personal.baptismName}
              maxLength={FIELD_LIMITS.name}
              onChange={(event) => updateField('personal', 'baptismName', event.target.value)}
              className={inputBaseClass}
            />
          </FormField>
          <FormField id="edit-baptism-church" labelAm="ቤተክርስቲያን" labelEn="Baptism church" error={fieldErrors.baptismChurch}>
            <input
              id="edit-baptism-church"
              value={form.personal.baptismChurch}
              maxLength={FIELD_LIMITS.churchOrPerson}
              onChange={(event) => updateField('personal', 'baptismChurch', event.target.value)}
              className={inputBaseClass}
            />
          </FormField>
          <FormField id="edit-birth-date" labelAm="የትውልድ ቀን" labelEn="Birth date" required error={fieldErrors.birthDate}>
            <EthiopianDatePicker
              id="edit-birth-date"
              value={form.personal.birthDate}
              onChange={(value: EthiopianDate | null) => updateField('personal', 'birthDate', value)}
              minYear={SCHOOL_INFO.birthMinYearEC}
              maxYear={SCHOOL_INFO.birthMaxYearEC}
              error={fieldErrors.birthDate}
            />
          </FormField>
          <FormField id="edit-registration-date" labelAm="የምዝገባ ቀን" labelEn="Registration date" required error={fieldErrors.registrationDate}>
            <EthiopianDatePicker
              id="edit-registration-date"
              value={form.personal.registrationDate}
              onChange={(value: EthiopianDate | null) => updateField('personal', 'registrationDate', value)}
              minYear={SCHOOL_INFO.cohortStartEC}
              maxYear={SCHOOL_INFO.cohortEndEC}
              error={fieldErrors.registrationDate}
            />
          </FormField>
          <FormField id="edit-gender" labelAm="ፆታ" labelEn="Gender" required error={fieldErrors.gender}>
            <select
              id="edit-gender"
              value={form.personal.gender}
              onChange={(event) => updateField('personal', 'gender', event.target.value)}
              className={inputBaseClass}
            >
              <option value="">Select one</option>
              {selectOptions.gender.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </FormField>
          <FormField id="edit-marital-status" labelAm="የጋብቻ ሁኔታ" labelEn="Marital status" required error={fieldErrors.maritalStatus}>
            <select
              id="edit-marital-status"
              value={form.personal.maritalStatus}
              onChange={(event) => updateField('personal', 'maritalStatus', event.target.value)}
              className={inputBaseClass}
            >
              <option value="">Select one</option>
              {selectOptions.maritalStatus.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </FormField>
          <FormField id="edit-registration-type" labelAm="የምዝገባ አይነት" labelEn="Registration type" required error={fieldErrors.registrationType}>
            <select
              id="edit-registration-type"
              value={form.personal.registrationType}
              onChange={(event) => updateField('personal', 'registrationType', event.target.value)}
              className={inputBaseClass}
            >
              <option value="">Select one</option>
              {selectOptions.registrationType.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </FormField>
          <FormField id="edit-confessor-name" labelAm="የንስሐ አባት" labelEn="Confessor" error={fieldErrors.confessorName}>
            <input
              id="edit-confessor-name"
              value={form.personal.confessorName}
              maxLength={FIELD_LIMITS.churchOrPerson}
              onChange={(event) => updateField('personal', 'confessorName', event.target.value)}
              className={inputBaseClass}
            />
          </FormField>
          <FormField id="edit-confessor-phone" labelAm="የንስሐ አባት ስልክ" labelEn="Confessor phone" error={fieldErrors.confessorPhone}>
            <input
              id="edit-confessor-phone"
              type="tel"
              inputMode="tel"
              value={form.personal.confessorPhone}
              maxLength={FIELD_LIMITS.phone}
              onChange={(event) => updatePhone('personal', 'confessorPhone', event.target.value)}
              className={inputBaseClass}
            />
          </FormField>
          <FormField id="edit-emergency-name" labelAm="የአደጋ ጊዜ ተጠሪ" labelEn="Emergency contact" error={fieldErrors.emergencyName}>
            <input
              id="edit-emergency-name"
              value={form.personal.emergencyName}
              maxLength={FIELD_LIMITS.churchOrPerson}
              onChange={(event) => updateField('personal', 'emergencyName', event.target.value)}
              className={inputBaseClass}
            />
          </FormField>
          <FormField id="edit-emergency-relationship" labelAm="ግንኙነት" labelEn="Relationship" error={fieldErrors.emergencyRelationship}>
            <input
              id="edit-emergency-relationship"
              value={form.personal.emergencyRelationship}
              maxLength={FIELD_LIMITS.addressShort}
              onChange={(event) => updateField('personal', 'emergencyRelationship', event.target.value)}
              className={inputBaseClass}
            />
          </FormField>
          <FormField id="edit-emergency-phone" labelAm="የአደጋ ጊዜ ስልክ" labelEn="Emergency phone" error={fieldErrors.emergencyPhone}>
            <input
              id="edit-emergency-phone"
              type="tel"
              inputMode="tel"
              value={form.personal.emergencyPhone}
              maxLength={FIELD_LIMITS.phone}
              onChange={(event) => updatePhone('personal', 'emergencyPhone', event.target.value)}
              className={inputBaseClass}
            />
          </FormField>
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-parchment-border bg-white p-4 shadow-sm sm:p-5">
        <h3 className="text-sm font-bold text-ink">Address</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id="edit-country" labelAm="ሀገር" labelEn="Country" required error={fieldErrors.country}>
            <input id="edit-country" value={form.address.country} maxLength={FIELD_LIMITS.country} onChange={(event) => updateField('address', 'country', event.target.value)} className={inputBaseClass} />
          </FormField>
          <FormField id="edit-region" labelAm="ክልል" labelEn="Region" error={fieldErrors.region}>
            <input id="edit-region" value={form.address.region} maxLength={FIELD_LIMITS.country} onChange={(event) => updateField('address', 'region', event.target.value)} className={inputBaseClass} />
          </FormField>
          <FormField id="edit-zone" labelAm="ዞን" labelEn="Zone" error={fieldErrors.zone}>
            <input id="edit-zone" value={form.address.zone} maxLength={FIELD_LIMITS.country} onChange={(event) => updateField('address', 'zone', event.target.value)} className={inputBaseClass} />
          </FormField>
          <FormField id="edit-city" labelAm="ከተማ" labelEn="City" required error={fieldErrors.city} unverified={member.address.cityUnverified}>
            <SearchableCombobox
              id="edit-city"
              options={REFERENCE_OPTIONS.city}
              value={form.address.city}
              isUnverified={member.address.cityUnverified}
              disabled={member.address.cityUnverified}
              onChange={(value) => updateField('address', 'city', value)}
              error={fieldErrors.city}
              labelHint="City"
            />
          </FormField>
          <FormField id="edit-sub-city" labelAm="ክፍለ ከተማ" labelEn="Sub-city" error={fieldErrors.subCity} unverified={member.address.subCityUnverified}>
            <SearchableCombobox
              id="edit-sub-city"
              options={REFERENCE_OPTIONS.subCity}
              value={form.address.subCity}
              isUnverified={member.address.subCityUnverified}
              disabled={member.address.subCityUnverified}
              onChange={(value) => updateField('address', 'subCity', value)}
              error={fieldErrors.subCity}
              labelHint="Sub-city"
            />
          </FormField>
          <FormField id="edit-woreda" labelAm="ወረዳ" labelEn="Woreda" error={fieldErrors.woreda}>
            <input id="edit-woreda" value={form.address.woreda} maxLength={FIELD_LIMITS.addressShort} onChange={(event) => updateField('address', 'woreda', event.target.value)} className={inputBaseClass} />
          </FormField>
          <FormField id="edit-sefer" labelAm="ሰፈር" labelEn="Sefer" error={fieldErrors.sefer}>
            <input id="edit-sefer" value={form.address.sefer} maxLength={FIELD_LIMITS.sefer} onChange={(event) => updateField('address', 'sefer', event.target.value)} className={inputBaseClass} />
          </FormField>
          <FormField id="edit-house-number" labelAm="የቤት ቁጥር" labelEn="House number" error={fieldErrors.houseNumber}>
            <input id="edit-house-number" value={form.address.houseNumber} maxLength={FIELD_LIMITS.addressShort} onChange={(event) => updateField('address', 'houseNumber', event.target.value)} className={inputBaseClass} />
          </FormField>
          <FormField id="edit-secondary-phone" labelAm="ተጨማሪ ስልክ" labelEn="Secondary phone" error={fieldErrors.secondaryPhone}>
            <input id="edit-secondary-phone" type="tel" inputMode="tel" value={form.address.secondaryPhone} maxLength={FIELD_LIMITS.phone} onChange={(event) => updatePhone('address', 'secondaryPhone', event.target.value)} className={inputBaseClass} />
          </FormField>
        </div>
        {(member.address.cityUnverified || member.address.subCityUnverified) && (
          <p className="text-xs text-ink-muted">Unverified city/sub-city values are read-only here so verification state is not changed accidentally.</p>
        )}
      </section>

      <section className="space-y-4 rounded-xl border border-parchment-border bg-white p-4 shadow-sm sm:p-5">
        <h3 className="text-sm font-bold text-ink">Gubae</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id="edit-gubae-attendance" labelAm="ተሳትፎ" labelEn="Attendance" required error={fieldErrors.willAttend}>
            <select id="edit-gubae-attendance" value={form.gubae.willAttend} onChange={(event) => {
              const willAttend = event.target.value as EditableGubaeInfo['willAttend'];
              setForm((previous) => ({
                ...previous,
                gubae: {
                  ...previous.gubae,
                  willAttend,
                  familyMembersCount: willAttend === 'no' ? 0 : previous.gubae.familyMembersCount,
                },
              }));
              setFieldErrors((previous) => {
                const next = { ...previous };
                delete next.willAttend;
                delete next.familyMembersCount;
                return next;
              });
              setFeedback(null);
              onDirtyChange(true);
            }} className={inputBaseClass}>
              <option value="">Select one</option>
              {GUBAE_ATTENDANCE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.labelAm} / {option.labelEn}</option>)}
            </select>
          </FormField>
          <FormField id="edit-gubae-family-count" labelAm="የቤተሰብ አባላት" labelEn="Family members" error={fieldErrors.familyMembersCount}>
            <input id="edit-gubae-family-count" type="number" min={0} max={FIELD_LIMITS.familyMembersMax} disabled={form.gubae.willAttend === 'no'} value={form.gubae.familyMembersCount} onChange={(event) => updateField('gubae', 'familyMembersCount', Number(event.target.value))} className={`${inputBaseClass} tabular-nums disabled:cursor-not-allowed disabled:bg-parchment`} />
          </FormField>
        </div>
        {member.gubae.formerContacts.length > 0 && (
          <p className="text-xs text-ink-muted">Former Gubae contacts remain unchanged in this edit flow.</p>
        )}
      </section>

      {feedback && (
        <div className={`rounded-lg border px-3.5 py-3 text-sm ${feedback.type === 'ok' ? 'border-forest/30 bg-forest-tint text-forest' : 'border-danger/30 bg-danger-tint text-danger'}`} role={feedback.type === 'ok' ? 'status' : 'alert'}>
          <p>{feedback.text}</p>
          {feedback.conflict && (
            <button type="button" onClick={handleReloadLatest} disabled={reloading} className="mt-2 min-h-[40px] rounded-md border border-danger/40 bg-white px-3 text-xs font-semibold text-danger hover:bg-danger-tint disabled:opacity-60">
              {reloading ? 'Reloading…' : 'Reload latest member data'}
            </button>
          )}
        </div>
      )}

      <div className="no-print sticky bottom-0 z-10 -mx-4 border-t border-parchment-rule bg-white/95 px-4 py-3 shadow-[0_-8px_20px_rgba(19,43,39,0.08)] backdrop-blur sm:-mx-5 sm:px-5">
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          <button type="button" onClick={onCancel} disabled={saving} className="min-h-[44px] rounded-md border border-parchment-rule bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-parchment disabled:opacity-60">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="min-h-[44px] rounded-md bg-maroon px-5 py-2 text-sm font-semibold text-white hover:bg-maroon-light disabled:cursor-not-allowed disabled:opacity-60">
            {saving ? 'Saving…' : 'Save member details'}
          </button>
        </div>
      </div>
    </form>
  );
}
