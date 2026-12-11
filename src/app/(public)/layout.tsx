import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { getCartCount } from "@/modules/cart";
import { SITE, waLink } from "@/lib/site";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const cartCount = await getCartCount();
  const org: Record<string, string> = { "@context": "https://schema.org", "@type": "Organization", name: SITE.name, url: SITE.url };
  if (SITE.email) org.email = SITE.email;
  if (SITE.phone) org.telephone = SITE.phone;
  const wa = waLink();
  return (
    <>
      <a href="#main" className="skip-link">Saltar al contenido</a>
      <Header cartCount={cartCount} />
      <main id="main" tabIndex={-1} className="outline-none">{children}</main>
      <Footer />
      {wa && (
        <a href={wa} target="_blank" rel="noopener" aria-label="Escribir por WhatsApp"
          className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-jade text-white shadow-lg transition hover:bg-jade-dark">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.5 3.5A11 11 0 0 0 3.2 17.1L2 22l5-1.3a11 11 0 0 0 5.3 1.4h0A11 11 0 0 0 20.5 3.5ZM12.3 20.3a9 9 0 0 1-4.6-1.3l-.3-.2-3 .8.8-2.9-.2-.3a9 9 0 1 1 7.3 3.9Zm5-6.7c-.3-.1-1.6-.8-1.9-.9s-.5-.1-.7.1-.8.9-.9 1.100-.3.2-.6.1a7.400 7.400 0 0 1-2.200-1.400 8.200 8.200 0 0 1-1.500-1.900c-.2-.3 0-.4.1-.6l.4-.5.3-.4v-.5l-.9-2.100c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.200 5.200 5.200 0 0 0 1.100 2.800 11.900 11.900 0 0 0 4.600 4c1.700.7 2.400.8 3.200.7a2.700 2.700 0 0 0 1.800-1.300 2.200 2.200 0 0 0 .2-1.300c-.1-.1-.3-.2-.6-.3Z" /></svg>
        </a>
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(org) }} />
    </>
  );
}
