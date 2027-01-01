'use client';

import { useRef, useState } from 'react';
import { Pencil, Plus, Users } from 'lucide-react';
import { formatEthiopianDate } from '@/lib/ethiopian-calendar';
import {
  FIELD_LIMITS,
  GUBAE_ATTENDANCE_OPTIONS,
  REFERENCE_OPTIONS,
  SCHOOL_INFO,
  normalizeOptionText,
} from '@/lib/reference-data';
import { createUuid } from '@/lib/repository';
import type {
  EducationEntry,
  GubaeContactEntry,
  GubaeInfo,
  ProfessionalEntry,
  SpiritualEducationEntry,
} from '@/lib/types';
import {
  type FieldErrors,
  validateEducationEntry,
  validateGubaeContact,
  validateProfessionalEntry,
  validateSpiritualEntry,
} from '@/lib/validation';
import { DeleteConfirmButton } from '../DeleteConfirmButton';
import { EthiopianDatePicker } from '../EthiopianDatePicker';
import { FormField, inputBaseClass, inputErrorClass } from '../FormField';
import { RecordModal } from '../RecordModal';
import { SearchableCombobox } from '../SearchableCombobox';

/* ---------------- Step 4: Education ---------------- */

interface EducationStepProps {
  entries: EducationEntry[];
  onChange: (entries: EducationEntry[]) => void;
}

