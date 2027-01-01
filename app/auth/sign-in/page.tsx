import { signIn } from './actions';

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string; reset?: string }>;
}) {
  const params = await searchParams;
  const nextPath = params.next?.startsWith('/') && !params.next.startsWith('//') ? params.next : '/admin';
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-4 py-10">
      <form action={signIn} className="w-full space-y-4 rounded-lg border border-parchment-rule bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-maroon">Staff sign-in / የሠራተኛ መግቢያ</h1>
        <p className="text-sm text-ink-muted">Only invited Sunday School staff may enter member records.</p>
        {params.error && <p role="alert" className="text-sm text-danger">{params.error === 'rate-limit' ? 'Too many sign-in attempts. Please wait 15 minutes and try again.' : 'Sign-in failed. Check your credentials or contact a super administrator.'}</p>}
        {params.reset && <p role="status" className="text-sm text-success">Password reset successfully. Sign in with your new password.</p>}
        <label className="block text-sm font-medium text-ink" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="username" required className="w-full rounded-md border p-3" />
        <label className="block text-sm font-medium text-ink" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className="w-full rounded-md border p-3" />
        <input type="hidden" name="next" value={nextPath} />
        <button type="submit" className="min-h-[46px] w-full rounded-md bg-maroon px-4 py-2 font-semibold text-white">Sign in</button>
        <a className="block text-center text-sm text-maroon underline" href="/auth/reset-password">Forgot your password?</a>
      </form>
    </main>
  );
}

