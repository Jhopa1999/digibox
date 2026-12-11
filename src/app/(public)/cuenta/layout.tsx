import type { Metadata } from "next";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function CuentaLayout({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-3xl px-5 py-12 lg:px-8">{children}</div>;
}
