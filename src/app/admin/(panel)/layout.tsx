import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { logout } from "@/modules/admin/auth";
import { Logo } from "@/components/site/Logo";

export const metadata = { title: { default: "Panel", template: "%s | Panel DIGIBOX" }, robots: { index: false, follow: false } };

const NAV = [
  { href: "/admin", label: "Resumen" },
  { href: "/admin/cotizaciones", label: "Cotizaciones" },
  { href: "/admin/pedidos", label: "Pedidos" },
  { href: "/admin/clientes", label: "Clientes" },
  { href: "/admin/productos", label: "Productos" },
  { href: "/admin/categorias", label: "Categorías" },
  { href: "/admin/materiales", label: "Materiales" },
  { href: "/admin/guias", label: "Guías / troqueles" },
  { href: "/admin/inicio", label: "Imágenes del inicio" },
  { href: "/admin/casos", label: "Casos y testimonios" },
];
const ADMIN_NAV = [{ href: "/admin/ajustes", label: "Ajustes" }];

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="min-h-screen bg-paper lg:grid lg:grid-cols-[15rem_1fr]">
      <a href="#main" className="skip-link">Saltar al contenido</a>
      <aside className="border-b border-line bg-white lg:min-h-screen lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between p-4 lg:block lg:p-6">
          <Link href="/admin"><Logo /></Link>
          <div className="flex items-center gap-2 lg:hidden"><Link href="/admin/cuenta" className="btn btn-secondary btn-sm">Contraseña</Link><form action={logout}><button className="btn btn-secondary btn-sm">Salir</button></form></div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:block lg:space-y-1 lg:overflow-visible lg:pb-0" aria-label="Panel">
          {[...NAV, ...(user.role === "ADMIN" ? ADMIN_NAV : [])].map((n) => <Link key={n.href} href={n.href} className="whitespace-nowrap flex min-h-[44px] items-center rounded-[var(--db-radius-md)] px-3.5 text-sm font-semibold text-graphite hover:bg-mint">{n.label}</Link>)}
          <Link href="/" target="_blank" className="whitespace-nowrap flex min-h-[44px] items-center rounded-[var(--db-radius-md)] px-3.5 text-sm text-muted hover:bg-mint lg:mt-6">Ver sitio</Link>
        </nav>
        <div className="hidden p-6 text-xs text-muted lg:block">
          <p className="font-semibold text-graphite">{user.name}</p><p>{user.role === "ADMIN" ? "Administrador" : "Comercial"}</p>
          <Link href="/admin/cuenta" className="mt-2 flex min-h-[44px] items-center font-semibold text-jade underline">Cambiar contraseña</Link>
          <form action={logout}><button className="min-h-[44px] min-h-[44px] font-semibold text-jade underline">Cerrar sesión</button></form>
        </div>
      </aside>
      <main id="main" tabIndex={-1} className="min-w-0 p-5 outline-none lg:p-10">{children}</main>
    </div>
  );
}
