import { redirect } from 'next/navigation';
import { ArrowRight, Mail } from 'lucide-react';
import { LogoPlaceholder } from '@/components/LogoPlaceholder';
import { PasswordInput } from '@/components/PasswordInput';
import { getStaffContext } from '@/lib/authz';
import { SCHOOL_INFO } from '@/lib/reference-data';
import { signIn } from './actions';

export const dynamic = 'force-dynamic';

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string; reset?: string }>;
}) {
  const params = await searchParams;
  const nextPath = params.next?.startsWith('/') && !params.next.startsWith('//') ? params.next : '/admin';
  const staff = await getStaffContext();
  if (staff) redirect(nextPath);

  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl items-center px-4 py-8 sm:px-6 sm:py-12">
      <div className="grid w-full grid-cols-1 overflow-hidden rounded-2xl border border-parchment-border bg-surface shadow-lg ring-1 ring-gold/20 md:grid-cols-2">
        {/* Left side: Sacred emerald branding panel */}
        <section className="emerald-hero-gradient relative flex flex-col items-center justify-center border-b-2 border-gold/70 px-6 py-8 text-center text-white md:border-b-0 md:border-r-2 md:px-8 md:py-12">
          <LogoPlaceholder size="lg" tone="on-dark" />
          <h2 className="mt-5 text-balance text-lg font-bold leading-relaxed text-white sm:text-xl">
            {SCHOOL_INFO.shortNameAm}
          </h2>
          <p className="mt-2 max-w-xs text-xs leading-relaxed text-parchment/85">
            {SCHOOL_INFO.shortNameEn}
          </p>
          <p className="mt-5 text-xs font-medium text-gold-soft">
            የሰንበት ትምህርት ቤቱ አባላት ምዝገባና ዳሽቦርድ ፖርታል
          </p>
        </section>

        {/* Right side: Sign-in form */}
        <form action={signIn} className="flex flex-col justify-center space-y-5 p-6 sm:p-8 md:p-10">
          <div>
            <h1 className="text-xl font-bold text-maroon">Staff sign-in</h1>
            <p className="mt-1 text-xs text-ink-muted">Log in to fill the data</p>
          </div>

          {params.error && (
            <p
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger-tint px-3.5 py-2.5 text-sm text-danger"
            >
              {params.error === 'rate-limit'
                ? 'Too many sign-in attempts. Please wait 15 minutes and try again.'
                : 'Invalid email or password.'}
            </p>
          )}
          {params.reset && (
            <p
              role="status"
              className="rounded-lg border border-forest/30 bg-forest-tint px-3.5 py-2.5 text-sm text-forest"
            >
              Password reset successfully. Sign in with your new password.
            </p>
          )}

          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-ink" htmlFor="email">
              Email
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                placeholder="staff@example.com"
                required
                className="w-full rounded-lg border border-parchment-rule bg-white py-2.5 pl-10 pr-3.5 text-sm text-ink placeholder:text-ink-muted/50 transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-ink" htmlFor="password">
              Password
            </label>
            <PasswordInput />
          </div>

          <input type="hidden" name="next" value={nextPath} />

          <button
            type="submit"
            className="group inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-brand-light hover:shadow-[0_8px_18px_rgba(16,75,67,0.22)] active:translate-y-0 active:shadow-sm"
          >
            <span>Sign in</span>
            <ArrowRight
              className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>
        </form>
      </div>
    </main>
  );
}
