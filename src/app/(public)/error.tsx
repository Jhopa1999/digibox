"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-3xl">No pudimos cargar esta página</h1>
      <p className="mt-3 text-muted">Ocurrió un problema inesperado. Intenta de nuevo en unos segundos.</p>
      <button type="button" onClick={reset} className="btn btn-primary mt-8">Reintentar</button>
    </div>
  );
}
