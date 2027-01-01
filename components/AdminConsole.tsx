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
  Lock,
  LogOut,
  Menu,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { buildMembersCsv, downloadCsvFile } from '@/lib/csv';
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
} from '@/lib/types';
import { FormField, inputBaseClass } from './FormField';
import { LogoPlaceholder } from './LogoPlaceholder';
import { SearchableCombobox } from './SearchableCombobox';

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

export function AdminConsole() {
  const [unlocked] = useState(true);
  const [demoEmail, setDemoEmail] = useState('');
  const [loginError, setLoginError] = useState('');

  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<AdminStats>({
    total: 0,
    active: 0,
    inactive: 0,
    pendingUnverifiedOptions: 0,
    gubaeYes: 0,
    gubaeFamilyTotal: 0,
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
  const pageSize = 15;

  const [selectedMember, setSelectedMember] = useState<MemberRecord | null>(null);
  const [adminDocNumber, setAdminDocNumber] = useState('');
  const [adminMembershipType, setAdminMembershipType] = useState('');
  const [adminStatus, setAdminStatus] = useState<'Active' | 'Inactive'>('Inactive');
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [adminFeedback, setAdminFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [mergeTargetMap, setMergeTargetMap] = useState<Record<string, string>>({});
  const [rejectNoteMap, setRejectNoteMap] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string>('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [analyticsView, setAnalyticsView] = useState<'status' | 'gubae'>('status');
  const actionLockRef = useRef(false);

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
    ]
  );

  const refreshData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [pageRes, statsRes] = await Promise.all([
        memberRepository.listMembers(currentFilter),
        memberRepository.getStats(),
      ]);
      setMembers(pageRes.items);
      setTotal(pageRes.total);
      setStats(statsRes);
    } catch {
      setLoadError('መረጃዎችን መጫን አልተቻለም፣ እባክዎ እንደገና ይሞክሩ / Failed to load records.');
    } finally {
      setLoading(false);
    }
  }, [currentFilter]);

  useEffect(() => {
    if (!unlocked) return;
    const timer = window.setTimeout(() => {
      void refreshData();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [unlocked, refreshData]);

  useEffect(() => {
    if (!selectedMember) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedMember(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedMember]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3500);
  };

  const openProfile = (member: MemberRecord) => {
    setSelectedMember(member);
    setAdminDocNumber(member.documentNumber);
    setAdminMembershipType(member.membershipType);
    setAdminStatus(member.status);
    setAdminFeedback(null);
  };

  const handleSaveAdminFields = async () => {
    if (!selectedMember || actionLockRef.current) return;
    actionLockRef.current = true;
    setSavingAdmin(true);
    setAdminFeedback(null);
    try {
      const updated = await memberRepository.updateAdminFields({
        id: selectedMember.id,
        expectedUpdatedAt: selectedMember.updatedAt,
        documentNumber: adminDocNumber,
        membershipType: adminMembershipType,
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
      const allFiltered = await memberRepository.listAllForExport({
        ...currentFilter,
        page: 1,
        pageSize: 10000,
      });
      const csv = buildMembersCsv(allFiltered);
      const dateStamp = new Date().toISOString().slice(0, 10);
      downloadCsvFile(csv, `felege-yordanos-members-${dateStamp}.csv`);
      showToast(`${allFiltered.length} አባላት ወደ CSV ተልከዋል (UTF-8 BOM & Text Phones)`);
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

  const handleDemoUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (demoEmail.length > FIELD_LIMITS.email) {
      setLoginError('እባክዎ ኢሜይል ከ160 ፊደላት አያስበልጡ / Email too long.');
      return;
    }
  };

  const handleSignOut = () => {
    setSelectedMember(null);
    void authClient.signOut().finally(() => {
      window.location.assign('/auth/sign-in?next=/admin');
    });
  };

  /* ---------------- DEMO Login Gate Screen ---------------- */
  if (!unlocked) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-parchment px-4 py-10">
        <div className="w-full max-w-md rounded-lg border border-parchment-rule bg-white p-5 shadow-sm sm:p-8">
          <div className="flex flex-col items-center text-center">
            <LogoPlaceholder size="sm" tone="on-light" />
            <p className="mt-4 text-xs font-bold tracking-wider text-gold-dark">
              DEMO ONLY — UI PREVIEW
            </p>
            <h1 className="mt-1 text-lg font-bold text-maroon">
              የማሳያ አስተዳዳሪ መግቢያ / Demo Admin Login
            </h1>
            <p className="mt-1 text-xs text-ink-muted">
              {SCHOOL_INFO.shortNameAm}
            </p>
          </div>

          <div className="mt-5 rounded-md border border-gold bg-gold-soft/40 p-3.5 text-xs leading-relaxed text-ink">
            <p className="flex items-start gap-2 font-semibold">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-gold-dark" aria-hidden="true" />
              <span>ማስታወቂያ / Demo Mode Only</span>
            </p>
            <p className="mt-1 text-ink-muted">
              ይህ መግቢያ ለUI ማሳያ ብቻ ነው፤ ምንም እውነተኛ የይለፍ ቃል ወይም ማረጋገጫ የለውም። እውነተኛ የአባላት መረጃ ከመጠቀም በፊት የአካባቢ PostgreSQL ማረጋገጫ መዋቀር አለበት። MFA ለጊዜው አልተነቃም፤ ዝርዝሩን በ <code>SECURITY.md</code> ይመልከቱ።
            </p>
          </div>

          <form onSubmit={handleDemoUnlock} className="mt-5 space-y-4">
            <FormField
              id="admin-demo-email"
              labelAm="የማሳያ ኢሜይል (አማራጭ)"
              labelEn="Demo Email (optional)"
              error={loginError}
            >
              <input
                id="admin-demo-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={FIELD_LIMITS.email}
                value={demoEmail}
                onChange={(e) => setDemoEmail(e.target.value)}
                placeholder="demo@example.test"
                className={inputBaseClass}
              />
            </FormField>

            <button
              type="submit"
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-maroon px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-light"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>የማሳያ ዳሽቦርድ ክፈት / Open Demo Preview</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safeSelectedPhoto = isSafeImageDataUrl(selectedMember?.personal.photo?.previewDataUrl)
    ? selectedMember!.personal.photo!.previewDataUrl
    : undefined;
  const activePct = stats.total > 0 ? Math.round((stats.active / stats.total) * 100) : 0;
  const inactivePct = stats.total > 0 ? Math.round((stats.inactive / stats.total) * 100) : 0;
  const gubaePct = stats.total > 0 ? Math.round((stats.gubaeYes / stats.total) * 100) : 0;

  return (
    <div className="flex min-h-dvh">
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
        }`}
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

        <nav aria-label="Dashboard navigation" className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          <div>
            <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-parchment/50">
              Main / ዋና
            </p>
            <ul className="mt-2 space-y-1">
              <li>
                <button
                  type="button"
                  onClick={() => {
                    resetFilters();
                    setSidebarOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                    statusFilter === 'All' && !onlyUnverified && gubaeFilter === 'All'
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
                  onClick={() => {
                    setStatusFilter('Inactive');
                    setOnlyUnverified(false);
                    setGubaeFilter('All');
                    setPage(1);
                    setSidebarOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                    statusFilter === 'Inactive'
                      ? 'bg-white/12 text-white ring-1 ring-white/15'
                      : 'text-parchment/80 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Clock className="h-4 w-4 shrink-0 text-gold-soft" aria-hidden="true" />
                    <span>በማረጋገጫ ላይ / Pending</span>
                  </span>
                  {stats.inactive > 0 && (
                    <span className="tabular-nums rounded-full bg-gold/25 px-2 py-0.5 text-[11px] font-bold text-gold-soft">
                      {stats.inactive}
                    </span>
                  )}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setOnlyUnverified(true);
                    setStatusFilter('All');
                    setGubaeFilter('All');
                    setPage(1);
                    setSidebarOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                    onlyUnverified
                      ? 'bg-white/12 text-white ring-1 ring-white/15'
                      : 'text-parchment/80 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-gold-soft" aria-hidden="true" />
                    <span>ያልተረጋገጡ / Unverified</span>
                  </span>
                  {stats.pendingUnverifiedOptions > 0 && (
                    <span className="tabular-nums rounded-full bg-gold/25 px-2 py-0.5 text-[11px] font-bold text-gold-soft">
                      {stats.pendingUnverifiedOptions}
                    </span>
                  )}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setGubaeFilter('yes');
                    setStatusFilter('All');
                    setOnlyUnverified(false);
                    setPage(1);
                    setSidebarOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                    gubaeFilter === 'yes'
                      ? 'bg-white/12 text-white ring-1 ring-white/15'
                      : 'text-parchment/80 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <CalendarCheck className="h-4 w-4 shrink-0 text-gold-soft" aria-hidden="true" />
                  <span>ጉባኤ / Gubae List</span>
                </button>
              </li>
            </ul>
          </div>

          <div>
            <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-parchment/50">
              Actions / ተግባራት
            </p>
            <ul className="mt-2 space-y-1">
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
            </ul>
          </div>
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
              <span className="hidden items-center gap-1.5 text-ink-muted sm:inline-flex">
                <span>Portal</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Overview</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="truncate font-semibold text-ink">
                Executive Dashboard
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

          {toast && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-forest/30 bg-forest-tint px-4 py-3 text-sm font-medium text-forest"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{toast}</span>
            </div>
          )}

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

            {/* 2-Column Analytics Breakdown */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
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

        {/* Search & Filters */}
        <section className="space-y-4 rounded-xl border border-parchment-border bg-surface p-4 shadow-xs sm:p-5">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                maxLength={120}
                aria-label="Search members"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="በስም፣ በዶክ. ቁጥር ወይም በስልክ ፈልግ..."
                className={`${inputBaseClass} pl-10`}
              />
            </div>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'All' | 'Active' | 'Inactive');
                setPage(1);
              }}
              className={`${inputBaseClass} md:col-span-2`}
            >
              <option value="All">ሁኔታ፡ ሁሉም</option>
              {REFERENCE_OPTIONS.status.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by membership type"
              value={membershipTypeFilter}
              onChange={(e) => {
                setMembershipTypeFilter(e.target.value);
                setPage(1);
              }}
              className={`${inputBaseClass} md:col-span-3`}
            >
              <option value="">የአባልነት አይነት፡ ሁሉም</option>
              {REFERENCE_OPTIONS.membershipType.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by registration year cohort"
              value={cohortYearFilter}
              onChange={(e) => {
                setCohortYearFilter(e.target.value ? Number(e.target.value) : '');
                setPage(1);
              }}
              className={`${inputBaseClass} tabular-nums md:col-span-2`}
            >
              <option value="">ዓ.ም. / Year</option>
              {cohortYears.map((y) => (
                <option key={y} value={y}>
                  {y} ዓ.ም.
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-3 border-t border-parchment-border pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="grid grid-cols-1 gap-3 sm:flex sm:flex-wrap sm:items-center">
              <select
                aria-label="Filter by registration type"
                value={registrationTypeFilter}
                onChange={(e) => {
                  setRegistrationTypeFilter(e.target.value);
                  setPage(1);
                }}
                className={`${inputBaseClass} sm:w-auto`}
              >
                <option value="">የምዝገባ አይነት፡ ሁሉም</option>
                {REFERENCE_OPTIONS.registrationType.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by Gubae attendance"
                value={gubaeFilter}
                onChange={(e) => {
                  setGubaeFilter(e.target.value as 'All' | 'yes' | 'no' | 'not_sure');
                  setPage(1);
                }}
                className={`${inputBaseClass} sm:w-auto`}
              >
                <option value="All">ጉባኤ፡ ሁሉም</option>
                {GUBAE_ATTENDANCE_OPTIONS.map((g) => (
                  <option key={g.value} value={g.value}>
                    ጉባኤ፡ {g.labelAm} ({g.labelEn})
                  </option>
                ))}
              </select>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
                <input
                  type="checkbox"
                  checked={onlyUnverified}
                  onChange={(e) => {
                    setOnlyUnverified(e.target.checked);
                    setPage(1);
                  }}
                  className="h-5 w-5 shrink-0 accent-maroon"
                />
                <span>ያልተረጋገጡ አማራጮች ያላቸው ብቻ</span>
              </label>
            </div>

            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-parchment-rule px-4 text-xs font-semibold text-maroon hover:bg-parchment"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>ማጣሪያ አጽዳ / Reset</span>
            </button>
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
                      <th className="px-4 py-3">ኮድ / ዶክ. ቁጥር</th>
                      <th className="px-4 py-3">ሙሉ ስም / Full Name</th>
                      <th className="px-4 py-3">ስልክ / Phone</th>
                      <th className="px-4 py-3">ምዝገባ ዓ.ም.</th>
                      <th className="px-4 py-3">የአባልነት አይነት</th>
                      <th className="px-4 py-3">ሁኔታ / Status</th>
                      <th className="px-4 py-3">ጉባኤ</th>
                      <th className="px-4 py-3 text-right">ድርጊት</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-parchment-border">
                    {members.map((m) => {
                      const unverifiedCount = m.customOptions.filter(
                        (o) => o.status === 'unverified'
                      ).length;
                      const gubaeLabel = GUBAE_ATTENDANCE_OPTIONS.find(
                        (o) => o.value === m.gubae.willAttend
                      );
                      return (
                        <tr key={m.id} className="hover:bg-parchment/40">
                          <td className="px-4 py-3 tabular-nums">
                            <div className="font-semibold text-ink">{m.documentNumber || '—'}</div>
                            <div className="text-xs text-ink-muted">{m.referenceCode}</div>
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
                          <td className="px-4 py-3 text-xs font-semibold">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                m.status === 'Active'
                                  ? 'bg-forest-tint text-forest'
                                  : 'bg-gold-soft/70 text-gold-dark'
                              }`}
                            >
                              {m.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-ink tabular-nums">
                            {gubaeLabel ? gubaeLabel.labelAm : '—'}
                            {m.gubae.willAttend === 'yes' && m.gubae.familyMembersCount > 0 && (
                              <span className="text-ink-muted"> (+{m.gubae.familyMembersCount})</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => openProfile(m)}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-maroon px-3.5 py-2 text-xs font-semibold text-maroon hover:bg-maroon-tint"
                            >
                              <Eye className="h-4 w-4" aria-hidden="true" />
                              <span>መዝገብ / View</span>
                            </button>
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
                            {m.documentNumber || m.referenceCode} · {m.account.phone}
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
                      <button
                        type="button"
                        onClick={() => openProfile(m)}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-maroon px-3 text-sm font-semibold text-maroon hover:bg-maroon-tint"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                        <span>መዝገብ ክፈት / View Profile</span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-parchment-border px-4 py-3 text-xs">
                  <span className="text-ink-muted tabular-nums">
                    ገጽ {page} / {totalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                      className="min-h-[44px] rounded-md border border-parchment-rule px-4 font-medium disabled:opacity-40"
                    >
                      ቀዳሚ
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="min-h-[44px] rounded-md border border-parchment-rule px-4 font-medium disabled:opacity-40"
                    >
                      ቀጣይ
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </main>

      {/* Member Profile Viewer / Editor Drawer (Full-screen 100dvh on phones) */}
      {selectedMember && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-ink/50"
          role="dialog"
          aria-modal="true"
          aria-label="Member profile details"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedMember(null);
          }}
        >
          <div className="flex h-[100dvh] w-full flex-col bg-white shadow-2xl sm:max-w-2xl">
            <div className="no-print flex shrink-0 items-start justify-between gap-3 border-b border-parchment-border bg-parchment px-4 py-3.5 sm:px-5 sm:py-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink-muted tabular-nums">
                  {selectedMember.referenceCode}
                  {selectedMember.isSampleData && ' · Sample Placeholder'}
                </p>
                <h2 className="truncate text-base font-bold text-maroon sm:text-lg">
                  {selectedMember.account.name} {selectedMember.account.fatherName}{' '}
                  {selectedMember.personal.grandfatherName}
                </h2>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex h-11 w-11 items-center justify-center rounded-md border border-parchment-rule bg-white text-ink hover:bg-parchment"
                  aria-label="Print profile"
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMember(null)}
                  className="flex h-11 w-11 items-center justify-center rounded-md text-ink-muted hover:bg-parchment-deep"
                  aria-label="Close profile"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6 space-y-6">
              {/* Admin-Only Fields Section */}
              <section className="space-y-4 rounded-lg border border-maroon/30 bg-maroon-tint/40 p-4">
                <h3 className="text-sm font-bold text-maroon">
                  የአስተዳዳሪ ብቻ መረጃዎች / Admin-Only Fields
                </h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <FormField
                    id="admin-doc-number"
                    labelAm="የዶክመንት ቁጥር"
                    labelEn="Doc No."
                  >
                    <input
                      id="admin-doc-number"
                      type="text"
                      maxLength={FIELD_LIMITS.documentNumber}
                      value={adminDocNumber}
                      onChange={(e) => setAdminDocNumber(e.target.value)}
                      placeholder="DOC-XXXX"
                      className={`${inputBaseClass} tabular-nums`}
                    />
                  </FormField>

                  <FormField
                    id="admin-membership-type"
                    labelAm="የአባልነት አይነት"
                    labelEn="Type"
                  >
                    <select
                      id="admin-membership-type"
                      value={adminMembershipType}
                      onChange={(e) => setAdminMembershipType(e.target.value)}
                      className={inputBaseClass}
                    >
                      <option value="">አንድን ይምረጡ</option>
                      {REFERENCE_OPTIONS.membershipType.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </FormField>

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

              {/* Unverified Custom Options Moderation */}
              {selectedMember.customOptions.length > 0 && (
                <section className="space-y-3 rounded-lg border border-gold bg-gold-soft/30 p-4">
                  <h3 className="text-sm font-bold text-ink">
                    አዲስ የተጨመሩ አማራጮች ግምገማ / Custom Option Review
                  </h3>

                  <ul className="space-y-3">
                    {selectedMember.customOptions.map((opt) => {
                      const meta = CUSTOM_OPTION_FIELD_META[opt.field];
                      const existingList = getReferenceOptionsForField(opt.field);
                      return (
                        <li
                          key={opt.id}
                          className="space-y-2.5 rounded-md border border-parchment-rule bg-white p-3.5 text-xs"
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <div className="min-w-0 break-words">
                              <span className="font-semibold text-ink">
                                {meta.labelAm} / {meta.labelEn}:
                              </span>{' '}
                              <span className="font-bold text-maroon">
                                &ldquo;{opt.normalizedValue}&rdquo;
                              </span>
                            </div>
                            <span
                              className={`font-semibold ${
                                opt.status === 'approved'
                                  ? 'text-forest'
                                  : opt.status === 'rejected'
                                    ? 'text-danger'
                                    : opt.status === 'merged'
                                      ? 'text-ink-muted'
                                      : 'text-gold-dark'
                              }`}
                            >
                              {opt.status === 'unverified'
                                ? 'Unverified / ያልተረጋገጠ'
                                : opt.status === 'approved'
                                  ? 'Approved / ጸድቋል'
                                  : opt.status === 'merged'
                                    ? `Merged → ${opt.mergedInto}`
                                    : 'Rejected / ውድቅ'}
                            </span>
                          </div>

                          {opt.status === 'unverified' && (
                            <div className="space-y-2.5 border-t border-parchment-border pt-2.5">
                              {existingList.length > 0 && (
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                  <div className="sm:col-span-2">
                                    <SearchableCombobox
                                      id={`merge-${opt.id}`}
                                      options={existingList}
                                      value={mergeTargetMap[opt.id] ?? ''}
                                      labelHint="ከነባር ጋር አዋህድ / Merge Target"
                                      placeholder="ከነባር አማራጭ ጋር አዋህድ"
                                      onChange={(val) =>
                                        setMergeTargetMap((prev) => ({ ...prev, [opt.id]: val }))
                                      }
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleResolveOption(opt, 'merge')}
                                    className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-md border border-maroon px-3 py-2 text-xs font-semibold text-maroon hover:bg-maroon-tint"
                                  >
                                    <GitMerge className="h-4 w-4" aria-hidden="true" />
                                    <span>Merge</span>
                                  </button>
                                </div>
                              )}

                              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                <button
                                  type="button"
                                  onClick={() => handleResolveOption(opt, 'approve')}
                                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-forest px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                                >
                                  <Check className="h-4 w-4" aria-hidden="true" />
                                  <span>አጽድቅ / Approve</span>
                                </button>
                                <input
                                  type="text"
                                  maxLength={FIELD_LIMITS.reviewNote}
                                  value={rejectNoteMap[opt.id] ?? ''}
                                  onChange={(e) =>
                                    setRejectNoteMap((prev) => ({
                                      ...prev,
                                      [opt.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="የውድቅ ምክንያት (አማራጭ)"
                                  className={`${inputBaseClass} sm:flex-1`}
                                />
                                <button
                                  type="button"
                                  onClick={() => handleResolveOption(opt, 'reject')}
                                  className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-danger px-4 py-2 text-xs font-semibold text-danger hover:bg-danger-tint"
                                >
                                  ውድቅ / Reject
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              {/* Photo & Form metadata */}
              {(safeSelectedPhoto || selectedMember.personal.formFile) && (
                <section className="flex flex-wrap items-center gap-4 border-b border-parchment-border pb-5">
                  {safeSelectedPhoto && (
                    <img
                      src={safeSelectedPhoto}
                      alt="Member portrait"
                      className="h-20 w-20 rounded-full border border-parchment-rule object-cover"
                    />
                  )}
                  {selectedMember.personal.formFile && (
                    <div className="min-w-0 text-xs text-ink-muted break-words">
                      <p className="font-semibold text-ink">
                        የተሰቀለ ፎርም / Uploaded Form
                      </p>
                      <p>
                        {selectedMember.personal.formFile.fileName} (
                        {formatBytes(selectedMember.personal.formFile.sizeBytes)})
                      </p>
                      <p className="mt-0.5 text-[11px] opacity-80 break-all">
                        Storage path: {selectedMember.personal.formFile.storagePath}
                      </p>
                    </div>
                  )}
                </section>
              )}

              {/* Profile Details */}
              <section className="space-y-2 border-b border-parchment-border pb-5">
                <h3 className="text-sm font-bold text-ink">የግል እና መገናኛ መረጃ / Personal & Contact</h3>
                <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-ink-muted">ማዕረግ / Title</dt>
                    <dd>{selectedMember.personal.rank || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">የእናት ሙሉ ስም / Mother</dt>
                    <dd className="break-words">{selectedMember.personal.motherFullName || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">የትውልድ ቀን / Birth Date</dt>
                    <dd className="tabular-nums">
                      {formatEthiopianDate(selectedMember.personal.birthDate, {
                        includeGregorian: true,
                      }) || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">የምዝገባ ቀን / Reg Date</dt>
                    <dd className="tabular-nums">
                      {formatEthiopianDate(selectedMember.personal.registrationDate, {
                        includeGregorian: true,
                      }) || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">የክርስትና ስም / Baptism Name</dt>
                    <dd className="break-words">{selectedMember.personal.baptismName || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">ቤተክርስቲያን / Baptism Church</dt>
                    <dd className="break-words">{selectedMember.personal.baptismChurch || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">ፆታ / Gender</dt>
                    <dd>{selectedMember.personal.gender || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">የጋብቻ ሁኔታ / Marital Status</dt>
                    <dd>{selectedMember.personal.maritalStatus || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">ስልክ / Phone</dt>
                    <dd className="tabular-nums">{selectedMember.account.phone}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">ኢሜይል / Email</dt>
                    <dd className="break-all">{selectedMember.account.email || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">የንስሐ አባት / Confessor</dt>
                    <dd className="break-words">
                      {selectedMember.personal.confessorName || '—'}{' '}
                      {selectedMember.personal.confessorPhone && `(${selectedMember.personal.confessorPhone})`}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">የአደጋ ጊዜ ተጠሪ / Emergency</dt>
                    <dd className="break-words">
                      {selectedMember.personal.emergencyName || '—'}{' '}
                      {selectedMember.personal.emergencyRelationship && `— ${selectedMember.personal.emergencyRelationship}`}{' '}
                      {selectedMember.personal.emergencyPhone && `(${selectedMember.personal.emergencyPhone})`}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="space-y-2 border-b border-parchment-border pb-5">
                <h3 className="text-sm font-bold text-ink">አድራሻ / Address</h3>
                <p className="text-sm text-ink break-words">
                  {[
                    selectedMember.address.country,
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

              <section className="space-y-2 border-b border-parchment-border pb-5">
                <h3 className="text-sm font-bold text-ink">ትምህርት / Education</h3>
                {selectedMember.education.length === 0 ? (
                  <p className="text-xs text-ink-muted">ምንም አልተጨመረም</p>
                ) : (
                  <ul className="space-y-1.5 text-sm break-words">
                    {selectedMember.education.map((e) => (
                      <li key={e.id}>
                        <strong>{e.level || '—'}</strong> · {e.field || '—'} — {e.institution || '—'}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="space-y-2 border-b border-parchment-border pb-5">
                <h3 className="text-sm font-bold text-ink">መንፈሳዊ ትምህርት / Spiritual Education</h3>
                {selectedMember.spiritual.length === 0 ? (
                  <p className="text-xs text-ink-muted">ምንም አልተጨመረም</p>
                ) : (
                  <ul className="space-y-1.5 text-sm break-words">
                    {selectedMember.spiritual.map((s) => (
                      <li key={s.id}>
                        <strong>{s.spiritualEducation || '—'}</strong> · {s.place || '—'}{' '}
                        {s.grantedBy && `(${s.grantedBy})`}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="space-y-2 border-b border-parchment-border pb-5">
                <h3 className="text-sm font-bold text-ink">ሥራ / Professional</h3>
                {selectedMember.professional.length === 0 ? (
                  <p className="text-xs text-ink-muted">ምንም አልተጨመረም</p>
                ) : (
                  <ul className="space-y-1.5 text-sm break-words">
                    {selectedMember.professional.map((p) => (
                      <li key={p.id}>
                        <strong>{p.role || p.occupation || '—'}</strong> · {p.employer || '—'}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="space-y-2">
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
      </div>
    </div>
  );
}
