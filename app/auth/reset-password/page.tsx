export default async function ResetPasswordPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-4 py-10">
      <section className="w-full space-y-4 rounded-lg border border-parchment-rule bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-maroon">Reset staff password</h1>
        <p role="status" className="text-sm text-ink-muted">Password changes are managed by the local operator. Set <code>ADMIN_EMAIL</code> and <code>ADMIN_INITIAL_PASSWORD</code> in the server environment, then run <code>pnpm auth:reset</code>.</p>
        <a className="block text-center text-sm text-maroon underline" href="/auth/sign-in">Back to sign in</a>
      </section>
    </main>
  );
}
