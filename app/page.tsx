'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowRight, Calendar, FileCheck2, Shield } from 'lucide-react';
import { CrossOrnament, LogoPlaceholder } from '@/components/LogoPlaceholder';
import { PublicHeader } from '@/components/PublicHeader';
import { SCHOOL_INFO } from '@/lib/reference-data';
import { memberRepository } from '@/lib/repository';

const noopSubscribe = () => () => {};

/**
 * Dedicated Welcome Page (/).
 * Strictly contains NO link to /admin.
 */
export default function WelcomePage() {
  const hasDraft = useSyncExternalStore(
    noopSubscribe,
    () => {
      const draft = memberRepository.loadDraft();
      return Boolean(
        draft && (draft.account.name || draft.account.phone || draft.currentStep > 1)
      );
    },
    () => false
  );

  return (
    <div className="min-h-screen bg-parchment flex flex-col">
      <PublicHeader />

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-12">
        <div className="overflow-hidden rounded-xl border border-parchment-rule bg-surface shadow-sm">
          {/* Sacred emerald-teal hero banner matching the Sunday School portal */}
          <div className="emerald-hero-gradient px-6 py-9 text-white sm:px-12 sm:py-12">
            <div className="flex flex-col items-center text-center">
              <LogoPlaceholder size="lg" tone="on-dark" />

              <p className="mt-5 text-xs font-medium tracking-wider text-gold-soft">
                {SCHOOL_INFO.churchAffiliationEn}
              </p>

              <h1 className="mt-2.5 max-w-3xl text-balance text-xl font-bold leading-relaxed text-white sm:text-3xl">
                {SCHOOL_INFO.officialNameAm}
              </h1>

              <div className="mt-5 flex w-full max-w-sm items-center gap-3">
                <span className="h-px flex-1 bg-gold/60" />
                <CrossOrnament className="text-gold-soft" />
                <span className="h-px flex-1 bg-gold/60" />
              </div>

              <p className="mt-4 max-w-xl text-sm leading-relaxed text-parchment/95 sm:text-base">
                ከ<strong className="text-gold-soft">1972 እስከ 2019 ዓ.ም.</strong> የሰንበት ትምህርት ቤቱ አባላት የመረጃ ምዝገባና ጉባኤ ተሳትፎ ማረጋገጫ ፖርታል።
              </p>
              <p className="mt-1 font-serif text-xs text-parchment/80 sm:text-sm">
                Official member registration and Gubae participation portal (1972–2019 E.C.)
              </p>

              <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row">
                <Link
                  href="/auth/sign-in?next=/register"
                  className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-lg bg-gold px-8 py-3 text-base font-bold text-ink shadow-sm transition-colors hover:bg-gold-soft"
                >
                  <span>{hasDraft ? 'የሠራተኛ መግቢያ / Staff Sign-in' : 'የሠራተኛ መግቢያ / Staff Sign-in'}</span>
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </Link>
              </div>
              {hasDraft && (
                <p className="mt-2.5 text-xs text-gold-soft">
                  ያልተጠናቀቀ ረቂቅ ተገኝቷል፤ ከቆሙበት መቀጠል ይችላሉ / An unfinished draft is saved on this device.
                </p>
              )}
            </div>
          </div>

          <div className="px-6 py-8 sm:px-10 sm:py-9">
            <div className="grid grid-cols-1 gap-6 text-left sm:grid-cols-3">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-brand">
                  <Calendar className="h-4 w-4 text-gold-dark" aria-hidden="true" />
                  <span>የኢትዮጵያ ዘመን አቆጣጠር</span>
                </div>
                <p className="text-xs leading-relaxed text-ink-muted">
                  ሁሉም ቀናት (1920–2019 ዓ.ም.) ጳጉሜን እና ዘመን መለወጫን ጨምሮ በኢትዮጵያ ካላንደር ይመረጣሉ።
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-brand">
                  <FileCheck2 className="h-4 w-4 text-gold-dark" aria-hidden="true" />
                  <span>የሚያስፈልጉ መረጃዎች</span>
                </div>
                <p className="text-xs leading-relaxed text-ink-muted">
                  የግል ፎቶ (በራስ-ሰር ይታመቃል)፣ የተፈረመ ፎርም ካለ (PDF/PNG/JPEG እስከ 10 MB) እና የትምህርት ዝርዝር።
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-brand">
                  <Shield className="h-4 w-4 text-gold-dark" aria-hidden="true" />
                  <span>ደህንነት እና ረቂቅ</span>
                </div>
                <p className="text-xs leading-relaxed text-ink-muted">
                  መረጃዎ በእያንዳንዱ ደረጃ ይቀመጣል፤ ምዝገባውን ሲያስረክቡ ወዲያውኑ ከመሣሪያዎ ይሰረዛል።
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-parchment-border px-4 py-5 text-center text-xs text-ink-muted">
        <p>{SCHOOL_INFO.shortNameAm} · 1972–2019 ዓ.ም.</p>
      </footer>
    </div>
  );
}
