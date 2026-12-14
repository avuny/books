import Link from "next/link"

export default function LocaleNotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center px-4 py-24 text-center">
      <p className="text-xs font-semibold uppercase tracking-widest text-[var(--avuny-accent)]">
        404
      </p>
      <h1 className="mt-3 text-4xl font-bold tracking-tight text-[var(--avuny-text)]">
        Page not found
      </h1>
      <p className="mt-4 text-base text-[var(--avuny-muted)]">
        The page you are looking for does not exist or has not been published yet.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
        <Link
          href="/en"
          className="rounded-lg bg-[var(--avuny-primary)] px-5 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
        >
          Back to Home (EN)
        </Link>
        <Link
          href="/ar"
          className="rounded-lg border border-[var(--avuny-border)] bg-[var(--avuny-surface)] px-5 py-2.5 text-sm font-medium text-[var(--avuny-text)] transition-colors hover:bg-[var(--avuny-bg)]"
        >
          العودة للرئيسية (AR)
        </Link>
      </div>
    </div>
  )
}
