'use client';

import { AlertCircle, CheckCircle2, Pencil } from 'lucide-react';
import { formatEthiopianDate } from '@/lib/ethiopian-calendar';
import { formatBytes } from '@/lib/media';
import { GUBAE_ATTENDANCE_OPTIONS, SCHOOL_INFO } from '@/lib/reference-data';
import type { RegistrationDraft } from '@/lib/types';
import type { FieldErrors } from '@/lib/validation';

interface WizardReviewStepProps {
  draft: RegistrationDraft;
  onJumpToStep: (step: number) => void;
  onToggleConsent: (checked: boolean) => void;
  error?: string;
  stepErrors: Record<number, FieldErrors>;
}

function ReviewSection({
  step,
  titleAm,
  titleEn,
  hasError,
  onEdit,
  children,
}: {
  step: number;
  titleAm: string;
  titleEn: string;
  hasError?: boolean;
  onEdit: (s: number) => void;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`border-b border-parchment-border pb-5 last:border-b-0 ${hasError ? 'rounded-md border border-danger/50 bg-danger-tint/40 p-4' : ''}`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h3 className="min-w-0 break-words text-sm font-bold text-maroon">
          {step}. {titleAm}{' '}
          <span className="font-normal text-ink-muted">/ {titleEn}</span>
          {hasError && (
            <span className="ml-2 text-xs font-semibold text-danger">
              (ያልተሟላ / Missing required fields)
            </span>
          )}
        </h3>
        <button
          type="button"
          onClick={() => onEdit(step)}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-md border border-parchment-rule bg-white px-3 py-1.5 text-xs font-medium text-ink hover:bg-parchment"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          <span>አስተካክል / Edit</span>
        </button>
      </div>
      {children}
    </section>
  );
}

function ReviewRow({ label, value, unverified }: { label: string; value?: string | number | null; unverified?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="text-sm font-medium text-ink break-words">
        {value !== '' && value !== null && value !== undefined ? String(value) : '—'}
        {unverified && value && (
          <span className="ml-1.5 text-xs font-medium text-gold-dark">
            (ያልተረጋገጠ / unverified)
          </span>
        )}
      </dd>
    </div>
  );
}

