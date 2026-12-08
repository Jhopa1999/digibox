import Link from "next/link";
import { Logo } from "./Logo";
import { SITE, waLink } from "@/lib/site";

export function Footer() {
  return (
    <footer className="mt-24 bg-ink text-paper">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 lg:grid-cols-4 lg:px-8">
        <div className="lg:col-span-2">
          <Logo light />
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-paper/60">
            Fabricamos cajas, sobres, bolsas y empaques troquelados por volumen. Producción industrial con guías propias y materiales seleccionados.
          </p>
        </div>
        <div>
          <h3 className="font-sans text-xs font-semibold uppercase tracking-[.18em] text-paper/50">Explorar</h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/catalogo" className="hover:text-cut">Catálogo</Link></li>
            <li><Link href="/materiales" className="hover:text-cut">Materiales</Link></li>
            <li><Link href="/como-trabajamos" className="hover:text-cut">Cómo trabajamos</Link></li>
            <li><Link href="/cotizar" className="hover:text-cut">Solicitar cotización</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="font-sans text-xs font-semibold uppercase tracking-[.18em] text-paper/50">Contacto</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-paper/80">
            <li><a href={waLink()} target="_blank" rel="noopener" className="hover:text-cut">WhatsApp {SITE.phone}</a></li>
            <li><a href={`mailto:${SITE.email}`} className="hover:text-cut">{SITE.email}</a></li>
            <li>{SITE.address}</li>
            <li>{SITE.hours}</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-paper/10 py-5 text-center text-xs text-paper/40">
        © {new Date().getFullYear()} DIGIBOX. Venta exclusivamente al por mayor. · <Link href="/admin" className="hover:text-paper">Acceso interno</Link>
      </div>
    </footer>
  );
}
