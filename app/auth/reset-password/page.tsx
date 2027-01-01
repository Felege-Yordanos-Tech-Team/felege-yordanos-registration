import { requestPasswordReset, resetPassword } from './actions';

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string; sent?: string; error?: string }> }) {
  const params = await searchParams;
  const error = params.error === 'missing-email'
    ? 'Enter your staff email address.'
    : params.error === 'send-failed'
      ? 'We could not send the reset email. Contact a super administrator.'
      : params.error === 'invalid-link'
        ? 'This reset link is invalid or expired. Request a new one.'
        : '';
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-4 py-10">
      <section className="w-full space-y-4 rounded-lg border border-parchment-rule bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-maroon">Reset staff password</h1>
        {params.sent && <p role="status" className="text-success">If that staff account exists, a reset email has been sent.</p>}
        {error && <p role="alert" className="text-danger">{error}</p>}
        {params.token ? (
          <form action={resetPassword} className="space-y-4">
            <input type="hidden" name="token" value={params.token} />
            <label className="block text-sm font-medium" htmlFor="password">New password</label>
            <input id="password" name="password" type="password" minLength={12} required className="w-full rounded-md border p-3" />
            <button className="min-h-[46px] w-full rounded-md bg-maroon px-4 py-2 font-semibold text-white">Set password</button>
          </form>
        ) : (
          <form action={requestPasswordReset} className="space-y-4">
            <p className="text-sm text-ink-muted">Enter your invited staff email address.</p>
            <label className="block text-sm font-medium" htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" required className="w-full rounded-md border p-3" />
            <button className="min-h-[46px] w-full rounded-md bg-maroon px-4 py-2 font-semibold text-white">Send reset email</button>
          </form>
        )}
        <a className="block text-center text-sm text-maroon underline" href="/auth/sign-in">Back to sign in</a>
      </section>
    </main>
  );
}
