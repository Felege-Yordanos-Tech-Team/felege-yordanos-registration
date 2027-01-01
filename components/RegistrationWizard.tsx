'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  FileText,
  Printer,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { formatEthiopianDate } from '@/lib/ethiopian-calendar';
import {
  compressPhotoFile,
  formatBytes,
  isSafeImageDataUrl,
  readFormFileMeta,
  validateFormUploadFile,
} from '@/lib/media';
import {
  FIELD_LIMITS,
  REFERENCE_OPTIONS,
  SCHOOL_INFO,
  WIZARD_STEPS,
} from '@/lib/reference-data';
import { LOCATION_NODES } from '@/lib/location-tree';
import { createEmptyDraft, memberRepository } from '@/lib/repository';
import { uploadRegistrationFile } from '@/lib/storage/client';
import type { MemberRecord, RegistrationDraft } from '@/lib/types';
import {
  type FieldErrors,
  sanitizePhoneTyping,
  validateAllForSubmit,
  validateStep1Account,
  validateStep2Personal,
  validateStep3Address,
  validateStep7Gubae,
} from '@/lib/validation';
import { DeleteConfirmButton } from './DeleteConfirmButton';
import {
  EthiopianAddressTreeSelector,
  type EthiopianAddressTreeSelection,
} from './EthiopianAddressTreeSelector';
import { EthiopianDatePicker } from './EthiopianDatePicker';
import { FormField, inputBaseClass, inputErrorClass } from './FormField';
import { PublicHeader } from './PublicHeader';
import { SearchableCombobox } from './SearchableCombobox';
import {
  EducationStep,
  GubaeStep,
  ProfessionalStep,
  SpiritualStep,
} from './wizard/WizardRecordsSteps';
import { WizardReviewStep } from './wizard/WizardReviewStep';

