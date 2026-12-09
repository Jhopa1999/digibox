/* Logotipo oficial: solo SVG del kit de marca (public/brand/logos). No reconstruir con texto CSS. */
const ALT = "DIGIBOX, Soluciones de empaque";

export function Logo({ light = false, height = 40 }: { light?: boolean; height?: number }) {
  const tone = light ? "white" : "color";
  const horizontal = { w: Math.round((height * 410) / 122), src: `/brand/logos/digibox-horizontal-${tone}.svg` };
  const compact = { w: Math.round((height * 385) / 105), src: `/brand/logos/digibox-compacto-${tone}.svg` };
  return (
    <span className="inline-flex items-center">
      {/* Estrecho: compacto. Desde sm: horizontal con descriptor. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={compact.src} width={compact.w} height={height} alt={ALT} className="block h-auto max-w-full sm:hidden" style={{ width: compact.w }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={horizontal.src} width={horizontal.w} height={height} alt={ALT} className="hidden h-auto sm:block" style={{ width: horizontal.w }} />
    </span>
  );
}
