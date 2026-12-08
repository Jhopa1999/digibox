import { WIDTHS } from "@/lib/media-shared";

export type PhotoAsset = { key: string; width: number; height: number; alt: string; blurData: string };

export function Photo({
  asset,
  alt,
  sizes = "(min-width:1024px) 33vw, 100vw",
  priority = false,
  className = "",
  fit = "cover",
}: {
  asset?: PhotoAsset | null;
  alt?: string;
  sizes?: string;
  priority?: boolean;
  className?: string;
  fit?: "cover" | "contain";
}) {
  if (!asset) {
    return (
      <div className={`flex items-center justify-center bg-paper-2 text-graphite ${className}`}>
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 2"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="m3 16 5-5 5 5 3-3 5 5" /></svg>
      </div>
    );
  }
  const srcSet = WIDTHS.map((w) => `/uploads/${asset.key}-${w}.webp ${w}w`).join(", ");
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/uploads/${asset.key}-960.webp`}
      srcSet={srcSet}
      sizes={sizes}
      alt={alt ?? asset.alt}
      width={asset.width}
      height={asset.height}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      style={{ backgroundImage: asset.blurData ? `url(${asset.blurData})` : undefined, backgroundSize: "cover" }}
      className={`${fit === "cover" ? "object-cover" : "object-contain"} ${className}`}
    />
  );
}
