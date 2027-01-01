import { ArrowRight, Lock, Mail } from 'lucide-react';
import { LogoPlaceholder } from '@/components/LogoPlaceholder';
import { signIn } from './actions';

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string; reset?: string }>;
}) {
  const params = await searchParams;
  const nextPath = params.next?.startsWith('/') && !params.next.startsWith('//') ? params.next : '/register';

  return (
    <main className="mx-auto flex min-h-dvh max-w-md items-center px-4 py-10">
      <div className="w-full overflow-hidden rounded-2xl border border-parchment-border bg-surface shadow-lg ring-1 ring-gold/20">
        {/* Sacred emerald header */}
        <div className="emerald-hero-gradient relative border-b-2 border-gold/70 px-6 py-7 text-center text-white">
          <div className="flex flex-col items-center">
            <LogoPlaceholder size="lg" tone="on-dark" />
            <h1 className="mt-3.5 text-xl font-bold tracking-tight text-white">
              Staff sign-in
            </h1>
            <p className="mt-1 text-xs text-parchment/85">
              Log in to fill the data
            </p>
          </div>
        </div>

        {/* Form body */}
        <form action={signIn} className="space-y-5 p-6 sm:p-8">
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
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
                required
                className="w-full rounded-lg border border-parchment-rule bg-white py-2.5 pl-10 pr-3.5 text-sm text-ink placeholder:text-ink-muted/50 transition-colors focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>
          </div>

          <input type="hidden" name="next" value={nextPath} />

          <button
            type="submit"
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-white shadow-sm transition-all hover:bg-brand-dark hover:shadow-md"
          >
            <span>Sign in</span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        </form>
      </div>
    </main>
  );
}