export function EducationStep({ entries, onChange }: EducationStepProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EducationEntry | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const saveLockRef = useRef(false);

  const openNew = () => {
    setEditing({
      id: createUuid(),
      level: '',
      field: '',
      fieldUnverified: false,
      institution: '',
      institutionUnverified: false,
      startDate: null,
      endDate: null,
      tillPresent: false,
    });
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (entry: EducationEntry) => {
    setEditing({ ...entry });
    setErrors({});
    setModalOpen(true);
  };

  const saveEntry = () => {
    if (!editing || saveLockRef.current) return;
    const errs = validateEducationEntry(editing);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    saveLockRef.current = true;
    const cleaned: EducationEntry = {
      ...editing,
      field: normalizeOptionText(editing.field).slice(0, FIELD_LIMITS.customOption),
      institution: normalizeOptionText(editing.institution).slice(0, FIELD_LIMITS.customOption),
      endDate: editing.tillPresent ? null : editing.endDate,
    };
    const exists = entries.some((e) => e.id === cleaned.id);
    onChange(
      exists ? entries.map((e) => (e.id === cleaned.id ? cleaned : e)) : [...entries, cleaned]
    );
    setModalOpen(false);
    setEditing(null);
    window.setTimeout(() => {
      saveLockRef.current = false;
    }, 150);
  };

  const removeEntry = (id: string) => {
    onChange(entries.filter((e) => e.id !== id));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-muted">
          እባክዎ የትምህርት ደረጃዎችዎን እና ዝርዝሮችን ያስገቡ (ብዙ መጨመር ይቻላል) / Add one or more education records.
        </p>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-md bg-maroon px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-maroon-light whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>ትምህርት መረጃ / Add</span>
        </button>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-lg border border-dashed border-parchment-rule bg-parchment/50 px-5 py-10 text-center">
          <p className="text-sm font-semibold text-ink">
            ምንም የትምህርት መረጃ አልተገኘም
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            No education records added yet.
          </p>
          <button
            type="button"
            onClick={openNew}
            className="mt-4 inline-flex min-h-[46px] items-center gap-2 rounded-md border border-maroon px-4 py-2 text-sm font-medium text-maroon hover:bg-maroon-tint"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>የመጀመሪያ መረጃዎን ያክሉ / Add first record</span>
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-parchment-border rounded-lg border border-parchment-border bg-white">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-semibold text-ink break-words">
                  {entry.level || '—'}{' '}
                  {entry.field && (
                    <span className="font-normal text-ink-muted">
                      · {entry.field}
                      {entry.fieldUnverified && (
                        <span className="ml-1.5 text-xs font-medium text-gold-dark">
                          (ያልተረጋገጠ / unverified)
                        </span>
                      )}
                    </span>
                  )}
                </p>
                {entry.institution && (
                  <p className="text-sm text-ink-muted break-words">
                    {entry.institution}
                    {entry.institutionUnverified && (
                      <span className="ml-1.5 text-xs font-medium text-gold-dark">
                        (ያልተረጋገጠ / unverified)
                      </span>
                    )}
                  </p>
                )}
                <p className="text-xs text-ink-muted tabular-nums">
                  {formatEthiopianDate(entry.startDate) || '—'} —{' '}
                  {entry.tillPresent
                    ? 'እስከ አሁን (Till Present)'
                    : formatEthiopianDate(entry.endDate) || '—'}
                </p>
              </div>
              <div className="flex flex-wrap shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(entry)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-parchment-rule px-3 py-2 text-xs font-medium text-ink hover:bg-parchment"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  <span>አስተካክል / Edit</span>
                </button>
                <DeleteConfirmButton
                  confirmTextAm="ይህን መረጃ ያጥፉ?"
                  onConfirm={() => removeEntry(entry.id)}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <RecordModal
        open={modalOpen}
        titleAm="የትምህርት መረጃ"
        titleEn="Education Record"
        onClose={() => setModalOpen(false)}
      >
        {editing && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              id="edu-level"
              labelAm="የትምህርት ደረጃ"
              labelEn="Education Level"
              error={errors.level}
              fullWidth
            >
              <select
                id="edu-level"
                value={editing.level}
                onChange={(e) => {
                  setEditing({ ...editing, level: e.target.value });
                  setErrors((prev) => ({ ...prev, level: '' }));
                }}
                className={`${inputBaseClass} ${errors.level ? inputErrorClass : ''}`}
              >
                <option value="">አንዱን ይምረጡ / Select one</option>
                {REFERENCE_OPTIONS.educationLevel.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField
              id="edu-field"
              labelAm="የትምህርት ዘርፍ"
              labelEn="Field of Study"
              hint="ከ117 አማራጮች ይፈልጉ፤ ከሌለ “ሌላ / Add it” ይጠቀሙ / Search 117 options or add unverified."
              unverified={editing.fieldUnverified}
              error={errors.field}
              fullWidth
            >
              <SearchableCombobox
                id="edu-field"
                options={REFERENCE_OPTIONS.educationField}
                value={editing.field}
                isUnverified={editing.fieldUnverified}
                allowCustom
                labelHint="የትምህርት ዘርፍ / Field of Study"
                onChange={(val, unverified) =>
                  setEditing({ ...editing, field: val, fieldUnverified: unverified })
                }
              />
            </FormField>

            <FormField
              id="edu-institution"
              labelAm="የትምህርት ተቋም"
              labelEn="Institution"
              hint="ከ152 ተቋማት ይፈልጉ፤ ከሌለ “ሌላ / Add it” ይጠቀሙ / Search 152 institutions or add unverified."
              unverified={editing.institutionUnverified}
              error={errors.institution}
              fullWidth
            >
              <SearchableCombobox
                id="edu-institution"
                options={REFERENCE_OPTIONS.educationInstitution}
                value={editing.institution}
                isUnverified={editing.institutionUnverified}
                allowCustom
                labelHint="የትምህርት ተቋም / Institution"
                onChange={(val, unverified) =>
                  setEditing({
                    ...editing,
                    institution: val,
                    institutionUnverified: unverified,
                  })
                }
              />
            </FormField>

            <FormField
              id="edu-start"
              labelAm="ትምህርት የጀመሩበት ቀን"
              labelEn="Start Date (E.C.)"
              error={errors.startDate}
              fullWidth
            >
              <EthiopianDatePicker
                id="edu-start"
                value={editing.startDate}
                onChange={(d) => setEditing({ ...editing, startDate: d })}
                minYear={SCHOOL_INFO.birthMinYearEC}
                maxYear={SCHOOL_INFO.cohortEndEC}
                error={errors.startDate}
              />
            </FormField>

            <FormField
              id="edu-end"
              labelAm="ትምህርት ያቋረጡበት ቀን"
              labelEn="End Date (E.C.)"
              error={errors.endDate}
              fullWidth
            >
              <EthiopianDatePicker
                id="edu-end"
                value={editing.endDate}
                onChange={(d) => setEditing({ ...editing, endDate: d })}
                minYear={SCHOOL_INFO.birthMinYearEC}
                maxYear={SCHOOL_INFO.cohortEndEC}
                disabled={editing.tillPresent}
                error={errors.endDate}
              />
            </FormField>

            <label className="flex min-h-[46px] cursor-pointer items-center gap-3 text-sm font-medium text-ink sm:col-span-2">
              <input
                type="checkbox"
                checked={editing.tillPresent}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    tillPresent: e.target.checked,
                    endDate: e.target.checked ? null : editing.endDate,
                  })
                }
                className="h-5 w-5 shrink-0 accent-maroon"
              />
              <span>እስከ አሁን (Till Present)</span>
            </label>

            <div className="flex flex-col-reverse gap-2.5 border-t border-parchment-border pt-4 sm:col-span-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[46px] rounded-md border border-parchment-rule px-5 py-2 text-sm font-medium text-ink hover:bg-parchment"
              >
                ሰርዝ / Cancel
              </button>
              <button
                type="button"
                onClick={saveEntry}
                className="min-h-[46px] rounded-md bg-maroon px-6 py-2 text-sm font-semibold text-white hover:bg-maroon-light"
              >
                አስቀምጥ / Save
              </button>
            </div>
          </div>
        )}
      </RecordModal>
    </div>
  );
}

