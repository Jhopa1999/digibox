import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-5 text-center">
      <p className="eyebrow">Error 404</p>
      <h1 className="mt-3 text-5xl font-semibold">Esta página no existe</h1>
      <p className="mt-3 text-graphite">Puede que el producto haya sido desactivado o el enlace haya cambiado.</p>
      <Link href="/catalogo" className="btn btn-dark mt-8">Ir al catálogo</Link>
    </div>
  );
}
