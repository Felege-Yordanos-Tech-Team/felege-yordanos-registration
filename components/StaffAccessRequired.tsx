export function StaffAccessRequired({ configured }: { configured: boolean }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl items-center px-4 py-10">
      <section className="w-full rounded-lg border border-gold bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-maroon">Staff access required / የሠራተኛ መዳረሻ ያስፈልጋል</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">
          {configured
            ? 'This area is restricted to an active authenticated staff account.'
            : 'Supabase Auth is not configured yet. No registration or member data can be collected.'}
        </p>
      </section>
    </main>
  );
}