/* ---------------- Step 5: Spiritual Education ---------------- */

interface SpiritualStepProps {
  entries: SpiritualEducationEntry[];
  onChange: (entries: SpiritualEducationEntry[]) => void;
}

export function SpiritualStep({ entries, onChange }: SpiritualStepProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SpiritualEducationEntry | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const saveLockRef = useRef(false);

  const openNew = () => {
    setEditing({
      id: createUuid(),
      spiritualEducation: '',
      spiritualEducationUnverified: false,
      place: '',
      placeUnverified: false,
      startDate: null,
      endDate: null,
      grantedBy: '',
      grantedByUnverified: false,
    });
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (entry: SpiritualEducationEntry) => {
    setEditing({ ...entry });
    setErrors({});
    setModalOpen(true);
  };

  const saveEntry = () => {
    if (!editing || saveLockRef.current) return;
    const errs = validateSpiritualEntry(editing);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    saveLockRef.current = true;
    const cleaned: SpiritualEducationEntry = {
      ...editing,
      spiritualEducation: normalizeOptionText(editing.spiritualEducation).slice(
        0,
        FIELD_LIMITS.customOption
      ),
      place: normalizeOptionText(editing.place).slice(0, FIELD_LIMITS.customOption),
      grantedBy: normalizeOptionText(editing.grantedBy).slice(0, FIELD_LIMITS.customOption),
    };
    const exists = entries.some((e) => e.id === cleaned.id);
    onChange(
      exists ? entries.map((e) => (e.id === cleaned.id ? cleaned : e)) : [...entries, cleaned]
    );
    setModalOpen(false);
    setEditing(null);
    window.setTimeout(() => {
      saveLockRef.current = false;
    }, 150);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-muted">
          እባክዎ የመንፈሳዊ ትምህርት ዝርዝሮችን እና ልምዶችን ያስገቡ / Add spiritual education records.
        </p>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-md bg-maroon px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-light whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>መንፈሳዊ ትምህርት / Add</span>
        </button>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-lg border border-dashed border-parchment-rule bg-parchment/50 px-5 py-10 text-center">
          <p className="text-sm font-semibold text-ink">
            ምንም የመንፈሳዊ ትምህርት መረጃ አልተገኘም
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            No spiritual education records added yet.
          </p>
          <button
            type="button"
            onClick={openNew}
            className="mt-4 inline-flex min-h-[46px] items-center gap-2 rounded-md border border-maroon px-4 py-2 text-sm font-medium text-maroon hover:bg-maroon-tint"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>የመጀመሪያ መረጃዎን ያክሉ / Add first record</span>
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-parchment-border rounded-lg border border-parchment-border bg-white">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-semibold text-ink break-words">
                  {entry.spiritualEducation || '—'}
                  {entry.spiritualEducationUnverified && (
                    <span className="ml-1.5 text-xs font-medium text-gold-dark">
                      (ያልተረጋገጠ / unverified)
                    </span>
                  )}
                </p>
                {entry.place && (
                  <p className="text-sm text-ink-muted break-words">
                    {entry.place}
                    {entry.placeUnverified && (
                      <span className="ml-1.5 text-xs font-medium text-gold-dark">
                        (ያልተረጋገጠ / unverified)
                      </span>
                    )}
                  </p>
                )}
                {entry.grantedBy && (
                  <p className="text-xs text-ink-muted break-words">
                    መንፈሳዊ ማዕረጉን የሰጡት: {entry.grantedBy}
                    {entry.grantedByUnverified && (
                      <span className="ml-1.5 text-xs font-medium text-gold-dark">
                        (ያልተረጋገጠ / unverified)
                      </span>
                    )}
                  </p>
                )}
                <p className="text-xs text-ink-muted tabular-nums">
                  {formatEthiopianDate(entry.startDate) || '—'} —{' '}
                  {formatEthiopianDate(entry.endDate) || '—'}
                </p>
              </div>
              <div className="flex flex-wrap shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(entry)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-parchment-rule px-3 py-2 text-xs font-medium text-ink hover:bg-parchment"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  <span>አስተካክል / Edit</span>
                </button>
                <DeleteConfirmButton
                  confirmTextAm="ይህን መረጃ ያጥፉ?"
                  onConfirm={() => onChange(entries.filter((e) => e.id !== entry.id))}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <RecordModal
        open={modalOpen}
        titleAm="የመንፈሳዊ ትምህርት መረጃ"
        titleEn="Spiritual Education Record"
        onClose={() => setModalOpen(false)}
      >
        {editing && (
          <div className="grid grid-cols-1 gap-4">
            <FormField
              id="spir-education"
              labelAm="መንፈሳዊ ትምህርት"
              labelEn="Spiritual Education"
              unverified={editing.spiritualEducationUnverified}
              error={errors.spiritualEducation}
            >
              <SearchableCombobox
                id="spir-education"
                options={REFERENCE_OPTIONS.spiritualEducation}
                value={editing.spiritualEducation}
                isUnverified={editing.spiritualEducationUnverified}
                allowCustom
                labelHint="መንፈሳዊ ትምህርት / Spiritual Education"
                onChange={(val, unverified) => {
                  setEditing({
                    ...editing,
                    spiritualEducation: val,
                    spiritualEducationUnverified: unverified,
                  });
                  setErrors((prev) => ({ ...prev, spiritualEducation: '' }));
                }}
              />
            </FormField>

            <FormField
              id="spir-place"
              labelAm="መንፈሳዊ ትምህርት የተማሩበት አጥቢያ / ገዳም"
              labelEn="Parish / Monastery"
              unverified={editing.placeUnverified}
              error={errors.place}
            >
              <SearchableCombobox
                id="spir-place"
                options={REFERENCE_OPTIONS.spiritualPlace}
                value={editing.place}
                isUnverified={editing.placeUnverified}
                allowCustom
                labelHint="አጥቢያ / ገዳም / Parish or Monastery"
                onChange={(val, unverified) =>
                  setEditing({ ...editing, place: val, placeUnverified: unverified })
                }
              />
            </FormField>

            <FormField
              id="spir-start"
              labelAm="ትምህርት የጀመሩበት ቀን"
              labelEn="Start Date (E.C.)"
            >
              <EthiopianDatePicker
                id="spir-start"
                value={editing.startDate}
                onChange={(d) => setEditing({ ...editing, startDate: d })}
                minYear={SCHOOL_INFO.birthMinYearEC}
                maxYear={SCHOOL_INFO.cohortEndEC}
              />
            </FormField>

            <FormField
              id="spir-end"
              labelAm="ትምህርት ያቋረጡበት ቀን"
              labelEn="End Date (E.C.)"
              error={errors.endDate}
            >
              <EthiopianDatePicker
                id="spir-end"
                value={editing.endDate}
                onChange={(d) => setEditing({ ...editing, endDate: d })}
                minYear={SCHOOL_INFO.birthMinYearEC}
                maxYear={SCHOOL_INFO.cohortEndEC}
                error={errors.endDate}
              />
            </FormField>

            <FormField
              id="spir-teacher"
              labelAm="መንፈሳዊ ማዕረጉን የሰጡት"
              labelEn="Granted By"
              hint="ከ45 አማራጮች ይፈልጉ፤ ከሌለ “ሌላ / Add it” ይጠቀሙ / Search 45 options or add unverified."
              unverified={editing.grantedByUnverified}
              error={errors.grantedBy}
            >
              <SearchableCombobox
                id="spir-teacher"
                options={REFERENCE_OPTIONS.spiritualTeacher}
                value={editing.grantedBy}
                isUnverified={editing.grantedByUnverified}
                allowCustom
                labelHint="መንፈሳዊ ማዕረጉን የሰጡት / Granted By"
                onChange={(val, unverified) =>
                  setEditing({
                    ...editing,
                    grantedBy: val,
                    grantedByUnverified: unverified,
                  })
                }
              />
            </FormField>

            <div className="flex flex-col-reverse gap-2.5 border-t border-parchment-border pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[46px] rounded-md border border-parchment-rule px-5 py-2 text-sm font-medium text-ink hover:bg-parchment"
              >
                ሰርዝ / Cancel
              </button>
              <button
                type="button"
                onClick={saveEntry}
                className="min-h-[46px] rounded-md bg-maroon px-6 py-2 text-sm font-semibold text-white hover:bg-maroon-light"
              >
                አስቀምጥ / Save
              </button>
            </div>
          </div>
        )}
      </RecordModal>
    </div>
  );
}

/* ---------------- Step 6: Professional ---------------- */

interface ProfessionalStepProps {
  entries: ProfessionalEntry[];
  onChange: (entries: ProfessionalEntry[]) => void;
}

export function ProfessionalStep({ entries, onChange }: ProfessionalStepProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProfessionalEntry | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const saveLockRef = useRef(false);

  const openNew = () => {
    setEditing({
      id: createUuid(),
      occupation: '',
      employer: '',
      role: '',
      workLocation: '',
      startDate: null,
      endDate: null,
      currentlyWorking: false,
    });
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (entry: ProfessionalEntry) => {
    setEditing({ ...entry });
    setErrors({});
    setModalOpen(true);
  };

  const saveEntry = () => {
    if (!editing || saveLockRef.current) return;
    const errs = validateProfessionalEntry(editing);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    saveLockRef.current = true;
    const cleaned: ProfessionalEntry = {
      ...editing,
      occupation: normalizeOptionText(editing.occupation).slice(0, FIELD_LIMITS.occupationOrRole),
      employer: normalizeOptionText(editing.employer).slice(0, FIELD_LIMITS.employer),
      role: normalizeOptionText(editing.role).slice(0, FIELD_LIMITS.occupationOrRole),
      workLocation: normalizeOptionText(editing.workLocation).slice(0, FIELD_LIMITS.workLocation),
      endDate: editing.currentlyWorking ? null : editing.endDate,
    };
    const exists = entries.some((e) => e.id === cleaned.id);
    onChange(
      exists ? entries.map((e) => (e.id === cleaned.id ? cleaned : e)) : [...entries, cleaned]
    );
    setModalOpen(false);
    setEditing(null);
    window.setTimeout(() => {
      saveLockRef.current = false;
    }, 150);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-ink-muted">
            እባክዎ የሥራ ዝርዝሮችን እና ሙያዊ ልምዶችን ያስገቡ / Add work and professional experience.
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            ማስታወሻ፡ እነዚህ መስኮች ከማጣቀሻው ፋይል እንደ ግምታዊ (estimated) የተመዘገቡ ናቸው።
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-md bg-maroon px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-light whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>የሥራ መረጃ / Add</span>
        </button>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-lg border border-dashed border-parchment-rule bg-parchment/50 px-5 py-10 text-center">
          <p className="text-sm font-semibold text-ink">
            ምንም የሥራ መረጃ አልተገኘም
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            No professional records added yet.
          </p>
          <button
            type="button"
            onClick={openNew}
            className="mt-4 inline-flex min-h-[46px] items-center gap-2 rounded-md border border-maroon px-4 py-2 text-sm font-medium text-maroon hover:bg-maroon-tint"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>የመጀመሪያ መረጃዎን ያክሉ / Add first record</span>
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-parchment-border rounded-lg border border-parchment-border bg-white">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-semibold text-ink break-words">
                  {entry.role || entry.occupation || '—'}
                  {entry.role && entry.occupation && (
                    <span className="font-normal text-ink-muted"> · {entry.occupation}</span>
                  )}
                </p>
                <p className="text-sm text-ink-muted break-words">
                  {[entry.employer, entry.workLocation].filter(Boolean).join(' · ') || '—'}
                </p>
                <p className="text-xs text-ink-muted tabular-nums">
                  {formatEthiopianDate(entry.startDate) || '—'} —{' '}
                  {entry.currentlyWorking
                    ? 'አሁንም በሥራ ላይ (Currently working)'
                    : formatEthiopianDate(entry.endDate) || '—'}
                </p>
              </div>
              <div className="flex flex-wrap shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(entry)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-parchment-rule px-3 py-2 text-xs font-medium text-ink hover:bg-parchment"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  <span>አስተካክል / Edit</span>
                </button>
                <DeleteConfirmButton
                  confirmTextAm="ይህን መረጃ ያጥፉ?"
                  onConfirm={() => onChange(entries.filter((e) => e.id !== entry.id))}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <RecordModal
        open={modalOpen}
        titleAm="የሥራ መረጃ"
        titleEn="Professional Information"
        subtitle="Estimated fields from reference HTML — customizable later."
        onClose={() => setModalOpen(false)}
      >
        {editing && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              id="pro-occupation"
              labelAm="ሙያ"
              labelEn="Occupation or profession"
              error={errors.occupation}
            >
              <input
                id="pro-occupation"
                type="text"
                maxLength={FIELD_LIMITS.occupationOrRole}
                value={editing.occupation}
                onChange={(e) => {
                  setEditing({ ...editing, occupation: e.target.value });
                  setErrors((prev) => ({ ...prev, occupation: '' }));
                }}
                className={`${inputBaseClass} ${errors.occupation ? inputErrorClass : ''}`}
              />
            </FormField>

            <FormField
              id="pro-employer"
              labelAm="ቀጣሪ / ተቋም"
              labelEn="Employer or organization"
              error={errors.employer}
            >
              <input
                id="pro-employer"
                type="text"
                maxLength={FIELD_LIMITS.employer}
                value={editing.employer}
                onChange={(e) => setEditing({ ...editing, employer: e.target.value })}
                className={inputBaseClass}
              />
            </FormField>

            <FormField
              id="pro-role"
              labelAm="የሥራ ድርሻ"
              labelEn="Job title or role"
              error={errors.role}
            >
              <input
                id="pro-role"
                type="text"
                maxLength={FIELD_LIMITS.occupationOrRole}
                value={editing.role}
                onChange={(e) => setEditing({ ...editing, role: e.target.value })}
                className={inputBaseClass}
              />
            </FormField>

            <FormField
              id="pro-location"
              labelAm="የሥራ ቦታ"
              labelEn="Work location"
              error={errors.workLocation}
            >
              <input
                id="pro-location"
                type="text"
                maxLength={FIELD_LIMITS.workLocation}
                value={editing.workLocation}
                onChange={(e) => setEditing({ ...editing, workLocation: e.target.value })}
                className={inputBaseClass}
              />
            </FormField>

            <FormField
              id="pro-start"
              labelAm="የጀመሩበት ቀን"
              labelEn="Start date (E.C.)"
              fullWidth
            >
              <EthiopianDatePicker
                id="pro-start"
                value={editing.startDate}
                onChange={(d) => setEditing({ ...editing, startDate: d })}
                minYear={SCHOOL_INFO.birthMinYearEC}
                maxYear={SCHOOL_INFO.cohortEndEC}
              />
            </FormField>

            <FormField
              id="pro-end"
              labelAm="ያበቃበት ቀን"
              labelEn="End date (E.C.)"
              error={errors.endDate}
              fullWidth
            >
              <EthiopianDatePicker
                id="pro-end"
                value={editing.endDate}
                onChange={(d) => setEditing({ ...editing, endDate: d })}
                minYear={SCHOOL_INFO.birthMinYearEC}
                maxYear={SCHOOL_INFO.cohortEndEC}
                disabled={editing.currentlyWorking}
                error={errors.endDate}
              />
            </FormField>

            <label className="flex min-h-[46px] cursor-pointer items-center gap-3 text-sm font-medium text-ink sm:col-span-2">
              <input
                type="checkbox"
                checked={editing.currentlyWorking}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    currentlyWorking: e.target.checked,
                    endDate: e.target.checked ? null : editing.endDate,
                  })
                }
                className="h-5 w-5 shrink-0 accent-maroon"
              />
              <span>አሁንም እዚህ እየሠራሁ ነው / Currently working here</span>
            </label>

            <div className="flex flex-col-reverse gap-2.5 border-t border-parchment-border pt-4 sm:col-span-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[46px] rounded-md border border-parchment-rule px-5 py-2 text-sm font-medium text-ink hover:bg-parchment"
              >
                ሰርዝ / Cancel
              </button>
              <button
                type="button"
                onClick={saveEntry}
                className="min-h-[46px] rounded-md bg-maroon px-6 py-2 text-sm font-semibold text-white hover:bg-maroon-light"
              >
                አስቀምጥ / Save
              </button>
            </div>
          </div>
        )}
      </RecordModal>
    </div>
  );
}

