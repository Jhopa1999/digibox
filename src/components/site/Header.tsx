"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Logo } from "./Logo";

const NAV = [
  { href: "/catalogo", label: "Catálogo" },
  { href: "/materiales", label: "Materiales" },
  { href: "/como-trabajamos", label: "Cómo trabajamos" },
  { href: "/contacto", label: "Contacto" },
];

export function Header({ cartCount = null }: { cartCount?: number | null }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    const onClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !btn.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onClick); };
  }, [open]);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex min-h-[4.5rem] max-w-7xl items-center justify-between gap-3 px-4 py-2 lg:px-8">
        <Link href="/" aria-label="DIGIBOX, inicio" className="shrink-0"><Logo /></Link>
        <nav className="hidden items-center gap-7 md:flex" aria-label="Principal">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={pathname === n.href || pathname.startsWith(n.href + "/") ? "page" : undefined}
              className="text-sm font-semibold text-graphite hover:text-jade hover:underline aria-[current=page]:text-jade">{n.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/cuenta" aria-current={pathname.startsWith("/cuenta") ? "page" : undefined} className="hidden min-h-[44px] items-center px-2 text-sm font-semibold text-graphite hover:text-jade hover:underline aria-[current=page]:text-jade sm:flex">Mi cuenta</Link>
          {cartCount != null && (
            <Link href="/carrito" aria-current={pathname === "/carrito" ? "page" : undefined} className="flex min-h-[44px] items-center px-1 text-sm font-semibold text-graphite hover:text-jade hover:underline aria-[current=page]:text-jade sm:px-2">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="sm:hidden"><path d="M3 4h2l2.4 11h10.2L20 7H6.2M9 20h.01M17 20h.01" /></svg>
              <span className="hidden sm:inline">Carrito</span><span aria-hidden="true" className="ml-0.5 sm:ml-1">({cartCount})</span><span className="sr-only">Carrito, {cartCount} {cartCount === 1 ? "artículo" : "artículos"}</span>
            </Link>
          )}
          <Link href="/cotizar" className="btn btn-primary btn-sm">Cotizar</Link>
          <button ref={btn} type="button" className="btn btn-secondary btn-sm !px-3 md:hidden" aria-expanded={open} aria-controls="menu-movil" aria-label={open ? "Cerrar menú" : "Abrir menú"} onClick={() => setOpen((o) => !o)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">{open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}</svg>
          </button>
        </div>
      </div>
      <div id="menu-movil" ref={panel} hidden={!open} className="border-t border-line bg-white md:hidden">
        <nav aria-label="Principal móvil" className="mx-auto flex max-w-7xl flex-col px-4 py-2">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="flex min-h-[44px] items-center rounded-lg px-2 text-base font-semibold text-graphite hover:bg-mint">{n.label}</Link>
          ))}
          <Link href="/cuenta" className="flex min-h-[44px] items-center rounded-lg px-2 text-base font-semibold text-graphite hover:bg-mint">Mi cuenta</Link>
        </nav>
      </div>
    </header>
  );
}
