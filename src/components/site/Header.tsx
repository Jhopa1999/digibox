import Link from "next/link";
import { Logo } from "./Logo";
import { waLink } from "@/lib/site";

const NAV = [
  { href: "/catalogo", label: "Catálogo" },
  { href: "/materiales", label: "Materiales" },
  { href: "/como-trabajamos", label: "Cómo trabajamos" },
  { href: "/contacto", label: "Contacto" },
];

export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-paper/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 lg:px-8">
        <Link href="/" aria-label="DIGIBOX, inicio"><Logo /></Link>
        <nav className="hidden items-center gap-8 md:flex" aria-label="Principal">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="text-sm font-medium text-graphite transition-colors hover:text-ink">{n.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <a href={waLink()} target="_blank" rel="noopener" className="hidden text-sm font-medium text-graphite hover:text-ink lg:block">WhatsApp</a>
          <Link href="/cotizar" className="btn btn-primary btn-sm">Cotizar</Link>
          <details className="relative md:hidden">
            <summary className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full border border-line" aria-label="Menú">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            </summary>
            <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-line bg-white p-2 shadow-xl">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} className="block rounded-xl px-4 py-3 text-sm font-medium hover:bg-paper">{n.label}</Link>
              ))}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
