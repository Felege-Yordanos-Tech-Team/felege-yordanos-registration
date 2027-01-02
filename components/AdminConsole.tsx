'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpRight,
  Bell,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Eye,
  GitMerge,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeft,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { downloadCsvFile } from '@/lib/csv';
import { formatEthiopianDate } from '@/lib/ethiopian-calendar';
import { formatBytes, isSafeImageDataUrl } from '@/lib/media';
import {
  CUSTOM_OPTION_FIELD_META,
  FIELD_LIMITS,
  GUBAE_ATTENDANCE_OPTIONS,
  REFERENCE_OPTIONS,
  SCHOOL_INFO,
  type CustomOptionFieldKey,
} from '@/lib/reference-data';
import { memberRepository } from '@/lib/repository';
import { authClient } from '@/lib/auth/client';
import type {
  AdminStats,
  CustomOptionRecord,
  MemberFilter,
  MemberRecord,
  TrashMemberRecord,
} from '@/lib/types';
import { FormField, inputBaseClass } from './FormField';
import { LogoPlaceholder } from './LogoPlaceholder';
import { SearchableCombobox } from './SearchableCombobox';
import { MemberEditForm } from './MemberEditForm';

function getReferenceOptionsForField(field: CustomOptionFieldKey): readonly string[] {
  switch (field) {
    case 'educationField':
      return REFERENCE_OPTIONS.educationField;
    case 'educationInstitution':
      return REFERENCE_OPTIONS.educationInstitution;
    case 'spiritualEducation':
      return REFERENCE_OPTIONS.spiritualEducation;
    case 'spiritualPlace':
      return REFERENCE_OPTIONS.spiritualPlace;
    case 'spiritualTeacher':
      return REFERENCE_OPTIONS.spiritualTeacher;
    case 'city':
      return REFERENCE_OPTIONS.city;
    case 'subCity':
      return REFERENCE_OPTIONS.subCity;
  }
}

function ProfileField({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === undefined || value === null || value === '') return null;
  return (
    <div>
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="break-words">{value}</dd>
    </div>
  );
}

type AdminView = 'dashboard' | 'staff' | 'trash';
type StaffRole = 'data_entry' | 'super_admin';

interface StaffFormState {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
  role: StaffRole;
}