export function RegistrationWizard() {
  const [draft, setDraft] = useState<RegistrationDraft>(() => createEmptyDraft());
  const [hydrated, setHydrated] = useState(false);
  const [lastSavedLabel, setLastSavedLabel] = useState<string>('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [reviewStepErrors, setReviewStepErrors] = useState<Record<number, FieldErrors>>({});
  const [photoStatus, setPhotoStatus] = useState<string>('');
  const [photoError, setPhotoError] = useState<string>('');
  const [formFileError, setFormFileError] = useState<string>('');
  const [formFileStatus, setFormFileStatus] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState<MemberRecord | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const formCardRef = useRef<HTMLDivElement>(null);
  const submitLockRef = useRef(false);
  const photoUploadFileRef = useRef<File | null>(null);
  const formUploadFileRef = useRef<File | null>(null);

  const isEthiopia = draft.address.country.trim().toLowerCase() === 'ethiopia';
  const ethiopiaCountryId = useMemo(
    () => LOCATION_NODES.find(([, name, , type]) => type === 'Country' && name === 'Ethiopia')?.[0] ?? '',
    [],
  );
  const locationRegions = useMemo(
    () => LOCATION_NODES
      .filter(([, , , type, parentId]) =>
        type === 'Region' || (type === 'City Administration' && parentId === ethiopiaCountryId),
      )
      .map(([, name]) => name)
      .sort((a, b) => a.localeCompare(b)),
    [ethiopiaCountryId],
  );
  const selectedAreaNode = useMemo(
    () => LOCATION_NODES.find(([, name, , type, parentId]) =>
      name === (draft.address.region ?? '') &&
      (type === 'Region' || (type === 'City Administration' && parentId === ethiopiaCountryId)),
    ),
    [draft.address.region, ethiopiaCountryId],
  );
  const selectedRegionId = selectedAreaNode?.[0] ?? '';
  const isFederalCity = selectedAreaNode?.[3] === 'City Administration';
  const locationZones = useMemo(
    () => LOCATION_NODES
      .filter(([, , , type, parentId]) => type === 'Zone' && parentId === selectedRegionId)
      .map(([, name]) => name)
      .sort((a, b) => a.localeCompare(b)),
    [selectedRegionId],
  );
  const selectedZoneId = useMemo(
    () => LOCATION_NODES.find(([, name, , type, parentId]) =>
      type === 'Zone' && name === (draft.address.zone ?? '') && parentId === selectedRegionId,
    )?.[0] ?? '',
    [draft.address.zone, selectedRegionId],
  );
  const locationCities = useMemo(
    () => {
      if (isFederalCity && selectedAreaNode) return [selectedAreaNode[1]];
      return LOCATION_NODES
        .filter(([, , , type, parentId]) => type === 'City Administration' && parentId === selectedRegionId)
        .map(([, name]) => name)
        .sort((a, b) => a.localeCompare(b));
    },
    [isFederalCity, selectedAreaNode, selectedRegionId],
  );
  const selectedCityId = useMemo(
    () => {
      if (isFederalCity) return selectedRegionId;
      return LOCATION_NODES.find(([, name, , type, parentId]) =>
        type === 'City Administration' && name === draft.address.city && parentId === selectedRegionId,
      )?.[0] ?? '';
    },
    [draft.address.city, isFederalCity, selectedRegionId],
  );
  const locationSubCities = useMemo(
    () => LOCATION_NODES
      .filter(([, , , type, parentId]) => type === 'Sub-City' && parentId === selectedCityId)
      .map(([, name]) => name)
      .sort((a, b) => a.localeCompare(b)),
    [selectedCityId],
  );
  const locationWoredas = useMemo(
    () => LOCATION_NODES
      .filter(([, , , type, parentId]) =>
        type === 'Woreda' && parentId === (isFederalCity ? selectedCityId : selectedZoneId),
      )
      .map(([, name]) => name)
      .sort((a, b) => a.localeCompare(b)),
    [isFederalCity, selectedCityId, selectedZoneId],
  );
  // Hydrate saved draft once on client mount
  useEffect(() => {
    const id = window.setTimeout(() => {
      const saved = memberRepository.loadDraft();
      if (saved) {
        setDraft(saved);
        setLastSavedLabel('ረቂቅ ተመልሷል / Draft restored');
      }
      setHydrated(true);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  // Auto-save draft changes (debounced) until submitted
  useEffect(() => {
    if (!hydrated || submittedRecord) return;
    const timer = window.setTimeout(() => {
      memberRepository.saveDraft(draft);
      const timeStr = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      setLastSavedLabel(`ተቀምጧል ${timeStr} / Saved`);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [draft, hydrated, submittedRecord]);

  const scrollToTop = () => {
    formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const currentStep = draft.currentStep;

  const updateDraft = (updater: (prev: RegistrationDraft) => RegistrationDraft) => {
    setDraft((prev) => updater(prev));
  };

  const addressTreeValue = useMemo(() => {
    const parts = [
      draft.address.region ?? '',
      draft.address.zone ?? '',
      draft.address.city,
      draft.address.subCity,
      draft.address.woreda,
    ].filter(Boolean);
    const uniqueParts = [...new Set(parts)];
    return uniqueParts.length > 0
      ? {
        nodeId: draft.address.locationId ?? '',
        path: [],
        formattedAddress: uniqueParts.join(', '),
      }
      : null;
  }, [
    draft.address.city,
    draft.address.locationId,
    draft.address.region,
    draft.address.subCity,
    draft.address.woreda,
    draft.address.zone,
  ]);

  const handleAddressTreeChange = (selection: EthiopianAddressTreeSelection | null) => {
    const clearAddressErrors = () => {
      setErrors((previous) => {
        const next = { ...previous };
        for (const key of ['region', 'zone', 'city', 'subCity', 'woreda']) delete next[key];
        return next;
      });
    };
    if (!selection) {
      updateDraft((prev) => ({
        ...prev,
        address: {
          ...prev.address,
          locationId: '',
          region: '',
          zone: '',
          city: '',
          cityUnverified: false,
          subCity: '',
          subCityUnverified: false,
          woreda: '',
        },
      }));
      clearAddressErrors();
      return;
    }

    const path = selection.path.filter((node) => node[3] !== 'Country');
    const regionNode = path.find((node) => node[3] === 'Region');
    const cityNode = path.find((node) => node[3] === 'City Administration');
    const zoneNode = path.find((node) => node[3] === 'Zone');
    const subCityNode = path.find((node) => node[3] === 'Sub-City');
    const woredaNodes = path.filter((node) => node[3] === 'Woreda');
    const selectedNode = path[path.length - 1];
    const cityAdministrationIsTopLevel = cityNode?.[4] === ethiopiaCountryId;
    const firstCityWoreda = cityAdministrationIsTopLevel ? woredaNodes[0] : undefined;
    const lastWoreda = woredaNodes[woredaNodes.length - 1];
    const selectedDirectCityWoreda = firstCityWoreda && selectedNode?.[0] === firstCityWoreda[0];
    const selectedTownAdministration =
      selectedNode?.[3] === 'Woreda' && /town administration|city administration/i.test(selectedNode[1]);

    updateDraft((prev) => ({
      ...prev,
      address: {
        ...prev.address,
        locationId: selection.nodeId,
        region: regionNode?.[1] ?? (cityAdministrationIsTopLevel ? cityNode?.[1] ?? '' : ''),
        zone: zoneNode?.[1] ?? '',
        city: cityNode?.[1] ?? (selectedTownAdministration ? selectedNode?.[1] ?? '' : ''),
        cityUnverified: false,
        subCity: subCityNode?.[1] ?? firstCityWoreda?.[1] ?? '',
        subCityUnverified: false,
        woreda: selectedDirectCityWoreda || selectedTownAdministration ? '' : lastWoreda?.[1] ?? '',
      },
    }));
    clearAddressErrors();
  };

  const validateCurrentStep = (step: number): FieldErrors => {
    if (step === 1) return validateStep1Account(draft);
    if (step === 2) return validateStep2Personal(draft);
    if (step === 3) return validateStep3Address(draft);
    if (step === 7) return validateStep7Gubae(draft);
    return {};
  };

  const goToStep = (target: number) => {
    if (target < 1 || target > WIZARD_STEPS.length) return;
    if (target > currentStep) {
      const stepErrs = validateCurrentStep(currentStep);
      if (Object.keys(stepErrs).length > 0) {
        setErrors(stepErrs);
        scrollToTop();
        return;
      }
    }
    setErrors({});
    setSubmitError('');
    const nextDraft = { ...draft, currentStep: target };
    setDraft(nextDraft);
    memberRepository.saveDraft(nextDraft);
    if (target === 8) {
      const check = validateAllForSubmit(nextDraft);
      setReviewStepErrors(check.stepErrors);
    }
    scrollToTop();
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError('');
    setPhotoStatus('እባክዎ ይጠብቁ፣ ፎቶው እየታመቀ ነው... / Compressing...');
    try {
      const compressed = await compressPhotoFile(file, draft.id);
      if (!compressed.previewDataUrl) throw new Error('The compressed photo preview is unavailable.');
      const compressedBlob = await (await fetch(compressed.previewDataUrl)).blob();
      photoUploadFileRef.current = new File([compressedBlob], compressed.fileName, {
        type: compressed.mimeType,
      });
      updateDraft((prev) => ({
        ...prev,
        personal: { ...prev.personal, photo: compressed },
      }));
      setPhotoStatus(
        `${formatBytes(compressed.originalSizeBytes)} → ${formatBytes(compressed.sizeBytes)} (${compressed.width}×${compressed.height})`
      );
    } catch (err) {
      setPhotoStatus('');
      setPhotoError(
        err instanceof Error
          ? err.message
          : 'ፎቶውን ማስተካከል አልተቻለም / Photo compression failed.'
      );
    }
  };

  const handleFormFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setFormFileError('');
    setFormFileStatus('ፋይሉ እየተፈተሸ ነው... / Checking file...');
    try {
      const { error, detectedKind } = await validateFormUploadFile(file);
      if (error || (detectedKind !== 'pdf' && detectedKind !== 'png' && detectedKind !== 'jpeg')) {
        setFormFileStatus('');
        setFormFileError(
          error ?? 'PDF፣ PNG ወይም JPEG ፋይል ብቻ ይፈቀዳል / Only PDF, PNG, and JPEG files are allowed.'
        );
        return;
      }
      const meta = await readFormFileMeta(file, draft.id, detectedKind);
      formUploadFileRef.current = file;
      updateDraft((prev) => ({
        ...prev,
        personal: { ...prev.personal, formFile: meta },
      }));
      setFormFileStatus('ፋይሉ ተረጋግጧል / File verified');
    } catch (err) {
      setFormFileStatus('');
      setFormFileError(
        err instanceof Error ? err.message : 'The file could not be read on this device.'
      );
    }
  };

  const handleSubmit = async () => {
    if (submitLockRef.current || submitting) return;
    setSubmitError('');
    const check = validateAllForSubmit(draft);
    setReviewStepErrors(check.stepErrors);
    if (!check.isValid) {
      setErrors(check.stepErrors[8] ?? {});
      return;
    }
    submitLockRef.current = true;
    setSubmitting(true);
    try {
      if (draft.personal.photo && !photoUploadFileRef.current) {
        throw new Error('Please select the photo again before submitting.');
      }
      if (draft.personal.formFile && !formUploadFileRef.current) {
        throw new Error('Please select the registration form again before submitting.');
      }

      const draftForServer: RegistrationDraft = {
        ...draft,
        personal: {
          ...draft.personal,
          photo: draft.personal.photo
            ? { ...draft.personal.photo, previewDataUrl: undefined }
            : null,
          formFile: draft.personal.formFile
            ? { ...draft.personal.formFile, previewDataUrl: undefined }
            : null,
        },
      };
      const registrationResponse = await fetch('/api/registration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draft: draftForServer }),
      });
      if (!registrationResponse.ok) {
        let message = 'Registration could not be saved.';
        try {
          const body = (await registrationResponse.json()) as { error?: string };
          if (body.error) message = body.error;
        } catch {
          // Keep the stable fallback when the response is not JSON.
        }
        throw new Error(message);
      }
      const registration = (await registrationResponse.json()) as {
        memberId: string;
        referenceCode: string;
      };

      let submittedPhoto = draft.personal.photo;
      let submittedFormFile = draft.personal.formFile;
      if (photoUploadFileRef.current) {
        setPhotoStatus('Uploading photo...');
        const uploadedPhoto = await uploadRegistrationFile(photoUploadFileRef.current, 'photo', registration.memberId);
        submittedPhoto = draft.personal.photo
          ? {
            ...draft.personal.photo,
            fileId: uploadedPhoto.id,
            storagePath: uploadedPhoto.storage_path,
            sizeBytes: uploadedPhoto.size_bytes,
            mimeType: uploadedPhoto.detected_mime_type,
          }
          : null;
      }
      if (formUploadFileRef.current) {
        setFormFileStatus('Uploading registration form...');
        const uploadedForm = await uploadRegistrationFile(formUploadFileRef.current, 'form', registration.memberId);
        submittedFormFile = draft.personal.formFile
          ? {
            ...draft.personal.formFile,
            fileId: uploadedForm.id,
            storagePath: uploadedForm.storage_path,
            sizeBytes: uploadedForm.size_bytes,
            mimeType: uploadedForm.detected_mime_type,
          }
          : null;
      }

      const submittedAt = new Date().toISOString();
      const created: MemberRecord = {
        id: registration.memberId,
        referenceCode: registration.referenceCode,
        documentNumber: '',
        membershipType: '',
        status: 'Inactive',
        account: draft.account,
        personal: {
          ...draft.personal,
          photo: submittedPhoto,
          formFile: submittedFormFile,
        },
        address: draft.address,
        education: draft.education,
        spiritual: draft.spiritual,
        professional: draft.professional,
        gubae: draft.gubae,
        consentAcceptedAt: submittedAt,
        submittedAt,
        updatedAt: submittedAt,
        customOptions: [],
      };
      memberRepository.clearDraft();
      setSubmittedRecord(created);
      setLastSavedLabel('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      submitLockRef.current = false;
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'ምዝገባውን መላክ አልተቻለም፣ እባክዎ እንደገና ይሞክሩ / Submission failed. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleClearMyData = () => {
    memberRepository.clearDraft();
    setDraft(createEmptyDraft());
    setErrors({});
    setReviewStepErrors({});
    setPhotoError('');
    setPhotoStatus('');
    setFormFileError('');
    setFormFileStatus('');
    photoUploadFileRef.current = null;
    formUploadFileRef.current = null;
    setSubmitError('');
    setLastSavedLabel('መረጃው ጠፍቷል / Cleared');
    setConfirmClearOpen(false);
  };

  const startFreshRegistration = () => {
    submitLockRef.current = false;
    setSubmittedRecord(null);
    setDraft(createEmptyDraft());
    setErrors({});
    setReviewStepErrors({});
    setPhotoError('');
    setPhotoStatus('');
    setFormFileError('');
    setFormFileStatus('');
    photoUploadFileRef.current = null;
    formUploadFileRef.current = null;
    setSubmitError('');
    setLastSavedLabel('');
  };

  const clearErrorKey = (key: string) => {
    if (errors[key]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    }
  };

  /* ---------------- Confirmation Receipt ---------------- */
  if (submittedRecord) {
    return (
      <div className="min-h-dvh">
        <PublicHeader
          rightSlot={
            <button
              type="button"
              onClick={startFreshRegistration}
              className="inline-flex min-h-[44px] items-center whitespace-nowrap shrink-0 rounded-md border border-gold/80 bg-maroon-dark px-3.5 py-2 text-xs font-semibold text-white hover:bg-maroon-light sm:text-sm"
            >
              አዲስ ምዝገባ
            </button>
          }
        />

        <main className="mx-auto flex max-w-lg items-center px-4 py-12 sm:px-6 sm:py-20">
          <div className="w-full rounded-2xl border border-parchment-border bg-surface p-8 text-center shadow-md sm:p-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-forest-tint text-forest">
              <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-ink sm:text-2xl">
              በተሳካ ሁኔታ ተቀምጧል
            </h1>
            <p className="mt-1.5 text-base font-medium text-ink-muted">
              Saved successfully
            </p>

            <div className="no-print mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={startFreshRegistration}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-parchment-rule bg-white px-5 py-2.5 text-sm font-semibold text-ink hover:bg-parchment"
              >
                <span>አዲስ ምዝገባ / New Registration</span>
              </button>
              <Link
                href="/admin"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark"
              >
                <span>ዳሽቦርድ / Dashboard</span>
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const activeMeta = WIZARD_STEPS[currentStep - 1];
  const progressPercent = Math.round((currentStep / WIZARD_STEPS.length) * 100);
  const mobileStepNumbers =
    currentStep < WIZARD_STEPS.length
      ? [currentStep, currentStep + 1]
      : [currentStep - 1, currentStep];
  const safePhotoPreview = isSafeImageDataUrl(draft.personal.photo?.previewDataUrl)
    ? draft.personal.photo!.previewDataUrl
    : undefined;

  return (
    <div className="min-h-dvh">
      <PublicHeader
        rightSlot={
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-gold/60 px-3 py-1.5 text-xs font-medium text-parchment hover:bg-maroon-dark hover:text-white"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>መረጃዬን አጥፋ</span>
          </button>
        }
      />

      <main className="mx-auto w-full max-w-4xl px-3.5 py-4 pb-36 sm:px-6 sm:py-8 sm:pb-28">
        {/* Inline Clear Data Confirmation (never uses window.confirm) */}
        {confirmClearOpen && (
          <div
            role="alertdialog"
            aria-label="Confirm clear local draft"
            className="mb-5 flex flex-col justify-between gap-3 rounded-lg border border-danger/40 bg-danger-tint p-4 sm:flex-row sm:items-center"
          >
            <div className="text-sm text-ink">
              <p className="font-semibold text-danger">
                ያስገቡትን ረቂቅ መረጃ ሁሉ ማጥፋት ይፈልጋሉ?
              </p>
              <p className="text-xs text-ink-muted">
                Clear all saved draft fields from this device? This cannot be undone.
              </p>
            </div>
            <div className="flex flex-wrap shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="min-h-[44px] rounded-md border border-parchment-rule bg-white px-4 py-1.5 text-xs font-medium text-ink"
              >
                ተው / Cancel
              </button>
              <button
                type="button"
                onClick={handleClearMyData}
                className="min-h-[44px] rounded-md bg-danger px-4 py-1.5 text-xs font-semibold text-white"
              >
                አዎ አጥፋ / Clear my data
              </button>
            </div>
          </div>
        )}

        {/* Heading & Progress Bar */}
        <div ref={formCardRef} className="mb-5 scroll-mt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-lg font-bold leading-snug text-maroon sm:text-xl">
              የአባላት ምዝገባ ቅጽ{' '}
                <span className="font-serif text-sm font-normal text-ink-muted sm:text-base">
                / Member Registration
              </span>
            </h1>
          </div>

          <div className="mt-3">
            <div className="mb-1.5 flex items-start justify-between gap-3 text-xs leading-relaxed text-ink-muted">
              <span className="font-semibold text-ink">
                ደረጃ {currentStep} ከ {WIZARD_STEPS.length} — {activeMeta.labelAm} / {activeMeta.labelEn}
              </span>
              <span className="tabular-nums">{progressPercent}%</span>
            </div>
            <div
              className="h-2 w-full overflow-hidden rounded-full bg-parchment-deep"
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full bg-maroon transition-all duration-150"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {/* Stepper navigation strip (compact scroll on phones, zero page overflow) */}
          <nav
            aria-label="Registration steps"
            className="mt-3 flex gap-1.5 overflow-x-auto pb-1"
          >
            {WIZARD_STEPS.map((step) => {
              const isCurrent = step.number === currentStep;
              const isDone = step.number < currentStep;
              const canJump = step.number <= currentStep;
              const showOnMobile = mobileStepNumbers.includes(step.number);
              return (
                <button
                  key={step.key}
                  type="button"
                  disabled={!canJump}
                  onClick={() => goToStep(step.number)}
                  className={`${showOnMobile ? 'flex' : 'hidden sm:flex'} min-h-[44px] shrink-0 items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    isCurrent
                      ? 'border-maroon bg-maroon text-white'
                      : isDone
                        ? 'border-forest/40 bg-forest-tint text-forest hover:bg-forest-tint/80'
                        : 'border-parchment-border bg-white/70 text-ink-muted cursor-not-allowed'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${
                      isCurrent
                        ? 'bg-gold text-maroon-dark'
                        : isDone
                          ? 'bg-forest text-white'
                          : 'bg-parchment-deep text-ink-muted'
                    }`}
                  >
                    {isDone ? <Check className="h-3 w-3" aria-hidden="true" /> : step.number}
                  </span>
                  <span>{step.labelAm}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* White Form Card on Warm Parchment */}
        <div className="rounded-xl border border-parchment-rule bg-white shadow-sm">
          <div className="border-b border-parchment-border px-4 py-4 sm:px-8 sm:py-4">
            <h2 className="text-base font-bold text-ink sm:text-lg">
              {activeMeta.number}. {activeMeta.labelAm}{' '}
              <span className="font-serif text-sm font-normal text-ink-muted">
                / {activeMeta.labelEn}
              </span>
            </h2>
          </div>

          <div className="p-4 sm:p-8">
            {/* STEP 1: ACCOUNT */}
            {currentStep === 1 && (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <FormField
                  id="account-name"
                  labelAm="ስም"
                  labelEn="First Name"
                  required
                  error={errors.name}
                >
                  <input
                    id="account-name"
                    type="text"
                    autoComplete="given-name"
                    maxLength={FIELD_LIMITS.name}
                    value={draft.account.name}
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? 'account-name-error' : undefined}
                    onChange={(e) => {
                      updateDraft((prev) => ({
                        ...prev,
                        account: { ...prev.account, name: e.target.value },
                      }));
                      clearErrorKey('name');
                    }}
                    placeholder="ስም ያስገቡ"
                    className={`${inputBaseClass} ${errors.name ? inputErrorClass : ''}`}
                  />
                </FormField>

                <FormField
                  id="account-father-name"
                  labelAm="የአባት ስም"
                  labelEn="Father's Name"
                  required
                  error={errors.fatherName}
                >
                  <input
                    id="account-father-name"
                    type="text"
                    autoComplete="additional-name"
                    maxLength={FIELD_LIMITS.name}
                    value={draft.account.fatherName}
                    aria-invalid={Boolean(errors.fatherName)}
                    aria-describedby={errors.fatherName ? 'account-father-name-error' : undefined}
                    onChange={(e) => {
                      updateDraft((prev) => ({
                        ...prev,
                        account: { ...prev.account, fatherName: e.target.value },
                      }));
                      clearErrorKey('fatherName');
                    }}
                    placeholder="የአባት ስም ያስገቡ"
                    className={`${inputBaseClass} ${errors.fatherName ? inputErrorClass : ''}`}
                  />
                </FormField>

                <FormField
                  id="account-email"
                  labelAm="ኢሜይል"
                  labelEn="Email"
                  error={errors.email}
                >
                  <input
                    id="account-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    maxLength={FIELD_LIMITS.email}
                    value={draft.account.email}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'account-email-error' : undefined}
                    onChange={(e) => {
                      updateDraft((prev) => ({
                        ...prev,
                        account: { ...prev.account, email: e.target.value },
                      }));
                      clearErrorKey('email');
                    }}
                    placeholder="ኢሜይል ያስገቡ"
                    className={`${inputBaseClass} ${errors.email ? inputErrorClass : ''}`}
                  />
                </FormField>

                <FormField
                  id="account-phone"
                  labelAm="ስልክ ቁጥር"
                  labelEn="Phone Number"
                  required
                  hint="09XXXXXXXX / 07XXXXXXXX (10 digits) or +2519XXXXXXXX / +2517XXXXXXXX"
                  error={errors.phone}
                >
                  <input
                    id="account-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    maxLength={13}
                    value={draft.account.phone}
                    aria-invalid={Boolean(errors.phone)}
                    aria-describedby={errors.phone ? 'account-phone-error' : 'account-phone-hint'}
                    onChange={(e) => {
                      const nextPhone = sanitizePhoneTyping(e.target.value);
                      updateDraft((prev) => ({
                        ...prev,
                        account: { ...prev.account, phone: nextPhone },
                      }));
                      clearErrorKey('phone');
                    }}
                    placeholder="0919145248 / 07XXXXXXXX / +251919145248"
                    className={`${inputBaseClass} tabular-nums ${errors.phone ? inputErrorClass : ''}`}
                  />
                </FormField>
              </div>
            )}

            {/* STEP 2: PERSONAL */}
            {currentStep === 2 && (
              <div className="space-y-6">
                <div className="flex flex-col items-center border-b border-parchment-border pb-6 text-center">
                  <span className="text-sm font-semibold text-ink">
                    የግል ፎቶ <span className="font-normal text-ink-muted">/ Personal Photo</span>
                  </span>

                  <label className="relative mt-3 flex h-32 w-32 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-gold bg-parchment/50 text-ink-muted transition-colors hover:bg-gold-soft/30 focus-within:ring-2 focus-within:ring-gold">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      capture="environment"
                      aria-label="የግል ፎቶ / Personal photo"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.currentTarget.value = '';
                        void handlePhotoUpload(file);
                      }}
                      className="sr-only"
                    />
                    {safePhotoPreview ? (
                      <img
                        src={safePhotoPreview}
                        alt="Uploaded member preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <>
                        <Camera className="h-6 w-6 text-maroon" aria-hidden="true" />
                        <span className="mt-1 text-xs font-medium text-ink">
                          ፎቶ ይምረጡ
                        </span>
                      </>
                    )}
                  </label>

                  <p className="mt-2.5 text-xs text-ink-muted">
                    JPEG/PNG/WebP ብቻ — በራስ-ሰር ይታመቃል / Auto-compressed on upload. iPhone HEIC is not supported; choose JPG/PNG.
                  </p>
                  {draft.personal.photo && (
                    <div className="mt-2">
                      <DeleteConfirmButton
                        labelAm="ፎቶ አጥፋ"
                        labelEn="Remove Photo"
                        confirmTextAm="ፎቶው ይጥፋ?"
                        onConfirm={() => {
                          updateDraft((prev) => ({
                            ...prev,
                            personal: { ...prev.personal, photo: null },
                          }));
                          photoUploadFileRef.current = null;
                          setPhotoStatus('');
                        }}
                      />
                    </div>
                  )}
                  {photoStatus && (
                    <p role="status" className="mt-1.5 text-xs font-medium text-forest tabular-nums">
                      {photoStatus}
                    </p>
                  )}
                  {photoError && (
                    <p role="alert" className="mt-1.5 flex items-center gap-1 text-xs font-medium text-danger">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{photoError}</span>
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <FormField id="personal-name" labelAm="ስም" labelEn="First Name" required autoFilled>
                    <input
                      id="personal-name"
                      type="text"
                      disabled
                      value={draft.account.name}
                      className={inputBaseClass}
                    />
                  </FormField>

                  <FormField
                    id="personal-father-name"
                    labelAm="የአባት ስም"
                    labelEn="Father's Name"
                    required
                    autoFilled
                  >
                    <input
                      id="personal-father-name"
                      type="text"
                      disabled
                      value={draft.account.fatherName}
                      className={inputBaseClass}
                    />
                  </FormField>

                  <FormField
                    id="grandfather-name"
                    labelAm="የአያት ስም"
                    labelEn="Grandfather's Name"
                    required
                    error={errors.grandfatherName}
                  >
                    <input
                      id="grandfather-name"
                      type="text"
                      maxLength={FIELD_LIMITS.name}
                      value={draft.personal.grandfatherName}
                      aria-invalid={Boolean(errors.grandfatherName)}
                      onChange={(e) => {
                        updateDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, grandfatherName: e.target.value },
                        }));
                        clearErrorKey('grandfatherName');
                      }}
                      className={`${inputBaseClass} ${errors.grandfatherName ? inputErrorClass : ''}`}
                    />
                  </FormField>

                  <FormField id="personal-rank" labelAm="ማዕረግ" labelEn="Title">
                    <select
                      id="personal-rank"
                      value={draft.personal.rank}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, rank: e.target.value },
                        }))
                      }
                      className={inputBaseClass}
                    >
                      <option value="">አንዱን ይምረጡ</option>
                      {REFERENCE_OPTIONS.rank.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <FormField
                    id="mother-full-name"
                    labelAm="የእናት ሙሉ ስም"
                    labelEn="Mother's Full Name"
                    required
                    error={errors.motherFullName}
                    fullWidth
                  >
                    <input
                      id="mother-full-name"
                      type="text"
                      maxLength={FIELD_LIMITS.motherFullName}
                      value={draft.personal.motherFullName}
                      aria-invalid={Boolean(errors.motherFullName)}
                      onChange={(e) => {
                        updateDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, motherFullName: e.target.value },
                        }));
                        clearErrorKey('motherFullName');
                      }}
                      className={`${inputBaseClass} ${errors.motherFullName ? inputErrorClass : ''}`}
                    />
                  </FormField>

                  <FormField
                    id="birth-date"
                    labelAm="የትውልድ ቀን"
                    labelEn="Birth Date (E.C.)"
                    required
                    error={errors.birthDate}
                    fullWidth
                  >
                    <EthiopianDatePicker
                      id="birth-date"
                      value={draft.personal.birthDate}
                      onChange={(d) => {
                        updateDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, birthDate: d },
                        }));
                        clearErrorKey('birthDate');
                      }}
                      minYear={SCHOOL_INFO.birthMinYearEC}
                      maxYear={SCHOOL_INFO.birthMaxYearEC}
                      error={errors.birthDate}
                    />
                  </FormField>

                  <FormField
                    id="baptism-name"
                    labelAm="የክርስትና ስም"
                    labelEn="Baptism Name"
                    error={errors.baptismName}
                  >
                    <input
                      id="baptism-name"
                      type="text"
                      maxLength={FIELD_LIMITS.name}
                      value={draft.personal.baptismName}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, baptismName: e.target.value },
                        }))
                      }
                      className={inputBaseClass}
                    />
                  </FormField>

                  <FormField
                    id="baptism-church"
                    labelAm="ክርስትና የተነሱበት ቤተክርስቲያን"
                    labelEn="Baptism Church"
                    error={errors.baptismChurch}
                  >
                    <input
                      id="baptism-church"
                      type="text"
                      maxLength={FIELD_LIMITS.churchOrPerson}
                      value={draft.personal.baptismChurch}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, baptismChurch: e.target.value },
                        }))
                      }
                      className={inputBaseClass}
                    />
                  </FormField>

                  <FormField
                    id="registration-date"
                    labelAm="የአባልነት ምዝገባ ቀን"
                    labelEn="Membership Registration Date (E.C.)"
                    required
                    error={errors.registrationDate}
                    fullWidth
                  >
                    <EthiopianDatePicker
                      id="registration-date"
                      value={draft.personal.registrationDate}
                      onChange={(d) => {
                        updateDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, registrationDate: d },
                        }));
                        clearErrorKey('registrationDate');
                      }}
                      minYear={SCHOOL_INFO.cohortStartEC}
                      maxYear={SCHOOL_INFO.cohortEndEC}
                      error={errors.registrationDate}
                    />
                  </FormField>

                  <FormField
                    id="gender"
                    labelAm="ፆታ"
                    labelEn="Gender"
                    required
                    error={errors.gender}
                  >
                    <select
                      id="gender"
                      value={draft.personal.gender}
                      aria-invalid={Boolean(errors.gender)}
                      onChange={(e) => {
                        updateDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, gender: e.target.value },
                        }));
                        clearErrorKey('gender');
                      }}
                      className={`${inputBaseClass} ${errors.gender ? inputErrorClass : ''}`}
                    >
                      <option value="">አንዱን ይምረጡ</option>
                      {REFERENCE_OPTIONS.gender.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <FormField
                    id="marital-status"
                    labelAm="የጋብቻ ሁኔታ"
                    labelEn="Marital Status"
                    required
                    error={errors.maritalStatus}
                  >
                    <select
                      id="marital-status"
                      value={draft.personal.maritalStatus}
                      aria-invalid={Boolean(errors.maritalStatus)}
                      onChange={(e) => {
                        updateDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, maritalStatus: e.target.value },
                        }));
                        clearErrorKey('maritalStatus');
                      }}
                      className={`${inputBaseClass} ${errors.maritalStatus ? inputErrorClass : ''}`}
                    >
                      <option value="">አንዱን ይምረጡ</option>
                      {REFERENCE_OPTIONS.maritalStatus.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <FormField
                    id="registration-type"
                    labelAm="የምዝገባ አይነት"
                    labelEn="Registration Type"
                    required
                    error={errors.registrationType}
                    fullWidth
                  >
                    <select
                      id="registration-type"
                      value={draft.personal.registrationType}
                      aria-invalid={Boolean(errors.registrationType)}
                      onChange={(e) => {
                        updateDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, registrationType: e.target.value },
                        }));
                        clearErrorKey('registrationType');
                      }}
                      className={`${inputBaseClass} ${errors.registrationType ? inputErrorClass : ''}`}
                    >
                      <option value="">አንዱን ይምረጡ</option>
                      {REFERENCE_OPTIONS.registrationType.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  {/* Form upload: content-verified PDF, PNG, JPEG only, max 1 MB */}
                  <FormField
                    id="form-file"
                    labelAm="ፎርም"
                    labelEn="Registration Form Upload"
                    hint="PDF, PNG and JPEG only (verified by content) · ከፍተኛ መጠን 1 MB"
                    error={formFileError}
                    fullWidth
                  >
                    <div className="flex flex-col gap-3 rounded-md border border-dashed border-parchment-rule bg-parchment/40 p-4 sm:flex-row sm:items-center sm:justify-between">
                      {draft.personal.formFile ? (
                        <div className="flex min-w-0 items-center gap-3">
                          <FileText className="h-5 w-5 shrink-0 text-maroon" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">
                              {draft.personal.formFile.fileName}
                            </p>
                            <p className="text-xs text-ink-muted tabular-nums">
                              {formatBytes(draft.personal.formFile.sizeBytes)}
                              {formFileStatus && (
                                <span className="ml-2 text-forest">{formFileStatus}</span>
                              )}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-ink-muted">
                          {formFileStatus || 'የተሞላውን የምዝገባ ፎርም ይስቀሉ (ካለ) / Upload signed form if available'}
                        </p>
                      )}
                      <div className="flex flex-wrap shrink-0 items-center gap-2">
                        <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-md border border-maroon bg-white px-4 py-2 text-xs font-semibold text-maroon hover:bg-maroon-tint">
                          <Upload className="h-4 w-4" aria-hidden="true" />
                          <span>{draft.personal.formFile ? 'ቀይር / Replace' : 'ፋይል ምረጥ / Choose'}</span>
                          <input
                            id="form-file"
                            type="file"
                            accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.currentTarget.value = '';
                              void handleFormFileUpload(file);
                            }}
                            className="sr-only"
                          />
                        </label>
                        {draft.personal.formFile && (
                          <DeleteConfirmButton
                            labelAm="አጥፋ"
                            labelEn="Remove"
                            confirmTextAm="ፋይሉ ይጥፋ?"
                            onConfirm={() => {
                              updateDraft((prev) => ({
                                ...prev,
                                personal: { ...prev.personal, formFile: null },
                              }));
                              formUploadFileRef.current = null;
                              setFormFileStatus('');
                            }}
                          />
                        )}
                      </div>
                    </div>
                  </FormField>

                  <div className="flex items-center gap-3 pt-2 sm:col-span-2">
                    <span className="text-xs font-semibold text-maroon">
                      የንስሐ አባት መረጃ / Confessor Father Information
                    </span>
                    <span className="h-px flex-1 bg-parchment-border" />
                  </div>

                  <FormField
                    id="confessor-name"
                    labelAm="የንስሐ አባት ስም"
                    labelEn="Confessor Father Name"
                    error={errors.confessorName}
                  >
                    <input
                      id="confessor-name"
                      type="text"
                      maxLength={FIELD_LIMITS.churchOrPerson}
                      value={draft.personal.confessorName}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, confessorName: e.target.value },
                        }))
                      }
                      className={inputBaseClass}
                    />
                  </FormField>

                  <FormField
                    id="confessor-phone"
                    labelAm="ስልክ ቁጥር"
                    labelEn="Confessor Phone"
                    error={errors.confessorPhone}
                  >
                    <input
                      id="confessor-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      maxLength={FIELD_LIMITS.phone}
                      value={draft.personal.confessorPhone}
                      aria-invalid={Boolean(errors.confessorPhone)}
                      onChange={(e) => {
                        updateDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, confessorPhone: e.target.value },
                        }));
                        clearErrorKey('confessorPhone');
                      }}
                      placeholder="+251 9XXXXXXXX ወይም 7XXXXXXXX"
                      className={`${inputBaseClass} tabular-nums ${errors.confessorPhone ? inputErrorClass : ''}`}
                    />
                  </FormField>

                  <div className="flex items-center gap-3 pt-2 sm:col-span-2">
                    <span className="text-xs font-semibold text-maroon">
                      የአደጋ ጊዜ ተጠሪ መረጃ / Emergency Contact Information
                    </span>
                    <span className="h-px flex-1 bg-parchment-border" />
                  </div>

                  <FormField
                    id="emergency-name"
                    labelAm="የአደጋ ጊዜ ተጠሪ ስም"
                    labelEn="Emergency Contact Name"
                    error={errors.emergencyName}
                  >
                    <input
                      id="emergency-name"
                      type="text"
                      maxLength={FIELD_LIMITS.churchOrPerson}
                      value={draft.personal.emergencyName}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, emergencyName: e.target.value },
                        }))
                      }
                      className={inputBaseClass}
                    />
                  </FormField>

                  <FormField
                    id="emergency-relationship"
                    labelAm="በመካከል ያለው ግንኙነት"
                    labelEn="Relationship"
                    error={errors.emergencyRelationship}
                  >
                    <input
                      id="emergency-relationship"
                      type="text"
                      maxLength={FIELD_LIMITS.addressShort}
                      value={draft.personal.emergencyRelationship}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          personal: {
                            ...prev.personal,
                            emergencyRelationship: e.target.value,
                          },
                        }))
                      }
                      className={inputBaseClass}
                    />
                  </FormField>

                  <FormField
                    id="emergency-phone"
                    labelAm="የአደጋ ጊዜ ተጠሪ ስልክ"
                    labelEn="Emergency Contact Phone"
                    error={errors.emergencyPhone}
                  >
                    <input
                      id="emergency-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      maxLength={FIELD_LIMITS.phone}
                      value={draft.personal.emergencyPhone}
                      aria-invalid={Boolean(errors.emergencyPhone)}
                      onChange={(e) => {
                        updateDraft((prev) => ({
                          ...prev,
                          personal: { ...prev.personal, emergencyPhone: e.target.value },
                        }));
                        clearErrorKey('emergencyPhone');
                      }}
                      placeholder="+251 9XXXXXXXX ወይም 7XXXXXXXX"
                      className={`${inputBaseClass} tabular-nums ${errors.emergencyPhone ? inputErrorClass : ''}`}
                    />
                  </FormField>
                </div>
              </div>
            )}

            {/* STEP 3: ADDRESS */}
            {currentStep === 3 && (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <FormField
                  id="address-country"
                  labelAm="ሀገር"
                  labelEn="Country"
                  required
                  error={errors.country}
                >
                  <input
                    id="address-country"
                    type="text"
                    autoComplete="country-name"
                    maxLength={FIELD_LIMITS.country}
                    value={draft.address.country}
                    aria-invalid={Boolean(errors.country)}
                    onChange={(e) => {
                      const country = e.target.value;
                      updateDraft((prev) => ({
                        ...prev,
                        address: {
                          ...prev.address,
                          country,
                          ...(country.trim().toLowerCase() !== 'ethiopia'
                            ? {
                              region: '',
                              zone: '',
                              city: '',
                              cityUnverified: false,
                              subCity: '',
                              subCityUnverified: false,
                              woreda: '',
                            }
                            : {}),
                        },
                      }));
                      clearErrorKey('country');
                    }}
                    placeholder="Enter country"
                    className={`${inputBaseClass} ${errors.country ? inputErrorClass : ''}`}
                  />
                </FormField>

                <div className={isEthiopia ? 'hidden' : 'contents'}>
                {isEthiopia && (
                  <>
                    <FormField id="address-region" labelAm="Region / City Administration" labelEn="Region / City Administration" required error={errors.region}>
                      <SearchableCombobox
                        id="address-region"
                        options={locationRegions}
                        value={draft.address.region ?? ''}
                        placeholder="Select region or city administration"
                        error={errors.region}
                        onChange={(val) => {
                          const federalCity = LOCATION_NODES.find(([, name, , type, parentId]) =>
                            type === 'City Administration' && parentId === ethiopiaCountryId && name === val,
                          );
                          updateDraft((prev) => ({
                            ...prev,
                            address: {
                              ...prev.address,
                              region: val,
                              zone: '',
                              city: federalCity ? val : '',
                              subCity: '',
                              woreda: '',
                            },
                          }));
                          clearErrorKey('region');
                          clearErrorKey('zone');
                        }}
                      />
                    </FormField>

                    <FormField id="address-zone" labelAm="Zone" labelEn="Zone" required={!isFederalCity} error={errors.zone}>
                      <SearchableCombobox
                        id="address-zone"
                        options={locationZones}
                        value={draft.address.zone ?? ''}
                        disabled={!draft.address.region || isFederalCity}
                        placeholder={isFederalCity ? 'Not applicable for this city administration' : draft.address.region ? 'Select zone' : 'Select region first'}
                        error={errors.zone}
                        onChange={(val) => {
                          updateDraft((prev) => ({
                            ...prev,
                            address: { ...prev.address, zone: val, woreda: '' },
                          }));
                          clearErrorKey('zone');
                        }}
                      />
                    </FormField>
                  </>
                )}

                <FormField
                  id="address-city"
                  labelAm="ከተማ"
                  labelEn="City"
                  required
                  error={errors.city}
                >
                  <SearchableCombobox
                    id="address-city"
                    options={isEthiopia ? locationCities : REFERENCE_OPTIONS.city}
                    value={draft.address.city}
                    isUnverified={draft.address.cityUnverified}
                    allowCustom={!isEthiopia}
                    disabled={isEthiopia && (!draft.address.region || isFederalCity)}
                    labelHint="ከተማ / City"
                    placeholder="Select or type city / ከተማ ይምረጡ ወይም ይጻፉ"
                    error={errors.city}
                    onChange={(val, unverified) => {
                      updateDraft((prev) => ({
                        ...prev,
                        address: {
                          ...prev.address,
                          city: val,
                          subCity: '',
                          cityUnverified: unverified,
                        },
                      }));
                      clearErrorKey('city');
                    }}
                  />
                </FormField>

                <FormField
                  id="address-subcity"
                  labelAm="ክፍለ ከተማ"
                  labelEn="Sub City"
                  error={errors.subCity}
                >
                  {isEthiopia ? (
                    <SearchableCombobox
                      id="address-subcity"
                      options={locationSubCities}
                      value={draft.address.subCity}
                      isUnverified={draft.address.subCityUnverified}
                      disabled={!draft.address.city || locationSubCities.length === 0}
                      placeholder={draft.address.city
                        ? locationSubCities.length > 0
                          ? 'Select sub city'
                          : 'No sub-city listed in Excel'
                        : 'Select city first'}
                      error={errors.subCity}
                      onChange={(val, unverified) => {
                        updateDraft((prev) => ({
                          ...prev,
                          address: {
                            ...prev.address,
                            subCity: val,
                            subCityUnverified: unverified,
                          },
                        }));
                        clearErrorKey('subCity');
                      }}
                    />
                  ) : (
                    <input
                      id="address-subcity"
                      type="text"
                      maxLength={FIELD_LIMITS.customOption}
                      value={draft.address.subCity}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          address: {
                            ...prev.address,
                            subCity: e.target.value,
                            subCityUnverified: false,
                          },
                        }))
                      }
                      placeholder="ክፍለ ከተማ ያስገቡ / Enter sub city"
                      className={inputBaseClass}
                    />
                  )}
                </FormField>

                <FormField id="address-woreda" labelAm="ወረዳ" labelEn="Woreda" error={errors.woreda}>
                  {isEthiopia ? (
                    <SearchableCombobox
                      id="address-woreda"
                      options={locationWoredas}
                      value={draft.address.woreda}
                      disabled={isFederalCity
                        ? !draft.address.city || locationWoredas.length === 0
                        : !draft.address.zone}
                      placeholder={isFederalCity
                        ? locationWoredas.length > 0 ? 'Select woreda' : 'No woreda listed in Excel'
                        : draft.address.zone ? 'Select woreda or town' : 'Select zone first'}
                      error={errors.woreda}
                      onChange={(val) => {
                        updateDraft((prev) => ({
                          ...prev,
                          address: { ...prev.address, woreda: val },
                        }));
                        clearErrorKey('woreda');
                      }}
                    />
                  ) : (
                    <input
                      id="address-woreda"
                      type="text"
                      maxLength={FIELD_LIMITS.addressShort}
                      value={draft.address.woreda}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          address: { ...prev.address, woreda: e.target.value },
                        }))
                      }
                      placeholder="Enter woreda"
                      className={inputBaseClass}
                    />
                  )}
                </FormField>

                </div>

                {isEthiopia && (
                  <FormField
                    id="address-tree"
                    labelAm="አድራሻ"
                    labelEn="Address"
                    required
                    error={errors.region ?? errors.zone ?? errors.city}
                    fullWidth
                  >
                    <EthiopianAddressTreeSelector
                      value={addressTreeValue}
                      onChange={handleAddressTreeChange}
                      error={errors.region ?? errors.zone ?? errors.city}
                      placeholder="Select address / አድራሻ ይምረጡ"
                    />
                  </FormField>
                )}

                <FormField id="address-sefer" labelAm="ሰፈር" labelEn="Sefer" error={errors.sefer}>
                  <input
                    id="address-sefer"
                    type="text"
                    maxLength={FIELD_LIMITS.sefer}
                    value={draft.address.sefer}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        address: { ...prev.address, sefer: e.target.value },
                      }))
                    }
                    placeholder="Enter sefer"
                    className={inputBaseClass}
                  />
                </FormField>

                <FormField
                  id="address-house"
                  labelAm="የቤት ቁጥር"
                  labelEn="House Number"
                  error={errors.houseNumber}
                >
                  <input
                    id="address-house"
                    type="text"
                    maxLength={FIELD_LIMITS.addressShort}
                    value={draft.address.houseNumber}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        address: { ...prev.address, houseNumber: e.target.value },
                      }))
                    }
                    placeholder="Enter house number"
                    className={inputBaseClass}
                  />
                </FormField>

                <FormField
                  id="address-phone"
                  labelAm="ስልክ ቁጥር"
                  labelEn="Phone Number"
                  required
                  autoFilled
                >
                  <input
                    id="address-phone"
                    type="tel"
                    disabled
                    value={draft.account.phone}
                    className={`${inputBaseClass} tabular-nums`}
                  />
                </FormField>

                <FormField
                  id="address-secondary-phone"
                  labelAm="ተጨማሪ ስልክ ቁጥር"
                  labelEn="Secondary Phone Number"
                  error={errors.secondaryPhone}
                >
                  <input
                    id="address-secondary-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    maxLength={FIELD_LIMITS.phone}
                    value={draft.address.secondaryPhone}
                    aria-invalid={Boolean(errors.secondaryPhone)}
                    onChange={(e) => {
                      updateDraft((prev) => ({
                        ...prev,
                        address: { ...prev.address, secondaryPhone: e.target.value },
                      }));
                      clearErrorKey('secondaryPhone');
                    }}
                    placeholder="Enter secondary phone number"
                    className={`${inputBaseClass} tabular-nums ${errors.secondaryPhone ? inputErrorClass : ''}`}
                  />
                </FormField>

                <FormField
                  id="address-email"
                  labelAm="ኢሜይል"
                  labelEn="Email"
                  autoFilled
                  fullWidth
                >
                  <input
                    id="address-email"
                    type="email"
                    disabled
                    value={draft.account.email}
                    placeholder="Enter email"
                    className={inputBaseClass}
                  />
                </FormField>
              </div>
            )}

            {/* STEP 4: EDUCATION */}
            {currentStep === 4 && (
              <EducationStep
                entries={draft.education}
                onChange={(entries) =>
                  updateDraft((prev) => ({ ...prev, education: entries }))
                }
              />
            )}

            {/* STEP 5: SPIRITUAL EDUCATION */}
            {currentStep === 5 && (
              <SpiritualStep
                entries={draft.spiritual}
                onChange={(entries) =>
                  updateDraft((prev) => ({ ...prev, spiritual: entries }))
                }
              />
            )}

            {/* STEP 6: PROFESSIONAL */}
            {currentStep === 6 && (
              <ProfessionalStep
                entries={draft.professional}
                onChange={(entries) =>
                  updateDraft((prev) => ({ ...prev, professional: entries }))
                }
              />
            )}

            {/* STEP 7: GUBAE */}
            {currentStep === 7 && (
              <GubaeStep
                value={draft.gubae}
                errors={errors}
                onChange={(gubae) => {
                  updateDraft((prev) => ({ ...prev, gubae }));
                  clearErrorKey('willAttend');
                  clearErrorKey('familyMembersCount');
                }}
              />
            )}

            {/* STEP 8: REVIEW & SUBMIT */}
            {currentStep === 8 && (
              <div className="space-y-4">
                <WizardReviewStep
                  draft={draft}
                  stepErrors={reviewStepErrors}
                  error={errors.consent}
                  onJumpToStep={(s) => goToStep(s)}
                  onToggleConsent={(checked) => {
                    updateDraft((prev) => ({ ...prev, consentAccepted: checked }));
                    clearErrorKey('consent');
                  }}
                />
                {submitError && (
                  <p
                    role="alert"
                    className="flex items-start gap-2 rounded-md border border-danger/30 bg-danger-tint p-3 text-xs font-medium text-danger"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{submitError}</span>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Sticky Bottom Navigation Bar — stays reachable above phone bottom edge without hiding keyboard inputs */}
          <div className="sticky bottom-0 z-30 flex items-center justify-between gap-2.5 rounded-b-xl border-t border-parchment-border bg-white/95 px-3 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-6px_18px_rgba(19,43,39,0.06)] backdrop-blur-sm sm:px-8">
            <button
              type="button"
              disabled={currentStep === 1}
              onClick={() => goToStep(currentStep - 1)}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-md border border-parchment-rule bg-white px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-parchment disabled:cursor-not-allowed disabled:opacity-40 sm:px-5"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>ተመለስ</span>
            </button>

            {currentStep < WIZARD_STEPS.length ? (
              <button
                type="button"
                onClick={() => goToStep(currentStep + 1)}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-md bg-maroon px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-maroon-light sm:flex-none sm:px-7"
              >
                <span>ቀጥል / Next</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-md bg-forest px-5 py-2 text-sm font-semibold text-white transition-colors hover:opacity-90 disabled:opacity-60 sm:flex-none sm:px-7"
              >
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{submitting ? 'በመላክ ላይ...' : 'ምዝገባ አስረክብ / Submit'}</span>
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
