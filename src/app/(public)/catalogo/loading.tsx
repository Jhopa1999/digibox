export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 lg:px-8" role="status" aria-live="polite">
      <p className="text-muted">Cargando catálogo…</p>
      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4" aria-hidden="true">
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className="aspect-[4/5] rounded-[var(--db-radius-lg)] bg-mint" />)}
      </div>
    </div>
  );
}