/* ---------------- Step 7: Gubae ---------------- */

interface GubaeStepProps {
  value: GubaeInfo;
  onChange: (next: GubaeInfo) => void;
  errors: FieldErrors;
}

export function GubaeStep({ value, onChange, errors }: GubaeStepProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GubaeContactEntry | null>(null);
  const [contactErrors, setContactErrors] = useState<FieldErrors>({});
  const saveLockRef = useRef(false);

  const openNewContact = () => {
    setEditing({ id: createUuid(), name: '', phone: '' });
    setContactErrors({});
    setModalOpen(true);
  };

  const openEditContact = (entry: GubaeContactEntry) => {
    setEditing({ ...entry });
    setContactErrors({});
    setModalOpen(true);
  };

  const saveContact = () => {
    if (!editing || saveLockRef.current) return;
    const errs = validateGubaeContact(editing);
    if (Object.keys(errs).length > 0) {
      setContactErrors(errs);
      return;
    }
    saveLockRef.current = true;
    const cleaned: GubaeContactEntry = {
      ...editing,
      name: normalizeOptionText(editing.name).slice(0, FIELD_LIMITS.name),
      phone: editing.phone.trim().slice(0, FIELD_LIMITS.phone),
    };
    const exists = value.formerContacts.some((c) => c.id === cleaned.id);
    onChange({
      ...value,
      formerContacts: exists
        ? value.formerContacts.map((c) => (c.id === cleaned.id ? cleaned : c))
        : [...value.formerContacts, cleaned],
    });
    setModalOpen(false);
    setEditing(null);
    window.setTimeout(() => {
      saveLockRef.current = false;
    }, 150);
  };

  return (
    <div className="space-y-6">
      <FormField
        id="gubae-attend"
        labelAm="በጉባኤው ይሳተፋሉ?"
        labelEn="Will you attend the Gubae?"
        required
        error={errors.willAttend}
      >
        <div
          id="gubae-attend"
          role="radiogroup"
          aria-required="true"
          className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          {GUBAE_ATTENDANCE_OPTIONS.map((opt) => {
            const selected = value.willAttend === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() =>
                  onChange({
                    ...value,
                    willAttend: opt.value,
                    familyMembersCount: opt.value === 'no' ? 0 : value.familyMembersCount,
                  })
                }
                className={`flex min-h-[52px] items-center justify-center gap-2 rounded-md border px-4 py-3 text-sm font-semibold transition-colors ${
                  selected
                    ? 'border-maroon bg-maroon text-white'
                    : 'border-parchment-rule bg-white text-ink hover:bg-parchment'
                }`}
              >
                <span>{opt.labelAm}</span>
                <span className={selected ? 'text-parchment/90 font-normal' : 'text-ink-muted font-normal'}>
                  / {opt.labelEn}
                </span>
              </button>
            );
          })}
        </div>
      </FormField>

      <FormField
        id="gubae-family-count"
        labelAm="ከእርስዎ ጋር የሚመጡ የቤተሰብ አባላት ብዛት"
        labelEn="Number of family members coming"
        hint="እርስዎን ሳይጨምር የሚመጡ የቤተሰብ አባላት ብዛት / Excluding yourself (0–50)."
        error={errors.familyMembersCount}
      >
        <div className="flex max-w-[230px] items-center gap-2">
          <button
            type="button"
            aria-label="Decrease family count"
            disabled={value.familyMembersCount <= 0}
            onClick={() =>
              onChange({
                ...value,
                familyMembersCount: Math.max(0, value.familyMembersCount - 1),
              })
            }
            className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-md border border-parchment-rule bg-white text-lg font-semibold text-ink hover:bg-parchment disabled:opacity-40"
          >
            −
          </button>
          <input
            id="gubae-family-count"
            type="number"
            inputMode="numeric"
            min={0}
            max={FIELD_LIMITS.familyMembersMax}
            value={value.familyMembersCount}
            onChange={(e) => {
              const num = Number(e.target.value);
              onChange({
                ...value,
                familyMembersCount: Number.isNaN(num)
                  ? 0
                  : Math.max(0, Math.min(FIELD_LIMITS.familyMembersMax, Math.trunc(num))),
              });
            }}
            className={`${inputBaseClass} text-center font-semibold tabular-nums`}
          />
          <button
            type="button"
            aria-label="Increase family count"
            disabled={value.familyMembersCount >= FIELD_LIMITS.familyMembersMax}
            onClick={() =>
              onChange({
                ...value,
                familyMembersCount: Math.min(
                  FIELD_LIMITS.familyMembersMax,
                  value.familyMembersCount + 1
                ),
              })
            }
            className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-md border border-parchment-rule bg-white text-lg font-semibold text-ink hover:bg-parchment disabled:opacity-40"
          >
            +
          </button>
        </div>
      </FormField>

      <div className="border-t border-parchment-border pt-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <Users className="h-4 w-4 text-maroon" aria-hidden="true" />
              <span>ሊገናኙ የሚገባቸው የቀድሞ አባላት</span>
              <span className="font-normal text-ink-muted">/ Former members to contact</span>
            </h3>
            <p className="mt-1 text-xs text-ink-muted">
              ከሰንበት ትምህርት ቤቱ ጋር መገናኘት የሚችሉ የቀድሞ አባላትን ስምና ስልክ ያክሉ (አማራጭ) / Optional referral contacts.
            </p>
          </div>
          <button
            type="button"
            onClick={openNewContact}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-md border border-maroon px-4 py-2 text-sm font-semibold text-maroon hover:bg-maroon-tint whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>አባል ያክሉ / Add Contact</span>
          </button>
        </div>

        {value.formerContacts.length === 0 ? (
          <p className="mt-4 rounded-md border border-dashed border-parchment-rule bg-parchment/50 px-4 py-6 text-center text-xs text-ink-muted">
            ምንም የቀድሞ አባል መረጃ አልተጨመረም / No former member contacts added yet.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-parchment-border rounded-lg border border-parchment-border bg-white">
            {value.formerContacts.map((c) => (
              <li
                key={c.id}
                className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink break-words">{c.name}</p>
                  <p className="text-xs text-ink-muted tabular-nums">{c.phone}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditContact(c)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-parchment-rule px-3 text-xs font-medium text-ink hover:bg-parchment"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    <span>አስተካክል / Edit</span>
                  </button>
                  <DeleteConfirmButton
                    confirmTextAm="ያጥፉ?"
                    onConfirm={() =>
                      onChange({
                        ...value,
                        formerContacts: value.formerContacts.filter((x) => x.id !== c.id),
                      })
                    }
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <RecordModal
        open={modalOpen}
        titleAm="የቀድሞ አባል መገኛ"
        titleEn="Former Member Contact"
        onClose={() => setModalOpen(false)}
      >
        {editing && (
          <div className="space-y-4">
            <FormField
              id="gc-name"
              labelAm="ሙሉ ስም"
              labelEn="Full Name"
              required
              error={contactErrors.name}
            >
              <input
                id="gc-name"
                type="text"
                maxLength={FIELD_LIMITS.name}
                value={editing.name}
                onChange={(e) => {
                  setEditing({ ...editing, name: e.target.value });
                  setContactErrors((prev) => ({ ...prev, name: '' }));
                }}
                placeholder="ስም ያስገቡ"
                className={`${inputBaseClass} ${contactErrors.name ? inputErrorClass : ''}`}
              />
            </FormField>

            <FormField
              id="gc-phone"
              labelAm="ስልክ ቁጥር"
              labelEn="Phone Number"
              required
              hint="+251 9XXXXXXXX / +251 7XXXXXXXX / 09XXXXXXXX / 07XXXXXXXX"
              error={contactErrors.phone}
            >
              <input
                id="gc-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={FIELD_LIMITS.phone}
                value={editing.phone}
                onChange={(e) => {
                  setEditing({ ...editing, phone: e.target.value });
                  setContactErrors((prev) => ({ ...prev, phone: '' }));
                }}
                placeholder="+251 9XXXXXXXX ወይም 09XXXXXXXX"
                className={`${inputBaseClass} tabular-nums ${contactErrors.phone ? inputErrorClass : ''}`}
              />
            </FormField>

            <div className="flex flex-col-reverse gap-2.5 border-t border-parchment-border pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[46px] rounded-md border border-parchment-rule px-5 py-2 text-sm font-medium text-ink hover:bg-parchment"
              >
                ሰርዝ / Cancel
              </button>
              <button
                type="button"
                onClick={saveContact}
                className="min-h-[46px] rounded-md bg-maroon px-6 py-2 text-sm font-semibold text-white hover:bg-maroon-light"
              >
                አስቀምጥ / Save
              </button>
            </div>
          </div>
        )}
      </RecordModal>
    </div>
  );
}