export function WizardReviewStep({
  draft,
  onJumpToStep,
  onToggleConsent,
  error,
  stepErrors,
}: WizardReviewStepProps) {
  const attendanceLabel =
    GUBAE_ATTENDANCE_OPTIONS.find((o) => o.value === draft.gubae.willAttend);

  const unverifiedItems: string[] = [];
  if (draft.address.cityUnverified && draft.address.city) {
    unverifiedItems.push(`ከተማ / City: ${draft.address.city}`);
  }
  if (draft.address.subCityUnverified && draft.address.subCity) {
    unverifiedItems.push(`ክፍለ ከተማ / Sub city: ${draft.address.subCity}`);
  }
  draft.education.forEach((e) => {
    if (e.fieldUnverified && e.field) unverifiedItems.push(`የትምህርት ዘርፍ: ${e.field}`);
    if (e.institutionUnverified && e.institution) unverifiedItems.push(`ተቋም: ${e.institution}`);
  });
  draft.spiritual.forEach((s) => {
    if (s.spiritualEducationUnverified && s.spiritualEducation) {
      unverifiedItems.push(`መንፈሳዊ ትምህርት: ${s.spiritualEducation}`);
    }
    if (s.placeUnverified && s.place) unverifiedItems.push(`አጥቢያ/ገዳም: ${s.place}`);
    if (s.grantedByUnverified && s.grantedBy) unverifiedItems.push(`ማዕረግ የሰጡት: ${s.grantedBy}`);
  });

  return (
    <div className="space-y-6">
      <div className="rounded-md border border-parchment-border bg-parchment/60 p-4 text-sm text-ink">
        <p className="font-semibold">
          ከማስረከብዎ በፊት መረጃዎችዎን በጥንቃቄ ይፈትሹ / Please review all details before submitting.
        </p>
        <p className="mt-1 text-xs text-ink-muted">
          አዲስ ምዝገባዎች በአስተዳዳሪ እስኪረጋገጡ ድረስ &ldquo;Inactive&rdquo; ሆነው ይቆያሉ / New registrations start as Inactive until verified by an administrator.
        </p>
      </div>

      {unverifiedItems.length > 0 && (
        <div className="rounded-md border border-gold bg-gold-soft/40 p-4 text-sm">
          <p className="font-semibold text-ink">
            በአስተዳዳሪ የሚረጋገጡ አዲስ የተጨመሩ አማራጮች ({unverifiedItems.length}) / Custom unverified entries:
          </p>
          <ul className="mt-2 list-disc pl-5 text-xs text-ink-muted space-y-1">
            {unverifiedItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-5">
        <ReviewSection
          step={1}
          titleAm="የመለያ መረጃ"
          titleEn="Account"
          hasError={Object.keys(stepErrors[1] ?? {}).length > 0}
          onEdit={onJumpToStep}
        >
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ReviewRow label="ስም / First Name" value={draft.account.name} />
            <ReviewRow label="የአባት ስም / Father's Name" value={draft.account.fatherName} />
            <ReviewRow label="ኢሜይል / Email" value={draft.account.email} />
            <ReviewRow label="ስልክ ቁጥር / Phone" value={draft.account.phone} />
          </dl>
        </ReviewSection>

        <ReviewSection
          step={2}
          titleAm="የግል መረጃ"
          titleEn="Personal"
          hasError={Object.keys(stepErrors[2] ?? {}).length > 0}
          onEdit={onJumpToStep}
        >
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ReviewRow label="የአያት ስም / Grandfather's Name" value={draft.personal.grandfatherName} />
            <ReviewRow label="ማዕረግ / Title" value={draft.personal.rank} />
            <ReviewRow label="የእናት ሙሉ ስም / Mother's Full Name" value={draft.personal.motherFullName} />
            <ReviewRow label="የአባልነት አይነት / Membership Type" value={draft.membershipType} />
            <ReviewRow
              label="የትውልድ ቀን / Birth Date (E.C.)"
              value={formatEthiopianDate(draft.personal.birthDate, { includeGregorian: true, includeEnglish: true })}
            />
            <ReviewRow label="የክርስትና ስም / Baptism Name" value={draft.personal.baptismName} />
            <ReviewRow label="ክርስትና የተነሱበት ቤተክርስቲያን / Baptism Church" value={draft.personal.baptismChurch} />
            <ReviewRow
              label="የአባልነት ምዝገባ ቀን / Registration Date (E.C.)"
              value={formatEthiopianDate(draft.personal.registrationDate, { includeGregorian: true, includeEnglish: true })}
            />
            <ReviewRow label="ፆታ / Gender" value={draft.personal.gender} />
            <ReviewRow label="የጋብቻ ሁኔታ / Marital Status" value={draft.personal.maritalStatus} />
            <ReviewRow label="የምዝገባ አይነት / Registration Type" value={draft.personal.registrationType} />
            <ReviewRow
              label="የግል ፎቶ / Photo"
              value={draft.personal.photo ? `${draft.personal.photo.fileName} (${formatBytes(draft.personal.photo.sizeBytes)})` : ''}
            />
            <ReviewRow
              label="ፎርም / Uploaded Form"
              value={draft.personal.formFile ? `${draft.personal.formFile.fileName} (${formatBytes(draft.personal.formFile.sizeBytes)})` : ''}
            />
            <ReviewRow label="የንስሐ አባት ስም / Confessor Father" value={draft.personal.confessorName} />
            <ReviewRow label="የንስሐ አባት ስልክ / Confessor Phone" value={draft.personal.confessorPhone} />
            <ReviewRow label="የአደጋ ጊዜ ተጠሪ / Emergency Contact" value={draft.personal.emergencyName} />
            <ReviewRow label="ግንኙነት / Relationship" value={draft.personal.emergencyRelationship} />
            <ReviewRow label="የአደጋ ጊዜ ተጠሪ ስልክ / Emergency Phone" value={draft.personal.emergencyPhone} />
          </dl>
        </ReviewSection>

        <ReviewSection
          step={3}
          titleAm="አድራሻ"
          titleEn="Address"
          hasError={Object.keys(stepErrors[3] ?? {}).length > 0}
          onEdit={onJumpToStep}
        >
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ReviewRow label="ሀገር / Country" value={draft.address.country} />
            <ReviewRow label="Region" value={draft.address.region ?? ''} />
            <ReviewRow label="Zone / City Administration" value={draft.address.zone ?? ''} />
            <ReviewRow label="ከተማ / City" value={draft.address.city} unverified={draft.address.cityUnverified} />
            <ReviewRow label="ክፍለ ከተማ / Sub City" value={draft.address.subCity} unverified={draft.address.subCityUnverified} />
            <ReviewRow label="ወረዳ / Woreda" value={draft.address.woreda} />
            <ReviewRow label="ሰፈር / Sefer" value={draft.address.sefer} />
            <ReviewRow label="የቤት ቁጥር / House Number" value={draft.address.houseNumber} />
            <ReviewRow label="ተጨማሪ ስልክ / Secondary Phone" value={draft.address.secondaryPhone} />
          </dl>
        </ReviewSection>

        <ReviewSection step={4} titleAm="የትምህርት መረጃዎች" titleEn="Education" onEdit={onJumpToStep}>
          {draft.education.length === 0 ? (
            <p className="text-sm text-ink-muted">ምንም አልተጨመረም / None added.</p>
          ) : (
            <ul className="space-y-2 text-sm text-ink">
              {draft.education.map((e) => (
                <li key={e.id}>
                  <strong>{e.level || '—'}</strong> · {e.field || '—'}
                  {e.fieldUnverified && <span className="ml-1 text-xs text-gold-dark">(unverified)</span>} — {e.institution || '—'}
                  {e.institutionUnverified && <span className="ml-1 text-xs text-gold-dark">(unverified)</span>}
                </li>
              ))}
            </ul>
          )}
        </ReviewSection>

        <ReviewSection step={5} titleAm="መንፈሳዊ ትምህርት" titleEn="Spiritual Education" onEdit={onJumpToStep}>
          {draft.spiritual.length === 0 ? (
            <p className="text-sm text-ink-muted">ምንም አልተጨመረም / None added.</p>
          ) : (
            <ul className="space-y-2 text-sm text-ink">
              {draft.spiritual.map((s) => (
                <li key={s.id}>
                  <strong>{s.spiritualEducation || '—'}</strong>
                  {s.spiritualEducationUnverified && <span className="ml-1 text-xs text-gold-dark">(unverified)</span>} · {s.place || '—'}
                  {s.placeUnverified && <span className="ml-1 text-xs text-gold-dark">(unverified)</span>}
                  {s.grantedBy && ` — ${s.grantedBy}`}
                </li>
              ))}
            </ul>
          )}
        </ReviewSection>

        <ReviewSection step={6} titleAm="የሥራ መረጃዎች" titleEn="Professional" onEdit={onJumpToStep}>
          {draft.professional.length === 0 ? (
            <p className="text-sm text-ink-muted">ምንም አልተጨመረም / None added.</p>
          ) : (
            <ul className="space-y-2 text-sm text-ink">
              {draft.professional.map((p) => (
                <li key={p.id}>
                  <strong>{p.role || p.occupation || '—'}</strong> · {p.employer || '—'} ({p.workLocation || '—'})
                </li>
              ))}
            </ul>
          )}
        </ReviewSection>

        <ReviewSection
          step={7}
          titleAm="ጉባኤ"
          titleEn="Gubae"
          hasError={Object.keys(stepErrors[7] ?? {}).length > 0}
          onEdit={onJumpToStep}
        >
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ReviewRow
              label="በጉባኤው ይሳተፋሉ / Will attend"
              value={attendanceLabel ? `${attendanceLabel.labelAm} (${attendanceLabel.labelEn})` : ''}
            />
            <ReviewRow
              label="የቤተሰብ አባላት ብዛት / Family members coming"
              value={draft.gubae.familyMembersCount}
            />
          </dl>
          {draft.gubae.formerContacts.length > 0 && (
            <div className="mt-3">
              <p className="text-xs text-ink-muted">ሊገናኙ የሚገባቸው የቀድሞ አባላት / Former members to contact:</p>
              <ul className="mt-1 space-y-1 text-sm text-ink tabular-nums">
                {draft.gubae.formerContacts.map((c) => (
                  <li key={c.id}>
                    {c.name} — {c.phone}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </ReviewSection>
      </div>

      <div className="rounded-lg border border-parchment-rule bg-parchment/50 p-4">
        <label className="flex cursor-pointer items-start gap-3 text-sm text-ink">
          <input
            type="checkbox"
            checked={draft.consentAccepted}
            onChange={(e) => onToggleConsent(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-maroon"
            aria-invalid={Boolean(error)}
          />
          <span className="leading-relaxed">
            <strong>ማረጋገጫ እና ስምምነት / Consent:</strong>{' '}
            ከላይ ያስገባሁት መረጃ ትክክለኛ መሆኑን አረጋግጣለሁ፤ እንዲሁም የ<strong>{SCHOOL_INFO.shortNameAm}</strong> አባላት መረጃ አያያዝ እና ጉባኤ አስተባባሪነት ዓላማ ብቻ እንዲውል እስማማለሁ።
            <span className="mt-1 block text-xs text-ink-muted">
              I confirm that the information provided above is accurate and consent to its secure use solely for {SCHOOL_INFO.shortNameEn} member records and Gubae coordination.
            </span>
          </span>
        </label>

        {error && (
          <p role="alert" className="mt-2.5 flex items-start gap-1.5 text-xs font-medium text-danger">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}

        {draft.consentAccepted && !error && (
          <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-forest">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>ለማስረከብ ዝግጁ ነው / Ready to submit.</span>
          </p>
        )}
      </div>
    </div>
  );
}
