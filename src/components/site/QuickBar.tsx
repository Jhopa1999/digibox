"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const HIDE = ["/cotizar", "/carrito", "/checkout", "/cuenta/ingresar", "/cuenta/registro"];

const WaIcon = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.5 3.5A11 11 0 0 0 3.2 17.1L2 22l5-1.3a11 11 0 0 0 5.3 1.4h0A11 11 0 0 0 20.5 3.5ZM12.3 20.3a9 9 0 0 1-4.6-1.3l-.3-.2-3 .8.8-2.9-.2-.3a9 9 0 1 1 7.3 3.9Zm5-6.7c-.3-.1-1.6-.8-1.9-.9s-.5-.1-.7.1-.8.9-.9 1.1-.3.2-.6.1a7.4 7.4 0 0 1-2.2-1.4 8.2 8.2 0 0 1-1.5-1.9c-.2-.3 0-.4.1-.6l.4-.5.3-.4v-.5l-.9-2.1c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.200 5.200 0 0 0 1.100 2.800 11.900 11.900 0 0 0 4.600 4c1.700.7 2.400.8 3.200.7a2.700 2.700 0 0 0 1.800-1.300 2.200 2.200 0 0 0 .2-1.300c-.1-.1-.3-.2-.6-.3Z" /></svg>
);

/**
 * Acciones rápidas dentro de un landmark. En móvil: una sola barra fija inferior (Cotizar y, si hay número, WhatsApp).
 * En escritorio: botón flotante de WhatsApp. Nunca se superponen porque solo existe una de las dos a la vez.
 */
export function QuickBar({ wa }: { wa: string | null }) {
  const pathname = usePathname();
  const hideBar = HIDE.some((h) => pathname === h || pathname.startsWith(h + "/"));
  const slug = pathname.startsWith("/producto/") ? pathname.split("/")[2] : null;
  const quote = slug ? `/cotizar?producto=${encodeURIComponent(slug)}` : "/cotizar";
  if (hideBar && !wa) return null;
  return (
    <aside aria-label="Acciones rápidas">
      {!hideBar && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-line bg-white/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
          <Link href={quote} className="btn btn-primary flex-1">Cotizar</Link>
          {wa && (
            <a href={wa} target="_blank" rel="noopener" className="btn btn-secondary flex-1 gap-2">
              <WaIcon size={20} /> WhatsApp<span className="sr-only"> (abre en otra pestaña)</span>
            </a>
          )}
        </div>
      )}
      {wa && (
        <a href={wa} target="_blank" rel="noopener" aria-label="Escribir por WhatsApp"
          className="fixed bottom-5 right-5 z-40 hidden h-14 w-14 items-center justify-center rounded-full bg-jade text-white shadow-lg transition hover:bg-jade-dark lg:flex">
          <WaIcon size={28} />
        </a>
      )}
    </aside>
  );
}
