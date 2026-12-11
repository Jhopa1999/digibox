import Link from "next/link";
import { Logo } from "./Logo";
import { SITE, waLink } from "@/lib/site";

export function Footer() {
  const wa = waLink();
  const hasContact = SITE.email || SITE.phone || wa || SITE.address || SITE.hours;
  return (
    <footer className="mt-16 bg-dark-surface sm:mt-24 text-dark-text">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:gap-10 sm:py-16 lg:grid-cols-4 lg:px-8">
        <div className="lg:col-span-2">
          <Logo light />
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-dark-muted">
            Fabricamos cajas, sobres, bolsas y empaques troquelados por volumen. Producción industrial y materiales seleccionados.
          </p>
        </div>
        <div className="hidden sm:block">
          <h2 className="text-xs font-bold uppercase tracking-[.12em] text-dark-muted">Explorar</h2>
          <ul className="mt-4 space-y-1 text-sm">
            {[["/catalogo", "Catálogo"], ["/materiales", "Materiales"], ["/como-trabajamos", "Cómo trabajamos"], ["/cotizar", "Solicitar cotización"]].map(([h, l]) => (
              <li key={h}><Link href={h} className="inline-flex min-h-[44px] items-center text-dark-text hover:text-dark-primary hover:underline">{l}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-xs font-bold uppercase tracking-[.12em] text-dark-muted">Contacto</h2>
          <ul className="mt-4 space-y-1 text-sm text-dark-text">
            {wa && <li><a href={wa} target="_blank" rel="noopener" className="inline-flex min-h-[44px] items-center hover:text-dark-primary hover:underline">WhatsApp{SITE.phone ? ` ${SITE.phone}` : ""}</a></li>}
            {!wa && SITE.phone && <li><a href={`tel:${SITE.phone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-[44px] items-center hover:text-dark-primary hover:underline">{SITE.phone}</a></li>}
            {SITE.email && <li><a href={`mailto:${SITE.email}`} className="inline-flex min-h-[44px] items-center hover:text-dark-primary hover:underline">{SITE.email}</a></li>}
            {SITE.address && <li className="py-1">{SITE.address}</li>}
            {SITE.hours && <li className="py-1">{SITE.hours}</li>}
            {!hasContact && <li><Link href="/cotizar" className="inline-flex min-h-[44px] items-center hover:text-dark-primary hover:underline">Escríbenos desde el formulario de cotización</Link></li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/15 py-5 text-center text-xs text-dark-muted">
        © {new Date().getFullYear()} DIGIBOX. Venta exclusivamente al por mayor. · <Link href="/admin" className="inline-flex min-h-[44px] items-center px-1 underline hover:text-dark-text">Acceso interno</Link>
      </div>
    </footer>
  );
}
