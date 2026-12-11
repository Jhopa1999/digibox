import { Header } from "@/components/site/Header";
import { QuickBar } from "@/components/site/QuickBar";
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
      <div className="pb-[4.5rem] lg:pb-0"><Footer /></div>
      <QuickBar wa={wa} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(org) }} />
    </>
  );
}
