import Link from "next/link";
import { logoutCustomer } from "@/modules/customers";

const LINKS = [
  { href: "/cuenta", label: "Resumen" },
  { href: "/cuenta/perfil", label: "Perfil" },
  { href: "/cuenta/facturacion", label: "Facturación" },
  { href: "/cuenta/direcciones", label: "Direcciones" },
  { href: "/cuenta/pedidos", label: "Mis pedidos" },
  { href: "/cuenta/seguridad", label: "Seguridad" },
];

export function AccountNav({ current }: { current: string }) {
  return (
    <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
      <nav aria-label="Mi cuenta" className="flex flex-wrap gap-1">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} aria-current={l.href === current ? "page" : undefined}
            className="flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold text-graphite hover:bg-mint aria-[current=page]:text-jade aria-[current=page]:underline">{l.label}</Link>
        ))}
      </nav>
      <form action={logoutCustomer}><button className="btn btn-secondary btn-sm">Cerrar sesión</button></form>
    </div>
  );
}