interface StaffFieldErrors {
  displayName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

interface ConfirmationRequest {
  title: string;
  message: string;
  confirmLabel: string;
  tone: 'danger' | 'brand';
  onConfirm: () => void | Promise<void>;
}

function ConfirmationModal({
  request,
  onCancel,
}: {
  request: ConfirmationRequest;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    confirmRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busy, onCancel]);

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await request.onConfirm();
      onCancel();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-ink/55 p-4 backdrop-blur-xs"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirmation-modal-title"
        aria-describedby="confirmation-modal-message"
        className="w-full max-w-md rounded-2xl border border-parchment-border bg-white p-5 shadow-2xl sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${request.tone === 'danger' ? 'bg-danger-tint text-danger' : 'bg-brand-tint text-brand'}`}>
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id="confirmation-modal-title" className="text-base font-bold text-ink">{request.title}</h2>
            <p id="confirmation-modal-message" className="mt-1.5 text-sm leading-6 text-ink-muted">{request.message}</p>
          </div>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onCancel} disabled={busy} className="min-h-[44px] rounded-md border border-parchment-rule bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-parchment disabled:cursor-not-allowed disabled:opacity-50">
            Cancel
          </button>
          <button ref={confirmRef} type="button" onClick={() => void handleConfirm()} disabled={busy} className={`min-h-[44px] rounded-md px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 ${request.tone === 'danger' ? 'bg-danger hover:opacity-90' : 'bg-maroon hover:bg-maroon-light'}`}>
            {busy ? 'Working…' : request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminConsole({ isSuperAdmin }: { isSuperAdmin: boolean }) {

  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [trashMembers, setTrashMembers] = useState<TrashMemberRecord[]>([]);
  const [trashTotal, setTrashTotal] = useState(0);
  const [stats, setStats] = useState<AdminStats>({
    total: 0,
    active: 0,
    inactive: 0,
    pendingUnverifiedOptions: 0,
    gubaeYes: 0,
    gubaeFamilyTotal: 0,
    membershipTypeDistribution: [],
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Inactive'>('All');
  const [membershipTypeFilter, setMembershipTypeFilter] = useState('');
  const [registrationTypeFilter, setRegistrationTypeFilter] = useState('');
  const [cohortYearFilter, setCohortYearFilter] = useState<number | ''>('');
  const [gubaeFilter, setGubaeFilter] = useState<'All' | 'yes' | 'no' | 'not_sure'>('All');
  const [onlyUnverified, setOnlyUnverified] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [trashPage, setTrashPage] = useState(1);
  const [trashPageSize, setTrashPageSize] = useState(5);
  const [trashLoading, setTrashLoading] = useState(false);
  const [trashLoadError, setTrashLoadError] = useState('');

  const [selectedMember, setSelectedMember] = useState<MemberRecord | null>(null);
  const [isEditingMember, setIsEditingMember] = useState(false);
  const [memberEditDirty, setMemberEditDirty] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [adminStatus, setAdminStatus] = useState<'Active' | 'Inactive'>('Inactive');
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [deletingMember, setDeletingMember] = useState(false);
  const [trashAction, setTrashAction] = useState<{ id: string; type: 'restore' | 'permanent-delete' } | null>(null);
  const [confirmation, setConfirmation] = useState<ConfirmationRequest | null>(null);
  const [adminFeedback, setAdminFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [mergeTargetMap, setMergeTargetMap] = useState<Record<string, string>>({});
  const [rejectNoteMap, setRejectNoteMap] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string>('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [analyticsView, setAnalyticsView] = useState<'status' | 'gubae'>('status');
  const [activeView, setActiveView] = useState<AdminView>('dashboard');
  const [staffForm, setStaffForm] = useState<StaffFormState>({
    displayName: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'data_entry',
  });
  const [staffFieldErrors, setStaffFieldErrors] = useState<StaffFieldErrors>({});
  const [staffSubmitting, setStaffSubmitting] = useState(false);
  const [staffFeedback, setStaffFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<{ fileId: string; url: string } | null>(null);
  const actionLockRef = useRef(false);
  const refreshGenerationRef = useRef(0);
  const trashRefreshGenerationRef = useRef(0);
  const openConfirmation = useCallback((request: ConfirmationRequest) => {
    setConfirmation(request);
  }, []);

  const cohortYears = useMemo(() => {
    const arr: number[] = [];
    for (let y = SCHOOL_INFO.cohortEndEC; y >= SCHOOL_INFO.cohortStartEC; y -= 1) {
      arr.push(y);
    }
    return arr;
  }, []);

  const currentFilter: MemberFilter = useMemo(
    () => ({
      search,
      status: statusFilter,
      membershipType: membershipTypeFilter,
      registrationType: registrationTypeFilter,
      cohortYearEC: cohortYearFilter,
      gubaeAttendance: gubaeFilter,
      onlyWithUnverifiedOptions: onlyUnverified,
      page,
      pageSize,
    }),
    [
      search,
      statusFilter,
      membershipTypeFilter,
      registrationTypeFilter,
      cohortYearFilter,
      gubaeFilter,
      onlyUnverified,
      page,
      pageSize,
    ]
  );

  const trashFilter: MemberFilter = useMemo(
    () => ({ ...currentFilter, page: trashPage, pageSize: trashPageSize }),
    [currentFilter, trashPage, trashPageSize]
  );

  const refreshData = useCallback(async (generation = ++refreshGenerationRef.current) => {
    if (generation !== refreshGenerationRef.current) return;
    setLoading(true);
    setLoadError('');
    try {
      const [pageRes, statsRes] = await Promise.all([
        memberRepository.listMembers(currentFilter),
        memberRepository.getStats(),
      ]);
      if (generation !== refreshGenerationRef.current) return;
      setMembers(pageRes.items);
      setTotal(pageRes.total);
      setStats(statsRes);
    } catch {
      if (generation === refreshGenerationRef.current) setLoadError('መረጃዎችን መጫን አልተቻለም፣ እባክዎ እንደገና ይሞክሩ / Failed to load records.');
    } finally {
      if (generation === refreshGenerationRef.current) setLoading(false);
    }
  }, [currentFilter]);

  const refreshTrash = useCallback(async (generation = ++trashRefreshGenerationRef.current) => {
    if (!isSuperAdmin || generation !== trashRefreshGenerationRef.current) return;
    setTrashLoading(true);
    setTrashLoadError('');
    try {
      const pageRes = await memberRepository.listTrashMembers(trashFilter);
      if (generation !== trashRefreshGenerationRef.current) return;
      setTrashMembers(pageRes.items);
      setTrashTotal(pageRes.total);
    } catch {
      if (generation === trashRefreshGenerationRef.current) {
        setTrashLoadError('Failed to load deleted member records.');
      }
    } finally {
      if (generation === trashRefreshGenerationRef.current) setTrashLoading(false);
    }
  }, [isSuperAdmin, trashFilter]);

  useEffect(() => {
    const generation = ++refreshGenerationRef.current;
    const timer = window.setTimeout(() => {
      void refreshData(generation);
    }, 150);
    return () => {
      window.clearTimeout(timer);
      refreshGenerationRef.current += 1;
    };
  }, [refreshData]);

  useEffect(() => {
    if (activeView !== 'trash' || !isSuperAdmin) return;
    const generation = ++trashRefreshGenerationRef.current;
    void refreshTrash(generation);
    return () => {
      trashRefreshGenerationRef.current += 1;
    };
  }, [activeView, isSuperAdmin, refreshTrash]);

  useEffect(() => {
    if (!selectedMember) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('print-member-open');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const close = () => {
          setSelectedMember(null);
          setIsEditingMember(false);
          setMemberEditDirty(false);
        };
        if (isEditingMember && memberEditDirty) {
          openConfirmation({
            title: 'Discard unsaved changes?',
            message: 'Your member edits have not been saved. Do you want to discard them?',
            confirmLabel: 'Discard changes',
            tone: 'danger',
            onConfirm: close,
          });
          return;
        }
        close();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.classList.remove('print-member-open');
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedMember, isEditingMember, memberEditDirty, openConfirmation]);

  useEffect(() => {
    const fileId = selectedMember?.personal.photo?.fileId;
    if (!fileId) return;
    let current = true;
    void fetch('/api/storage/download-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileId }),
      cache: 'no-store',
    }).then(async (response) => {
      if (!response.ok) return;
      const result = await response.json() as { url?: string };
      if (current && typeof result.url === 'string' && result.url.startsWith('https://')) setSelectedPhoto({ fileId, url: result.url });
    }).catch(() => undefined);
    return () => { current = false; };
  }, [selectedMember?.personal.photo?.fileId]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3500);
  };

  const openProfile = (member: MemberRecord) => {
    setSelectedMember(member);
    setIsEditingMember(false);
    setProfileFeedback(null);
    setAdminStatus(member.status);
    setAdminFeedback(null);
  };

  const openProfileForEdit = (member: MemberRecord) => {
    openProfile(member);
    setIsEditingMember(true);
  };

  const closeMemberProfile = () => {
    const close = () => {
      setSelectedMember(null);
      setIsEditingMember(false);
      setMemberEditDirty(false);
    };
    if (isEditingMember && memberEditDirty) {
      openConfirmation({
        title: 'Discard unsaved changes?',
        message: 'Your member edits have not been saved. Do you want to discard them?',
        confirmLabel: 'Discard changes',
        tone: 'danger',
        onConfirm: close,
      });
      return;
    }
    close();
  };

  const cancelMemberEdit = () => {
    const cancel = () => {
      setIsEditingMember(false);
      setMemberEditDirty(false);
    };
    if (memberEditDirty) {
      openConfirmation({
        title: 'Discard unsaved changes?',
        message: 'Your member edits have not been saved. Do you want to discard them?',
        confirmLabel: 'Discard changes',
        tone: 'danger',
        onConfirm: cancel,
      });
      return;
    }
    cancel();
  };

  const handleMemberSaved = (updated: MemberRecord) => {
    setSelectedMember(updated);
    setIsEditingMember(false);
    setMemberEditDirty(false);
    setProfileFeedback({ type: 'ok', text: 'Member details updated successfully.' });
    void refreshData();
  };

  const handleMemberReloaded = (latest: MemberRecord) => {
    setSelectedMember(latest);
    setMemberEditDirty(false);
    setAdminStatus(latest.status);
  };

  const moveMemberToTrash = async (target: MemberRecord) => {
    setDeletingMember(true);
    try {
      await memberRepository.deleteMember(target.id);
      if (selectedMember?.id === target.id) setSelectedMember(null);
      showToast('Member record moved to Trash.');
      void refreshData();
      if (activeView === 'trash') void refreshTrash();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not delete the member record.';
      if (selectedMember?.id === target.id) {
        setProfileFeedback({ type: 'err', text: message });
      } else {
        setLoadError(message);
      }
    } finally {
      setDeletingMember(false);
    }
  };

  const handleDeleteMember = (member?: MemberRecord) => {
    const target = member ?? selectedMember;
    if (!isSuperAdmin || !target || deletingMember || (target.id === selectedMember?.id && isEditingMember)) return;
    openConfirmation({
      title: 'Move member to Trash?',
      message: `${target.account.name} ${target.account.fatherName} (${target.referenceCode}) will leave the active member directory. You can restore this record from Trash later.`,
      confirmLabel: 'Move to Trash',
      tone: 'danger',
      onConfirm: () => moveMemberToTrash(target),
    });
  };

  const restoreMember = async (member: TrashMemberRecord) => {
    if (!isSuperAdmin || trashAction) return;
    setTrashAction({ id: member.id, type: 'restore' });
    setTrashLoadError('');
    try {
      await memberRepository.restoreMember(member.id);
      showToast('Member record restored.');
      void refreshData();
      void refreshTrash();
    } catch (error) {
      setTrashLoadError(error instanceof Error ? error.message : 'Could not restore the member record.');
    } finally {
      setTrashAction(null);
    }
  };

  const handleRestoreMember = (member: TrashMemberRecord) => {
    if (!isSuperAdmin || trashAction) return;
    openConfirmation({
      title: 'Restore member record?',
      message: `${member.fullName} will return to the active member directory with all saved Neon data intact.`,
      confirmLabel: 'Restore member',
      tone: 'brand',
      onConfirm: () => restoreMember(member),
    });
  };

  const permanentlyDeleteMember = async (member: TrashMemberRecord) => {
    if (!isSuperAdmin || trashAction) return;
    setTrashAction({ id: member.id, type: 'permanent-delete' });
    setTrashLoadError('');
    try {
      await memberRepository.permanentlyDeleteMember(member.id);
      showToast('Member record permanently deleted.');
      void refreshTrash();
    } catch (error) {
      setTrashLoadError(error instanceof Error ? error.message : 'Could not permanently delete the member record.');
    } finally {
      setTrashAction(null);
    }
  };

  const handlePermanentlyDeleteMember = (member: TrashMemberRecord) => {
    if (!isSuperAdmin || trashAction) return;
    openConfirmation({
      title: 'Permanently delete member?',
      message: `${member.fullName} (${member.referenceCode}) and its saved files will be permanently removed. This action cannot be undone.`,
      confirmLabel: 'Delete permanently',
      tone: 'danger',
      onConfirm: () => permanentlyDeleteMember(member),
    });
  };

  const handleSaveAdminFields = async () => {
    if (!isSuperAdmin || !selectedMember || actionLockRef.current) return;
    actionLockRef.current = true;
    setSavingAdmin(true);
    setAdminFeedback(null);
    try {
      const updated = await memberRepository.updateAdminFields({
        id: selectedMember.id,
        expectedVersion: selectedMember.version,
        status: adminStatus,
      });
      setSelectedMember(updated);
      setAdminFeedback({
        type: 'ok',
        text: 'የአስተዳዳሪ መረጃዎች በተሳካ ሁኔታ ተቀምጠዋል / Admin fields updated.',
      });
      void refreshData();
    } catch (err) {
      setAdminFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'መረጃውን ማስቀመጥ አልተቻለም / Failed to update record.',
      });
    } finally {
      setSavingAdmin(false);
      window.setTimeout(() => {
        actionLockRef.current = false;
      }, 150);
    }
  };

  const handleResolveOption = async (
    opt: CustomOptionRecord,
    action: 'approve' | 'merge' | 'reject'
  ) => {
    if (!selectedMember || actionLockRef.current) return;
    if (action === 'merge' && !mergeTargetMap[opt.id]?.trim()) {
      setAdminFeedback({
        type: 'err',
        text: 'እባክዎ ለማዋሃድ መጀመሪያ ነባር አማራጭ ይምረጡ / Please select an existing option to merge into.',
      });
      return;
    }
    actionLockRef.current = true;
    try {
      const updated = await memberRepository.resolveCustomOption({
        memberId: selectedMember.id,
        optionId: opt.id,
        action,
        mergedInto: action === 'merge' ? mergeTargetMap[opt.id] : undefined,
        reviewNote: action === 'reject' ? rejectNoteMap[opt.id] : undefined,
      });
      setSelectedMember(updated);
      setAdminFeedback({
        type: 'ok',
        text:
          action === 'approve'
            ? 'አማራጩ ጸድቋል / Custom option approved.'
            : action === 'merge'
              ? 'አማራጩ ከነባር ጋር ተዋህዷል / Merged into existing option.'
              : 'አማራጩ ውድቅ ተደርጓል / Custom option rejected.',
      });
      void refreshData();
    } catch (err) {
      setAdminFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update option.',
      });
    } finally {
      window.setTimeout(() => {
        actionLockRef.current = false;
      }, 150);
    }
  };

  const handleExportCsv = async () => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    try {
      const csv = await memberRepository.exportCsv({
        ...currentFilter,
        page: 1,
      });
      const dateStamp = new Date().toISOString().slice(0, 10);
      downloadCsvFile(csv, `felege-yordanos-members-${dateStamp}.csv`);
      showToast(`${Math.max(0, csv.split('\r\n').length - 1)} members exported as CSV.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not export member records.');
    } finally {
      window.setTimeout(() => {
        actionLockRef.current = false;
      }, 300);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('All');
    setMembershipTypeFilter('');
    setRegistrationTypeFilter('');
    setCohortYearFilter('');
    setGubaeFilter('All');
    setOnlyUnverified(false);
    setPage(1);
  };

  const openAdminView = (view: AdminView) => {
    if (view === 'trash') {
      resetFilters();
      setTrashPage(1);
    }
    setActiveView(view);
    if (view !== 'dashboard') setSelectedMember(null);
    setSidebarOpen(false);
  };

  const updateStaffForm = <K extends keyof StaffFormState>(field: K, value: StaffFormState[K]) => {
    setStaffForm((current) => ({ ...current, [field]: value }));
    setStaffFieldErrors((current) => ({ ...current, [field]: undefined }));
    setStaffFeedback(null);
  };

  const createStaffAccount = async (
    displayName: string,
    email: string,
    password: string,
    role: StaffRole,
  ) => {
    setStaffSubmitting(true);
    setStaffFeedback(null);
    try {
      const response = await fetch('/api/admin/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          email,
          displayName,
          password,
          roles: [role],
        }),
      });
      const data = (await response.json().catch(() => null)) as { error?: unknown } | null;
      if (!response.ok) {
        throw new Error(
          typeof data?.error === 'string' ? data.error : 'Could not add staff account.'
        );
      }

      setStaffForm({ displayName: '', email: '', password: '', confirmPassword: '', role: 'data_entry' });
      setStaffFeedback({ type: 'ok', text: 'Staff account created successfully.' });
    } catch (error) {
      setStaffFeedback({
        type: 'err',
        text: error instanceof Error ? error.message : 'Could not add staff account.',
      });
    } finally {
      setStaffForm((current) => ({ ...current, password: '', confirmPassword: '' }));
      setStaffSubmitting(false);
    }
  };

  const handleCreateStaff = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isSuperAdmin || staffSubmitting) return;

    const displayName = staffForm.displayName.trim();
    const email = staffForm.email.trim().toLowerCase();
    const password = staffForm.password;
    const errors: StaffFieldErrors = {};

    if (!displayName) errors.displayName = 'Display name is required.';
    if (displayName.length > 120) errors.displayName = 'Display name must be 120 characters or fewer.';
    if (!email || email.length > FIELD_LIMITS.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = 'Enter a valid email address.';
    }
    if (password.length < 12) errors.password = 'Password must be at least 12 characters.';
    if (new TextEncoder().encode(password).length > 1024) {
      errors.password = 'Password must be 1024 bytes or fewer.';
    }
    if (password !== staffForm.confirmPassword) {
      errors.confirmPassword = 'Passwords must match.';
    }

    setStaffFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setStaffFeedback(null);
      return;
    }
    if (staffForm.role === 'super_admin') {
      openConfirmation({
        title: 'Create super-admin account?',
        message: `${displayName} will receive full administrative access to member records and staff settings.`,
        confirmLabel: 'Create account',
        tone: 'brand',
        onConfirm: () => createStaffAccount(displayName, email, password, staffForm.role),
      });
      return;
    }

    await createStaffAccount(displayName, email, password, staffForm.role);
  };

  const handleSignOut = () => {
    setSelectedMember(null);
    void authClient.signOut().finally(() => {
      window.location.assign('/auth/sign-in?next=/admin');
    });
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const trashTotalPages = Math.max(1, Math.ceil(trashTotal / trashPageSize));
  const safeSelectedPhoto = isSafeImageDataUrl(selectedMember?.personal.photo?.previewDataUrl)
    ? selectedMember!.personal.photo!.previewDataUrl
    : selectedPhoto?.fileId === selectedMember?.personal.photo?.fileId ? selectedPhoto?.url : undefined;
  const membershipTotal = stats.membershipTypeDistribution.reduce((sum, item) => sum + item.count, 0);
  const activePct = stats.total > 0 ? Math.round((stats.active / stats.total) * 100) : 0;
  const inactivePct = stats.total > 0 ? Math.round((stats.inactive / stats.total) * 100) : 0;
  const gubaePct = stats.total > 0 ? Math.round((stats.gubaeYes / stats.total) * 100) : 0;
  const membershipGradient = (() => {
    if (membershipTotal === 0) return '#E8DEC3 0 100%';
    let cursor = 0;
    return stats.membershipTypeDistribution.map((item, index) => {
      const start = cursor;
      cursor += (item.count / membershipTotal) * 100;
      const color = ['#176B62', '#C9A34E', '#7E3F45', '#5C7880', '#A8783A'][index % 5];
      return `${color} ${start}% ${cursor}%`;
    }).join(', ');
  })();

  const printSelectedProfile = () => {
    if (isEditingMember) return;
    const profile = document.querySelector<HTMLElement>('.print-profile-sheet');
    if (!profile) {
      window.print();
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      window.print();
      return;
    }

    const styles = Array.from(document.head.querySelectorAll('link[rel="stylesheet"], style'))
      .map((element) => element.outerHTML)
      .join('');

    printWindow.document.open();
    printWindow.document.write(`
      <!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <title>Member Profile</title>
          ${styles}
          <style>
            @page { size: A4 portrait; margin: 12mm; }
            html, body { margin: 0; padding: 0; background: #fff; color: #132B27; }
            body { font-family: Arial, "Noto Sans Ethiopic", sans-serif; }
            .no-print { display: none !important; }
            .print-profile-sheet {
              display: block !important;
              width: 100% !important;
              max-width: none !important;
              height: auto !important;
              max-height: none !important;
              min-height: 0 !important;
              overflow: visible !important;
              border-radius: 0 !important;
              box-shadow: none !important;
              color: #132B27 !important;
              font-size: 9.5pt !important;
              line-height: 1.35 !important;
            }
            .print-profile-content {
              display: block !important;
              height: auto !important;
              max-height: none !important;
              overflow: visible !important;
              flex: none !important;
              padding: 6mm 0 0 !important;
              background: #fff !important;
            }
            .print-profile-content section {
              break-inside: avoid;
              page-break-inside: avoid;
              margin: 0 0 9px !important;
              padding: 10px 12px !important;
              border: 1px solid #D8CBA9 !important;
              border-radius: 8px !important;
              background: #fff !important;
              box-shadow: none !important;
            }
            .print-profile-content section > h3 {
              margin: 0 0 7px !important;
              color: #185F55 !important;
              font-size: 10.5pt !important;
              line-height: 1.25 !important;
            }
            .print-profile-content dl {
              display: grid !important;
              grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
              column-gap: 22px !important;
              row-gap: 7px !important;
            }
            .print-profile-content dt {
              margin: 0 0 2px !important;
              color: #64736F !important;
              font-size: 7.5pt !important;
              line-height: 1.2 !important;
            }
            .print-profile-content dd {
              margin: 0 !important;
              color: #132B27 !important;
              font-size: 9pt !important;
              line-height: 1.3 !important;
            }
            .print-profile-content p,
            .print-profile-content li {
              color: #132B27 !important;
              font-size: 9pt !important;
              line-height: 1.35 !important;
            }
            .print-profile-content ul { margin: 0 !important; padding-left: 16px !important; }
            .print-only.print-profile-brand {
              display: flex !important;
              align-items: center;
              justify-content: center;
              gap: 10px;
              text-align: center;
              border-bottom: 2px solid #185F55;
              padding-bottom: 9px;
            }
            .print-profile-brand > div:first-child { width: 42px !important; height: 42px !important; }
            .print-profile-brand h1 {
              margin: 0;
              color: #132B27;
              font-size: 14pt;
              line-height: 1.2;
            }
            .print-profile-brand p { margin: 2px 0 0; color: #526460; font-size: 8.5pt; line-height: 1.25; }
            .print-profile-brand .print-profile-member-name { color: #132B27; font-size: 11pt; font-weight: 700; }
            .print-profile-brand .print-profile-meta { color: #64736F; font-size: 8pt; }
          </style>
        </head>
        <body>${profile.outerHTML}</body>
      </html>
    `);
    printWindow.document.close();

    const print = () => {
      printWindow.focus();
      printWindow.print();
      window.setTimeout(() => printWindow.close(), 250);
    };
    const images = Array.from(printWindow.document.images);
    if (images.length === 0 || images.every((image) => image.complete)) {
      window.setTimeout(print, 150);
    } else {
      Promise.all(images.map((image) => new Promise<void>((resolve) => {
        image.addEventListener('load', () => resolve(), { once: true });
        image.addEventListener('error', () => resolve(), { once: true });
      }))).then(() => window.setTimeout(print, 150));
    }
  };

  return (
    <div className="flex min-h-dvh">
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed right-4 top-4 z-[60] flex max-w-sm items-start gap-3 rounded-xl border border-forest/30 bg-white px-4 py-3 text-sm font-medium text-forest shadow-xl ring-1 ring-ink/5 sm:right-6 sm:top-6"
        >
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-forest-tint">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 pt-1">{toast}</span>
          <button
            type="button"
            onClick={() => setToast('')}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-forest/70 transition-colors hover:bg-forest-tint hover:text-forest"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-ink/50 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`no-print emerald-pattern fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-gold/30 text-parchment transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } ${sidebarCollapsed ? 'lg:hidden' : ''}`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <LogoPlaceholder size="sm" tone="on-dark" />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-white">ፈለገ ዮርዳኖስ</p>
              <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-gold-soft/90">
                Sunday School Portal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-parchment/80 hover:bg-white/10 lg:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Dashboard navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
          <ul className="space-y-1">
            <li>
              <button
                type="button"
                onClick={() => {
                  resetFilters();
                  openAdminView('dashboard');
                }}
                aria-current={activeView === 'dashboard' ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                  activeView === 'dashboard'
                    ? 'bg-white/12 text-white ring-1 ring-white/15'
                    : 'text-parchment/80 hover:bg-white/8 hover:text-white'
                }`}
              >
                <LayoutDashboard className="h-4 w-4 shrink-0 text-gold-soft" aria-hidden="true" />
                <span>ዳሽቦርድ / Dashboard</span>
              </button>
            </li>
            <li>
              <Link
                href="/register"
                onClick={() => setSidebarOpen(false)}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-parchment/80 transition-colors hover:bg-white/8 hover:text-white"
              >
                <UserPlus className="h-4 w-4 shrink-0 text-gold-soft" aria-hidden="true" />
                <span>ምዝገባ / Registration</span>
              </Link>
            </li>
            <li>
              <button
                type="button"
                onClick={handleExportCsv}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-parchment/80 transition-colors hover:bg-white/8 hover:text-white"
              >
                <Download className="h-4 w-4 shrink-0 text-gold-soft" aria-hidden="true" />
                <span>CSV ላክ / Export CSV</span>
              </button>
            </li>
            {isSuperAdmin && (
              <li>
                <button
                  type="button"
                  onClick={() => openAdminView('trash')}
                  aria-current={activeView === 'trash' ? 'page' : undefined}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                    activeView === 'trash'
                      ? 'bg-white/12 text-white ring-1 ring-white/15'
                      : 'text-parchment/80 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <Trash2 className="h-4 w-4 shrink-0 text-gold-soft" aria-hidden="true" />
                  <span>Trash / Deleted Members</span>
                </button>
              </li>
            )}
            {isSuperAdmin && (
              <li>
                <button
                  type="button"
                  onClick={() => openAdminView('staff')}
                  aria-current={activeView === 'staff' ? 'page' : undefined}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                    activeView === 'staff'
                      ? 'bg-white/12 text-white ring-1 ring-white/15'
                      : 'text-parchment/80 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <Settings className="h-4 w-4 shrink-0 text-gold-soft" aria-hidden="true" />
                  <span>Settings / Staff Accounts</span>
                </button>
              </li>
            )}
          </ul>
        </nav>

        <div className="border-t border-white/10 p-3">
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-parchment/85 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>ውጣ / Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 border-b border-parchment-border bg-surface/90 backdrop-blur-xs">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5 text-xs sm:text-sm">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-parchment-border bg-white text-ink hover:bg-parchment lg:hidden"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setSidebarCollapsed((v) => !v)}
                aria-label={sidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}
                aria-pressed={!sidebarCollapsed}
                className="hidden h-9 w-9 items-center justify-center rounded-lg border border-parchment-border bg-white text-ink-muted transition-colors hover:bg-parchment hover:text-ink lg:inline-flex"
              >
                <PanelLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="hidden items-center gap-1.5 text-ink-muted sm:inline-flex">
                <span>Portal</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{activeView === 'staff' ? 'Settings' : 'Overview'}</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="truncate font-semibold text-ink">
                {activeView === 'staff' ? 'Staff Accounts' : activeView === 'trash' ? 'Trash' : 'Executive Dashboard'}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <Link
                href="/register"
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-brand px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-deep sm:text-sm"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Add Member</span>
              </Link>

              <button
                type="button"
                onClick={() => {
                  setOnlyUnverified((v) => !v);
                  setPage(1);
                }}
                aria-label="Toggle unverified options filter"
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-parchment-border bg-white text-ink hover:bg-parchment"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {stats.pendingUnverifiedOptions > 0 && (
                  <span className="tabular-nums absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold text-white">
                    {stats.pendingUnverifiedOptions}
                  </span>
                )}
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6">
          {activeView === 'staff' ? (
            <section aria-labelledby="staff-accounts-heading" className="space-y-5">
              <div>
                <p className="text-xs font-medium text-gold-dark">Settings</p>
                <h1 id="staff-accounts-heading" className="mt-1 text-2xl font-bold tracking-tight text-ink">
                  Staff Accounts
                </h1>
                <p className="mt-1 max-w-2xl text-sm text-ink-muted">
                  Create a staff account with the access level it needs. New users can sign in immediately after creation.
                </p>
              </div>

              <div className="max-w-2xl rounded-xl border border-parchment-border bg-surface p-5 shadow-xs sm:p-6">
                <div className="mb-5">
                  <h2 className="text-base font-bold text-ink">Create staff account</h2>
                  <p className="mt-1 text-xs text-ink-muted">All fields are required.</p>
                </div>

                <form onSubmit={handleCreateStaff} noValidate className="space-y-4">
                  <FormField
                    id="staff-display-name"
                    labelAm="የሰራተኛ ስም"
                    labelEn="Display name"
                    required
                    error={staffFieldErrors.displayName}
                  >
                    <input
                      id="staff-display-name"
                      type="text"
                      autoComplete="name"
                      maxLength={120}
                      value={staffForm.displayName}
                      onChange={(event) => updateStaffForm('displayName', event.target.value)}
                      aria-invalid={Boolean(staffFieldErrors.displayName)}
                      aria-describedby={staffFieldErrors.displayName ? 'staff-display-name-error' : undefined}
                      className={inputBaseClass}
                    />
                  </FormField>

                  <FormField
                    id="staff-email"
                    labelAm="ኢሜይል"
                    labelEn="Email"
                    required
                    error={staffFieldErrors.email}
                  >
                    <input
                      id="staff-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      maxLength={FIELD_LIMITS.email}
                      value={staffForm.email}
                      onChange={(event) => updateStaffForm('email', event.target.value)}
                      aria-invalid={Boolean(staffFieldErrors.email)}
                      aria-describedby={staffFieldErrors.email ? 'staff-email-error' : undefined}
                      className={inputBaseClass}
                    />
                  </FormField>

                  <FormField
                    id="staff-password"
                    labelAm="የይለፍ ቃል"
                    labelEn="Password"
                    required
                    hint="Use at least 12 characters."
                    error={staffFieldErrors.password}
                  >
                    <input
                      id="staff-password"
                      type="password"
                      autoComplete="new-password"
                      maxLength={1024}
                      value={staffForm.password}
                      onChange={(event) => updateStaffForm('password', event.target.value)}
                      aria-invalid={Boolean(staffFieldErrors.password)}
                      aria-describedby={staffFieldErrors.password ? 'staff-password-error' : 'staff-password-hint'}
                      className={inputBaseClass}
                    />
                  </FormField>

                  <FormField
                    id="staff-confirm-password"
                    labelAm="የይለፍ ቃል ማረጋገጫ"
                    labelEn="Confirm password"
                    required
                    error={staffFieldErrors.confirmPassword}
                  >
                    <input
                      id="staff-confirm-password"
                      type="password"
                      autoComplete="new-password"
                      maxLength={1024}
                      value={staffForm.confirmPassword}
                      onChange={(event) => updateStaffForm('confirmPassword', event.target.value)}
                      aria-invalid={Boolean(staffFieldErrors.confirmPassword)}
                      aria-describedby={staffFieldErrors.confirmPassword ? 'staff-confirm-password-error' : undefined}
                      className={inputBaseClass}
                    />
                  </FormField>

                  <FormField id="staff-role" labelAm="የመዳረሻ ደረጃ" labelEn="Access level" required>
                    <select
                      id="staff-role"
                      value={staffForm.role}
                      onChange={(event) => updateStaffForm('role', event.target.value as StaffRole)}
                      className={inputBaseClass}
                    >
                      <option value="data_entry">Data entry staff</option>
                      <option value="super_admin">Super admin</option>
                    </select>
                  </FormField>

                  {staffFeedback && (
                    <p
                      role={staffFeedback.type === 'ok' ? 'status' : 'alert'}
                      className={`flex items-start gap-2 rounded-lg border px-3.5 py-3 text-sm font-medium ${
                        staffFeedback.type === 'ok'
                          ? 'border-forest/30 bg-forest-tint text-forest'
                          : 'border-danger/30 bg-danger-tint text-danger'
                      }`}
                    >
                      {staffFeedback.type === 'ok' ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>{staffFeedback.text}</span>
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={staffSubmitting}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-md bg-maroon px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-maroon-light disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    <span>{staffSubmitting ? 'Creating account…' : 'Create staff account'}</span>
                  </button>
                </form>
              </div>
            </section>
          ) : null}
          {activeView === 'trash' && (
            <section aria-labelledby="trash-heading" className="space-y-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-medium text-gold-dark">Member Directory</p>
                  <h1 id="trash-heading" className="mt-1 text-2xl font-bold tracking-tight text-ink">
                    Trash
                  </h1>
                  <p className="mt-1 max-w-2xl text-sm text-ink-muted">
                    Restore deleted member records or permanently remove them.
                  </p>
                </div>
                <div className="w-full sm:max-w-xs">
                  <label htmlFor="trash-search" className="sr-only">Search deleted members</label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
                    <input
                      id="trash-search"
                      type="search"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setTrashPage(1);
                      }}
                      placeholder="Search deleted members"
                      className={`${inputBaseClass} pl-9`}
                    />
                  </div>
                </div>
              </div>

              {trashLoadError && (
                <div role="alert" className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger-tint px-4 py-3 text-sm font-medium text-danger">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{trashLoadError}</span>
                </div>
              )}

              <section className="overflow-hidden rounded-xl border border-parchment-border bg-surface shadow-xs">
                <div className="border-b border-parchment-border bg-parchment/40 px-4 py-3 text-xs text-ink-muted">
                  <span className="font-medium text-ink tabular-nums">
                    {trashLoading ? 'Loading deleted records…' : `${trashTotal} deleted records`}
                  </span>
                </div>

                {trashLoading ? (
                  <div className="space-y-3 p-4" aria-busy="true">
                    {[1, 2, 3].map((key) => (
                      <div key={key} className="space-y-2 border-b border-parchment-border pb-3 last:border-0">
                        <div className="h-4 w-2/5 rounded bg-parchment-deep" />
                        <div className="h-3 w-3/5 rounded bg-parchment" />
                      </div>
                    ))}
                  </div>
                ) : trashMembers.length === 0 ? (
                  <div className="px-6 py-12 text-center">
                    <p className="text-sm font-semibold text-ink">Trash is empty</p>
                    <p className="mt-1 text-xs text-ink-muted">No deleted members match the current search.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-parchment-border bg-parchment/60 text-xs font-semibold text-ink-muted">
                        <tr>
                          <th className="px-4 py-3">Full Name</th>
                          <th className="px-4 py-3">Reference</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-parchment-border">
                        {trashMembers.map((member) => {
                          const restoring = trashAction?.id === member.id && trashAction.type === 'restore';
                          const permanentlyDeleting = trashAction?.id === member.id && trashAction.type === 'permanent-delete';
                          const actionBusy = trashAction?.id === member.id;
                          return (
                            <tr key={member.id} className="hover:bg-parchment/40">
                              <td className="px-4 py-3">
                                <div className="font-semibold text-ink">
                                  {member.fullName}
                                </div>
                                <div className="text-xs text-ink-muted">{member.phone}</div>
                              </td>
                              <td className="px-4 py-3 text-xs tabular-nums text-ink">{member.referenceCode}</td>
                              <td className="px-4 py-3 text-xs text-ink">{member.status}</td>
                              <td className="px-4 py-3">
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void handleRestoreMember(member)}
                                    disabled={Boolean(trashAction)}
                                    className="inline-flex h-11 items-center gap-1.5 rounded-md border border-forest/40 bg-white px-3 text-forest transition-colors hover:bg-forest-tint disabled:cursor-not-allowed disabled:opacity-50"
                                    aria-label={`Restore ${member.fullName}'s record`}
                                    title="Restore member"
                                  >
                                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                                    <span className="hidden sm:inline">{restoring ? 'Restoring…' : 'Restore'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handlePermanentlyDeleteMember(member)}
                                    disabled={Boolean(trashAction)}
                                    className="inline-flex h-11 items-center gap-1.5 rounded-md border border-danger/40 bg-white px-3 text-danger transition-colors hover:bg-danger-tint disabled:cursor-not-allowed disabled:opacity-50"
                                    aria-label={`Permanently delete ${member.fullName}'s record`}
                                    title="Permanently delete member"
                                  >
                                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                                    <span className="hidden sm:inline">{permanentlyDeleting ? 'Deleting…' : 'Delete permanently'}</span>
                                  </button>
                                  {actionBusy && <span className="sr-only">Action in progress</span>}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {trashTotalPages > 1 && (
                  <div className="flex flex-col gap-3 border-t border-parchment-border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-ink-muted tabular-nums">Page {trashPage} of {trashTotalPages}</span>
                    <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
                      <label htmlFor="trash-rows-per-page" className="text-ink-muted">Rows per page</label>
                      <select
                        id="trash-rows-per-page"
                        value={trashPageSize}
                        onChange={(event) => {
                          setTrashPageSize(Number(event.target.value));
                          setTrashPage(1);
                        }}
                        className="h-10 rounded-md border border-parchment-rule bg-white px-3 text-sm font-medium text-ink outline-none transition-colors hover:border-maroon focus:border-maroon"
                      >
                        {[5, 10, 20, 50].map((size) => <option key={size} value={size}>{size}</option>)}
                      </select>
                      <button
                        type="button"
                        disabled={trashPage <= 1}
                        onClick={() => setTrashPage((current) => current - 1)}
                        className="min-h-10 rounded-md border border-parchment-rule bg-white px-3.5 font-medium text-ink transition-colors hover:bg-parchment disabled:cursor-not-allowed disabled:bg-parchment/40 disabled:text-ink-muted"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={trashPage >= trashTotalPages}
                        onClick={() => setTrashPage((current) => current + 1)}
                        className="min-h-10 rounded-md border border-maroon bg-white px-3.5 font-medium text-maroon transition-colors hover:bg-maroon-tint disabled:cursor-not-allowed disabled:border-parchment-rule disabled:bg-parchment/40 disabled:text-ink-muted"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </section>
          )}

          <div className={activeView === 'dashboard' ? 'space-y-6' : 'hidden'}>
          {/* Dark Emerald Greeting Banner */}
          <section className="emerald-hero-gradient relative overflow-hidden rounded-2xl px-6 py-7 text-white shadow-md sm:px-8">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-medium text-gold-soft/90">
                  {SCHOOL_INFO.shortNameAm}
                </p>
                <h1 className="mt-1.5 text-xl font-bold tracking-tight text-white sm:text-2xl">
                  እንኳን ደህና መጡ / <span className="text-gold-soft">Staff Dashboard</span>
                </h1>
                <p className="mt-1 text-xs text-parchment/80 sm:text-sm">
                  Here&apos;s an overview of registered members, verification status, and Gubae participation.
                </p>
              </div>
              <Link
                href="/register"
                className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-ink shadow-sm transition-colors hover:bg-gold-soft"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>ምዝገባ ጀምር / Register Member</span>
              </Link>
            </div>
          </section>

          {loadError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger-tint px-4 py-3 text-sm font-medium text-danger"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
          )}

          {/* 4-Column Executive KPI Cards */}
          <section aria-label="Dashboard analytics" className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-xl border border-parchment-border bg-surface p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-ink-muted">Total Members / ጠቅላላ አባላት</p>
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-brand-tint text-brand">
                    <Users className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-bold text-ink tabular-nums">{stats.total}</p>
                <div className="mt-3 flex items-center justify-between text-xs text-ink-muted">
                  <span>All registered records</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>

              <div className="rounded-xl border border-parchment-border border-b-2 border-b-brand bg-surface p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-ink-muted">Active / የተረጋገጡ</p>
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-forest-tint text-forest">
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-bold text-ink tabular-nums">{stats.active}</p>
                <div className="mt-3 flex items-center justify-between text-xs text-ink-muted tabular-nums">
                  <span>{activePct}% verified members</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>

              <div className="rounded-xl border border-parchment-border bg-surface p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-ink-muted">Pending / በማረጋገጫ ላይ</p>
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-gold-soft/75 text-gold-dark">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-bold text-ink tabular-nums">{stats.inactive}</p>
                <div className="mt-3 flex items-center justify-between text-xs text-ink-muted tabular-nums">
                  <span>{inactivePct}% awaiting review</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>

              <div className="rounded-xl border border-parchment-border bg-surface p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-ink-muted">Gubae Attendees / ጉባኤ</p>
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-brand-tint text-brand">
                    <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-bold text-ink tabular-nums">
                  {stats.gubaeYes}{' '}
                  <span className="text-base font-normal text-ink-muted">
                    (+{stats.gubaeFamilyTotal})
                  </span>
                </p>
                <div className="mt-3 flex items-center justify-between text-xs text-ink-muted tabular-nums">
                  <span>{stats.gubaeYes + stats.gubaeFamilyTotal} expected attendees</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-parchment-border bg-surface p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-ink">የአባልነት አይነት / Membership Type</h2>
                  <p className="text-xs text-ink-muted">Registration breakdown from Neon</p>
                </div>
                <span className="text-xs font-semibold text-ink-muted tabular-nums">{membershipTotal} members</span>
              </div>
              <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:items-center">
                <div
                  className="relative h-40 w-40 shrink-0 rounded-full"
                  style={{ background: `conic-gradient(${membershipGradient})` }}
                  role="img"
                  aria-label="Member distribution by membership type"
                >
                  <div className="absolute inset-5 flex items-center justify-center rounded-full bg-surface text-center">
                    <div>
                      <p className="text-2xl font-bold text-ink tabular-nums">{membershipTotal}</p>
                      <p className="text-[11px] text-ink-muted">members</p>
                    </div>
                  </div>
                </div>
                <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                  {stats.membershipTypeDistribution.map((item, index) => (
                    <div key={item.label} className="flex items-center justify-between gap-3 rounded-lg bg-parchment/60 px-3 py-2 text-xs">
                      <span className="flex min-w-0 items-center gap-2 font-medium text-ink">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: ['#176B62', '#C9A34E', '#7E3F45', '#5C7880', '#A8783A'][index % 5] }} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="font-bold text-ink tabular-nums">{item.count}</span>
                    </div>
                  ))}
                  {stats.membershipTypeDistribution.length === 0 && (
                    <p className="text-sm text-ink-muted">No registrations yet.</p>
                  )}
                </div>
              </div>
            </div>

            {/* Legacy analytics retained for compatibility; membership chart above is the dashboard view. */}
            <div className="hidden grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-parchment-border bg-surface p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-ink">Member Distribution</h2>
                    <p className="text-xs text-ink-muted">
                      Breakdown by verification status or Gubae attendance
                    </p>
                  </div>
                  <div className="inline-flex rounded-lg border border-parchment-border bg-parchment p-1 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setAnalyticsView('status')}
                      className={`rounded-md px-3 py-1.5 transition-colors ${
                        analyticsView === 'status'
                          ? 'bg-brand text-white shadow-xs'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      Status
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnalyticsView('gubae')}
                      className={`rounded-md px-3 py-1.5 transition-colors ${
                        analyticsView === 'gubae'
                          ? 'bg-brand text-white shadow-xs'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      Gubae
                    </button>
                  </div>
                </div>

                {analyticsView === 'status' ? (
                  <div className="mt-5 space-y-3.5">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-ink">Active / የተረጋገጡ</span>
                        <span className="tabular-nums font-semibold text-forest">
                          {stats.active} ({activePct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-parchment-deep">
                        <div
                          className="h-full rounded-full bg-forest transition-all"
                          style={{ width: `${activePct}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-ink">Inactive / በማረጋገጫ ላይ</span>
                        <span className="tabular-nums font-semibold text-gold-dark">
                          {stats.inactive} ({inactivePct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-parchment-deep">
                        <div
                          className="h-full rounded-full bg-gold transition-all"
                          style={{ width: `${inactivePct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 space-y-3.5">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-ink">Confirmed Gubae Members</span>
                        <span className="tabular-nums font-semibold text-brand">
                          {stats.gubaeYes} ({gubaePct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-parchment-deep">
                        <div
                          className="h-full rounded-full bg-brand transition-all"
                          style={{ width: `${gubaePct}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between rounded-lg bg-parchment/70 px-3.5 py-2.5 text-xs">
                      <span className="font-medium text-ink">Accompanying Family Members</span>
                      <span className="tabular-nums font-bold text-ink">
                        +{stats.gubaeFamilyTotal}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-parchment-border bg-surface p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-ink">Custom Options &amp; Review</h2>
                    <p className="text-xs text-ink-muted">
                      Member-submitted fields awaiting staff verification
                    </p>
                  </div>
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-gold-soft/75 text-gold-dark">
                    <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <div className="mt-5 flex items-end justify-between gap-4">
                  <div>
                    <p className="text-3xl font-bold text-gold-dark tabular-nums">
                      {stats.pendingUnverifiedOptions}
                    </p>
                    <p className="mt-1 text-xs text-ink-muted">
                      Unverified custom option entries
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOnlyUnverified(true);
                      setStatusFilter('All');
                      setPage(1);
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-parchment-rule bg-white px-4 py-2 text-xs font-semibold text-ink transition-colors hover:bg-parchment"
                  >
                    <span>Filter Unverified</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </section>

        {/* Member Directory Table (Desktop) / Cards (Mobile) */}
        <section className="overflow-hidden rounded-xl border border-parchment-border bg-surface shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-parchment-border bg-parchment/40 px-4 py-3 text-xs text-ink-muted">
            <span className="font-medium text-ink tabular-nums">
              {loading ? 'እባክዎ ይጠብቁ፣ በመጫን ላይ...' : `${total} መዝገቦች ተገኝተዋል / records`}
            </span>
          </div>

          {loading ? (
            <div className="divide-y divide-parchment-border p-4 space-y-3" aria-busy="true">
              {[1, 2, 3].map((k) => (
                <div key={k} className="pt-3 first:pt-0 space-y-2">
                  <div className="h-4 w-2/5 rounded bg-parchment-deep" />
                  <div className="h-3 w-3/5 rounded bg-parchment" />
                </div>
              ))}
            </div>
          ) : members.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-semibold text-ink">ምንም አባል አልተገኘም</p>
              <p className="mt-1 text-xs text-ink-muted">
                No members match the current search or filters.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 min-h-[44px] rounded-md border border-maroon px-4 text-xs font-semibold text-maroon hover:bg-maroon-tint"
              >
                ሁሉንም አሳይ / Reset Filters
              </button>
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-parchment-border bg-parchment/60 text-xs font-semibold text-ink-muted">
                    <tr>
                      <th className="w-12 px-4 py-3">#</th>
                      <th className="px-4 py-3">ሙሉ ስም / Full Name</th>
                      <th className="px-4 py-3">ስልክ / Phone</th>
                      <th className="px-4 py-3">ምዝገባ ዓ.ም.</th>
                      <th className="px-4 py-3">የአባልነት አይነት</th>
                      <th className="px-4 py-3 text-right">ድርጊት</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-parchment-border">
                    {members.map((m, idx) => {
                      const rowNumber = (page - 1) * pageSize + idx + 1;
                      const unverifiedCount = m.customOptions.filter(
                        (o) => o.status === 'unverified'
                      ).length;
                      return (
                        <tr key={m.id} className="hover:bg-parchment/40">
                          <td className="px-4 py-3 text-xs font-semibold text-ink-muted tabular-nums">
                            {rowNumber}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-ink">
                              {m.account.name} {m.account.fatherName} {m.personal.grandfatherName}
                            </div>
                            <div className="text-xs text-ink-muted">
                              {m.personal.baptismName || '—'}
                              {unverifiedCount > 0 && (
                                <span className="ml-2 font-medium text-gold-dark">
                                  · {unverifiedCount} unverified
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums text-ink">
                            {m.account.phone}
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums text-ink">
                            {formatEthiopianDate(m.personal.registrationDate) || '—'}
                          </td>
                          <td className="px-4 py-3 text-xs text-ink">
                            {m.membershipType || 'ያልተመደበ / Unassigned'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => openProfile(m)}
                              className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-parchment-rule bg-white text-ink transition-colors hover:border-maroon hover:bg-maroon-tint hover:text-maroon [&>span]:sr-only"
                              aria-label={`View ${m.account.name}'s profile`}
                              title="View profile"
                            >
                              <Eye className="h-4 w-4" aria-hidden="true" />
                              <span>መዝገብ / View</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openProfileForEdit(m)}
                              className="ml-2 inline-flex h-11 w-11 items-center justify-center rounded-md border border-maroon bg-maroon text-white transition-colors hover:bg-maroon-light"
                              aria-label={`Edit ${m.account.name}'s profile`}
                              title="Edit profile"
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </button>
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteMember(m)}
                                disabled={deletingMember}
                                className="ml-2 inline-flex h-11 w-11 items-center justify-center rounded-md border border-danger/40 bg-white text-danger transition-colors hover:bg-danger-tint disabled:cursor-not-allowed disabled:opacity-50"
                                aria-label={`Move ${m.account.name}'s record to Trash`}
                                title="Move to Trash"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile card list (one column on 360px phones) */}
              <ul className="divide-y divide-parchment-border md:hidden">
                {members.map((m) => {
                  const unverifiedCount = m.customOptions.filter(
                    (o) => o.status === 'unverified'
                  ).length;
                  return (
                    <li key={m.id} className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-ink break-words">
                            {m.account.name} {m.account.fatherName} {m.personal.grandfatherName}
                          </p>
                          <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                            {m.referenceCode} · {m.account.phone}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-xs font-bold ${
                            m.status === 'Active' ? 'text-forest' : 'text-gold-dark'
                          }`}
                        >
                          {m.status}
                        </span>
                      </div>
                      <p className="text-xs text-ink-muted">
                        {formatEthiopianDate(m.personal.registrationDate) || '—'} ·{' '}
                        {m.membershipType || 'Unassigned'}
                        {unverifiedCount > 0 && (
                          <span className="ml-1.5 font-medium text-gold-dark">
                            · {unverifiedCount} unverified
                          </span>
                        )}
                      </p>
                      <div className="flex gap-2">
                        <button
                        type="button"
                        onClick={() => openProfile(m)}
                        className="flex h-11 flex-1 items-center justify-center rounded-md border border-parchment-rule bg-white text-ink transition-colors hover:border-maroon hover:bg-maroon-tint hover:text-maroon [&>span]:sr-only"
                        aria-label={`View ${m.account.name}'s profile`}
                        title="View profile"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        <span>መዝገብ ክፈት / View Profile</span>
                      </button>
                        <button
                        type="button"
                        onClick={() => openProfileForEdit(m)}
                        className="h-11 flex-1 rounded-md border border-maroon bg-maroon text-white transition-colors hover:bg-maroon-light"
                        aria-label={`Edit ${m.account.name}'s profile`}
                        title="Edit profile"
                      >
                        <Pencil className="mx-auto h-4 w-4" aria-hidden="true" />
                        </button>
                        {isSuperAdmin && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteMember(m)}
                            disabled={deletingMember}
                            className="h-11 w-11 rounded-md border border-danger/40 bg-white text-danger transition-colors hover:bg-danger-tint disabled:cursor-not-allowed disabled:opacity-50"
                            aria-label={`Move ${m.account.name}'s record to Trash`}
                            title="Move to Trash"
                          >
                            <Trash2 className="mx-auto h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* Pagination */}
              {totalPages >= 1 && (
                <div className="flex flex-col gap-3 border-t border-parchment-border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-ink-muted tabular-nums">
                    Showing {total} total records
                  </span>
                  <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
                    <label htmlFor="rows-per-page" className="text-ink-muted">
                      Rows per page
                    </label>
                    <select
                      id="rows-per-page"
                      value={pageSize}
                      onChange={(event) => {
                        setPageSize(Number(event.target.value));
                        setPage(1);
                      }}
                      className="h-10 rounded-md border border-parchment-rule bg-white px-3 text-sm font-medium text-ink outline-none transition-colors hover:border-maroon focus:border-maroon"
                    >
                      {[5, 10, 20, 50].map((size) => (
                        <option key={size} value={size}>
                          {size}
                        </option>
                      ))}
                    </select>
                    <span className="ml-2 whitespace-nowrap text-ink tabular-nums">
                      Page {page} of {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                      className="min-h-10 rounded-md border border-parchment-rule bg-white px-3.5 font-medium text-ink transition-colors hover:bg-parchment disabled:cursor-not-allowed disabled:bg-parchment/40 disabled:text-ink-muted"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="min-h-10 rounded-md border border-maroon bg-white px-3.5 font-medium text-maroon transition-colors hover:bg-maroon-tint disabled:cursor-not-allowed disabled:border-parchment-rule disabled:bg-parchment/40 disabled:text-ink-muted"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
          </div>
      </main>

      {/* Member Profile Viewer / Editor Drawer (Full-screen 100dvh on phones) */}
      {selectedMember && (
        <div
          className="print-profile-overlay fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Member profile details"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeMemberProfile();
          }}
        >
          <div className="print-profile-sheet flex h-[calc(100dvh-1.5rem)] max-h-[92dvh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:h-[92dvh] sm:max-w-4xl">
            <div className="print-only print-profile-brand">
              <LogoPlaceholder size="sm" tone="on-light" />
              <div>
                <h1>ፈለገ ዮርዳኖስ ሰንበት ትምህርት ቤት</h1>
                <p className="print-profile-member-name">
                  {selectedMember.account.name} {selectedMember.account.fatherName}{' '}
                  {selectedMember.personal.grandfatherName}
                </p>
                <p className="print-profile-meta">{selectedMember.referenceCode} · Member Profile</p>
              </div>
            </div>
            <div className="no-print flex shrink-0 items-center justify-between gap-4 border-b border-parchment-border bg-white px-5 py-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-gold/60 bg-parchment">
                  {safeSelectedPhoto ? (
                    <img src={safeSelectedPhoto} alt="Member portrait" className="h-full w-full object-cover" />
                  ) : (
                    <LogoPlaceholder size="sm" tone="on-light" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted tabular-nums">
                      {selectedMember.referenceCode}
                    </p>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${selectedMember.status === 'Active' ? 'bg-forest-tint text-forest' : 'bg-gold-soft text-gold-dark'}`}>
                      {selectedMember.status}
                    </span>
                  </div>
                  <h2 className="truncate text-lg font-bold leading-tight text-ink sm:text-xl">
                    {selectedMember.account.name} {selectedMember.account.fatherName}{' '}
                    {selectedMember.personal.grandfatherName}
                  </h2>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteMember()}
                    disabled={deletingMember || isEditingMember}
                    className="flex h-11 w-11 items-center justify-center rounded-md border border-danger/40 bg-white text-danger hover:bg-danger-tint disabled:opacity-50"
                    aria-label={deletingMember ? 'Deleting member' : 'Delete member'}
                    title={deletingMember ? 'Deleting member' : 'Delete member'}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (isEditingMember) {
                      cancelMemberEdit();
                    } else {
                      setIsEditingMember(true);
                      setMemberEditDirty(false);
                    }
                    setProfileFeedback(null);
                  }}
                  className={`flex h-11 w-11 items-center justify-center rounded-md border transition-colors [&>span]:sr-only ${
                    isEditingMember
                      ? 'border-parchment-rule bg-white text-ink hover:bg-parchment'
                      : 'border-maroon bg-maroon text-white hover:bg-maroon-light'
                  }`}
                  aria-label={isEditingMember ? 'Cancel editing' : 'Edit profile'}
                  title={isEditingMember ? 'Cancel editing' : 'Edit profile'}
                >
                  {isEditingMember ? <X className="h-4 w-4" aria-hidden="true" /> : <Pencil className="h-4 w-4" aria-hidden="true" />}
                  <span>{isEditingMember ? 'Cancel' : 'Edit'}</span>
                </button>
                <button
                  type="button"
                  onClick={printSelectedProfile}
                  disabled={isEditingMember}
                  className="flex h-11 w-11 items-center justify-center rounded-md border border-parchment-rule bg-white text-ink hover:bg-parchment disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label="Print profile"
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={closeMemberProfile}
                  className="flex h-11 w-11 items-center justify-center rounded-md text-ink-muted hover:bg-parchment-deep"
                  aria-label="Close profile"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="print-profile-content flex flex-1 flex-col gap-6 overflow-y-auto bg-surface px-4 py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6">
              {profileFeedback && (
                <div
                  role={profileFeedback.type === 'ok' ? 'status' : 'alert'}
                  className={`no-print flex items-center gap-2 rounded-lg border px-3.5 py-3 text-sm font-medium ${
                    profileFeedback.type === 'ok'
                      ? 'border-forest/30 bg-forest-tint text-forest'
                      : 'border-danger/30 bg-danger-tint text-danger'
                  }`}
                >
                  {profileFeedback.type === 'ok' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{profileFeedback.text}</span>
                </div>
              )}

              {/* Admin-Only Fields Section */}
              {isSuperAdmin ? (
                <section className="no-print order-last space-y-4 rounded-xl border border-brand/20 bg-brand-tint/35 p-5 shadow-sm">
                <h3 className="text-sm font-bold text-maroon">
                  የአስተዳዳሪ ብቻ መረጃዎች / Admin-Only Fields
                </h3>

                <div className="grid grid-cols-1 gap-4">
                  <FormField id="admin-status" labelAm="ሁኔታ" labelEn="Status">
                    <select
                      id="admin-status"
                      value={adminStatus}
                      onChange={(e) =>
                        setAdminStatus(e.target.value as 'Active' | 'Inactive')
                      }
                      className={inputBaseClass}
                    >
                      {REFERENCE_OPTIONS.status.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>

                {adminFeedback && (
                  <p
                    role="status"
                    className={`flex items-center gap-1.5 text-xs font-medium ${
                      adminFeedback.type === 'ok' ? 'text-forest' : 'text-danger'
                    }`}
                  >
                    {adminFeedback.type === 'ok' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{adminFeedback.text}</span>
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingAdmin}
                    onClick={handleSaveAdminFields}
                    className="min-h-[44px] w-full rounded-md bg-maroon px-5 py-2 text-sm font-semibold text-white hover:bg-maroon-light disabled:opacity-60 sm:w-auto"
                  >
                    {savingAdmin ? 'በማስቀመጥ ላይ...' : 'ለውጦችን አስቀምጥ / Save Admin Fields'}
                  </button>
                </div>
                </section>
              ) : (
                <section className="no-print order-last space-y-3 rounded-xl border border-parchment-border bg-parchment/40 p-5">
                  <h3 className="text-sm font-bold text-ink">Admin-Only Fields</h3>
                  <p className="text-xs text-ink-muted">These fields are visible but can only be changed by a super admin.</p>
                  <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <ProfileField label="Membership type" value={selectedMember.membershipType} />
                    <ProfileField label="Status" value={selectedMember.status} />
                  </dl>
                </section>
              )}

              {/* Photo & Form metadata */}
              {selectedMember.personal.formFile && (
                <section className="rounded-xl border border-parchment-border bg-white p-4 shadow-sm">
                  <div className="min-w-0 text-xs text-ink-muted break-words">
                    <p className="font-semibold text-ink">የተሰቀለ ፎርም / Uploaded Form</p>
                    <p>
                      {selectedMember.personal.formFile.fileName} (
                      {formatBytes(selectedMember.personal.formFile.sizeBytes)})
                    </p>
                  </div>
                </section>
              )}

              {isEditingMember && (
                <MemberEditForm
                  key={`${selectedMember.id}-${selectedMember.updatedAt}`}
                  member={selectedMember}
                  onSaved={handleMemberSaved}
                  onReloadLatest={handleMemberReloaded}
                  onDirtyChange={setMemberEditDirty}
                  onCancel={cancelMemberEdit}
                />
              )}

              {/* Profile Details */}
              {!isEditingMember && <>
              <section className="space-y-3 rounded-xl border border-parchment-border bg-white p-5 shadow-sm">
                <h3 className="text-sm font-bold text-ink">የግል እና መገናኛ መረጃ / Personal & Contact</h3>
                <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <ProfileField label="ማዕረግ / Title" value={selectedMember.personal.rank} />
                  <ProfileField label="የእናት ሙሉ ስም / Mother" value={selectedMember.personal.motherFullName} />
                  <ProfileField
                    label="የትውልድ ቀን / Birth Date"
                    value={formatEthiopianDate(selectedMember.personal.birthDate, { includeGregorian: true })}
                  />
                  <ProfileField
                    label="የምዝገባ ቀን / Reg Date"
                    value={formatEthiopianDate(selectedMember.personal.registrationDate, { includeGregorian: true })}
                  />
                  <ProfileField label="የክርስትና ስም / Baptism Name" value={selectedMember.personal.baptismName} />
                  <ProfileField label="ቤተክርስቲያን / Baptism Church" value={selectedMember.personal.baptismChurch} />
                  <ProfileField label="ፆታ / Gender" value={selectedMember.personal.gender} />
                  <ProfileField label="የጋብቻ ሁኔታ / Marital Status" value={selectedMember.personal.maritalStatus} />
                  <ProfileField label="የምዝገባ አይነት / Registration Type" value={selectedMember.personal.registrationType} />
                  <ProfileField label="ስልክ / Phone" value={selectedMember.account.phone} />
                  <ProfileField label="ኢሜይል / Email" value={selectedMember.account.email} />
                  <ProfileField
                    label="የንስሐ አባት / Confessor"
                    value={[selectedMember.personal.confessorName, selectedMember.personal.confessorPhone && `(${selectedMember.personal.confessorPhone})`].filter(Boolean).join(' ')}
                  />
                  <ProfileField
                    label="የአደጋ ጊዜ ተጠሪ / Emergency"
                    value={[selectedMember.personal.emergencyName, selectedMember.personal.emergencyRelationship && `— ${selectedMember.personal.emergencyRelationship}`, selectedMember.personal.emergencyPhone && `(${selectedMember.personal.emergencyPhone})`].filter(Boolean).join(' ')}
                  />
                </dl>
              </section>

              <section className="space-y-3 rounded-xl border border-parchment-border bg-white p-5 shadow-sm">
                <h3 className="text-sm font-bold text-ink">አድራሻ / Address</h3>
                <p className="text-sm text-ink break-words">
                  {[
                    selectedMember.address.country,
                    selectedMember.address.region && `ክልል: ${selectedMember.address.region}`,
                    selectedMember.address.zone && `ዞን: ${selectedMember.address.zone}`,
                    selectedMember.address.city +
                      (selectedMember.address.cityUnverified ? ' (unverified)' : ''),
                    selectedMember.address.subCity &&
                      `ክፍለ ከተማ: ${selectedMember.address.subCity}${selectedMember.address.subCityUnverified ? ' (unverified)' : ''}`,
                    selectedMember.address.woreda && `ወረዳ: ${selectedMember.address.woreda}`,
                    selectedMember.address.sefer && `ሰፈር: ${selectedMember.address.sefer}`,
                    selectedMember.address.houseNumber && `ቤት ቁ.: ${selectedMember.address.houseNumber}`,
                  ]
                    .filter(Boolean)
                    .join(' · ') || '—'}
                </p>
                {selectedMember.address.secondaryPhone && (
                  <p className="text-xs text-ink-muted tabular-nums">
                    ተጨማሪ ስልክ: {selectedMember.address.secondaryPhone}
                  </p>
                )}
              </section>
              </>}

              {selectedMember.education.length > 0 && (
                <section className="space-y-3 rounded-xl border border-parchment-border bg-white p-5 shadow-sm">
                  <h3 className="text-sm font-bold text-ink">ትምህርት / Education</h3>
                  <ul className="space-y-1.5 text-sm break-words">
                    {selectedMember.education.map((e) => (
                      <li key={e.id}>
                        <strong>{e.level || '—'}</strong> · {e.field || '—'} — {e.institution || '—'}
                        {(e.startDate || e.endDate || e.tillPresent) && (
                          <span className="mt-0.5 block text-xs text-ink-muted">
                            {[
                              e.startDate && `Start: ${formatEthiopianDate(e.startDate, { includeGregorian: true })}`,
                              e.tillPresent ? 'Present' : e.endDate && `End: ${formatEthiopianDate(e.endDate, { includeGregorian: true })}`,
                            ].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {selectedMember.spiritual.length > 0 && (
                <section className="space-y-3 rounded-xl border border-parchment-border bg-white p-5 shadow-sm">
                  <h3 className="text-sm font-bold text-ink">መንፈሳዊ ትምህርት / Spiritual Education</h3>
                  <ul className="space-y-1.5 text-sm break-words">
                    {selectedMember.spiritual.map((s) => (
                      <li key={s.id}>
                        <strong>{s.spiritualEducation || '—'}</strong> · {s.place || '—'}{' '}
                        {s.grantedBy && `(${s.grantedBy})`}
                        {(s.startDate || s.endDate) && (
                          <span className="mt-0.5 block text-xs text-ink-muted">
                            {[
                              s.startDate && `Start: ${formatEthiopianDate(s.startDate, { includeGregorian: true })}`,
                              s.endDate && `End: ${formatEthiopianDate(s.endDate, { includeGregorian: true })}`,
                            ].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {selectedMember.professional.length > 0 && (
                <section className="space-y-3 rounded-xl border border-parchment-border bg-white p-5 shadow-sm">
                  <h3 className="text-sm font-bold text-ink">ሥራ / Professional</h3>
                  <ul className="space-y-1.5 text-sm break-words">
                    {selectedMember.professional.map((p) => (
                      <li key={p.id}>
                        <strong>{p.role || p.occupation || '—'}</strong> · {p.employer || '—'}
                        {p.workLocation && ` · ${p.workLocation}`}
                        {(p.startDate || p.endDate || p.currentlyWorking) && (
                          <span className="mt-0.5 block text-xs text-ink-muted">
                            {[
                              p.startDate && `Start: ${formatEthiopianDate(p.startDate, { includeGregorian: true })}`,
                              p.currentlyWorking ? 'Currently working' : p.endDate && `End: ${formatEthiopianDate(p.endDate, { includeGregorian: true })}`,
                            ].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="space-y-3 rounded-xl border border-parchment-border bg-white p-5 shadow-sm">
                <h3 className="text-sm font-bold text-ink">ጉባኤ / Gubae</h3>
                <p className="text-sm text-ink tabular-nums">
                  ተሳትፎ:{' '}
                  <strong>
                    {GUBAE_ATTENDANCE_OPTIONS.find((o) => o.value === selectedMember.gubae.willAttend)
                      ?.labelAm ?? '—'}
                  </strong>{' '}
                  · የቤተሰብ አባላት: <strong>{selectedMember.gubae.familyMembersCount}</strong>
                </p>
                {selectedMember.gubae.formerContacts.length > 0 && (
                  <ul className="space-y-1 text-xs text-ink-muted tabular-nums">
                    {selectedMember.gubae.formerContacts.map((c) => (
                      <li key={c.id}>
                        {c.name} — {c.phone}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
      {confirmation && (
        <ConfirmationModal request={confirmation} onCancel={() => setConfirmation(null)} />
      )}
      </div>
    </div>
  );
}
