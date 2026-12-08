import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { logout } from "@/modules/admin/auth";
import { Logo } from "@/components/site/Logo";

export const metadata = { title: { default: "Panel", template: "%s | Panel DIGIBOX" }, robots: { index: false, follow: false } };

const NAV = [
  { href: "/admin", label: "Resumen" },
  { href: "/admin/cotizaciones", label: "Cotizaciones" },
  { href: "/admin/productos", label: "Productos" },
  { href: "/admin/categorias", label: "Categorías" },
  { href: "/admin/materiales", label: "Materiales" },
  { href: "/admin/guias", label: "Guías / troqueles" },
];

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="min-h-screen bg-paper lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="border-b border-line bg-white lg:min-h-screen lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between p-4 lg:block lg:p-6">
          <Link href="/admin"><Logo /></Link>
          <form action={logout} className="lg:hidden"><button className="text-xs underline">Salir</button></form>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:block lg:space-y-1 lg:overflow-visible lg:pb-0" aria-label="Panel">
          {NAV.map((n) => <Link key={n.href} href={n.href} className="block whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-medium text-graphite hover:bg-paper hover:text-ink">{n.label}</Link>)}
          <Link href="/" target="_blank" className="block whitespace-nowrap rounded-xl px-3.5 py-2 text-sm text-graphite hover:bg-paper lg:mt-6">Ver sitio</Link>
        </nav>
        <div className="hidden p-6 text-xs text-graphite lg:block">
          <p className="font-semibold text-ink">{user.name}</p><p>{user.role === "ADMIN" ? "Administrador" : "Comercial"}</p>
          <form action={logout}><button className="mt-2 underline hover:text-cut">Cerrar sesión</button></form>
        </div>
      </aside>
      <div className="min-w-0 p-5 lg:p-10">{children}</div>
    </div>
  );
}
