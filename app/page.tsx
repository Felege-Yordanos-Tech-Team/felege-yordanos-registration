'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { LogoPlaceholder } from '@/components/LogoPlaceholder';
import { SCHOOL_INFO } from '@/lib/reference-data';

const WORKFLOW_STEPS = [
  {
    step: '01',
    titleAm: 'በሠራተኛ መለያ ይግቡ',
    titleEn: 'Staff Sign-in',
    descAm: 'የተፈቀደ የሠራተኛ ኢሜይልና የይለፍ ቃል በመጠቀም ወደ ፖርታሉ ይግቡ።',
  },
  {
    step: '02',
    titleAm: 'የአባላትን መረጃ ያስገቡ',
    titleEn: 'Record Member Details',
    descAm: 'የግል መረጃ፣ የትምህርት ሁኔታ እና የጉባኤ ተሳትፎ በደረጃ ይሙሉ።',
  },
  {
    step: '03',
    titleAm: 'ያረጋግጡና ያስቀምጡ',
    titleEn: 'Review & Submit',
    descAm: 'የተሞላውን መረጃ አረጋግጠው ወደ ማዕከላዊ መዝገብ ያስገቡ።',
  },
] as const;

/**
 * Dedicated Welcome Page (/).
 * Strictly contains NO link to /admin.
 */
export default function WelcomePage() {
  return (
    <div className="flex min-h-dvh flex-col text-ink">
      <main className="flex-1">
        {/* Framed Sacred Emerald Hero */}
        <section className="mx-auto max-w-5xl px-4 pt-5 sm:px-6 sm:pt-10">
          <div className="emerald-hero-gradient relative overflow-hidden rounded-2xl px-5 py-9 text-white shadow-lg ring-1 ring-gold/30 sm:px-12 sm:py-14">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-64 w-64 rounded-full bg-gold/15 blur-3xl sm:h-80 sm:w-80"
            />

            <div className="relative flex flex-col items-center text-center">
              <LogoPlaceholder size="lg" tone="on-dark" />

              <h1 className="mt-5 max-w-3xl text-balance text-[clamp(1.2rem,0.95rem+1.6vw,2.1rem)] font-bold leading-snug text-white sm:mt-6 sm:leading-relaxed">
                {SCHOOL_INFO.officialNameAm}
              </h1>

              <p className="mt-3.5 max-w-xl text-pretty text-sm leading-relaxed text-parchment/95 sm:mt-4 sm:text-base">
                የሰንበት ትምህርት ቤቱ አባላት የመረጃ ምዝገባና የጉባኤ ተሳትፎ ማረጋገጫ ፖርታል።
              </p>
              <p className="mt-1 font-serif text-xs text-parchment/80 sm:text-sm">
                Official Member Registration &amp; Gubae Participation Portal
              </p>

              <div className="mt-7 flex w-full justify-center sm:mt-8">
                <Link
                  href="/auth/sign-in"
                  className="inline-flex min-h-[48px] w-full max-w-xs items-center justify-center gap-2.5 rounded-xl bg-gold px-8 py-3 text-base font-bold text-ink shadow-md transition-all hover:bg-gold-soft hover:shadow-lg sm:w-auto sm:max-w-none"
                >
                  <span>ይግቡ / Sign In</span>
                  <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Registration Workflow */}
        <section
          aria-labelledby="workflow-heading"
          className="mx-auto max-w-5xl px-4 py-9 sm:px-6 sm:py-12"
        >
          <div className="mb-6 text-center sm:mb-8">
            <h2
              id="workflow-heading"
              className="text-base font-bold text-ink sm:text-xl"
            >
              የምዝገባ ሂደት / How Registration Works
            </h2>
            <p className="mt-1 text-xs text-ink-muted sm:mt-1.5 sm:text-sm">
              በሦስት ቀላል ደረጃዎች የአባላትን መረጃ ያስገቡ
            </p>
          </div>

          <ol className="grid grid-cols-1 gap-3.5 sm:gap-5 md:grid-cols-3">
            {WORKFLOW_STEPS.map((item) => (
              <li
                key={item.step}
                className="flex flex-col items-center rounded-xl border border-parchment-border bg-surface p-5 text-center shadow-xs transition-colors hover:border-gold/70 sm:p-6"
              >
                <span className="tabular-nums inline-flex h-10 w-10 items-center justify-center rounded-full border border-gold/50 bg-brand text-sm font-bold text-white shadow-xs">
                  {item.step}
                </span>
                <h3 className="mt-3.5 text-sm font-bold text-ink sm:text-base">
                  {item.titleAm}
                </h3>
                <p className="mt-0.5 font-serif text-xs font-medium text-gold-dark">
                  {item.titleEn}
                </p>
                <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
                  {item.descAm}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}
