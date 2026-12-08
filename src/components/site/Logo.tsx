export function LogoMark({ size = 30, light = false }: { size?: number; light?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
      <path d="M16 3 28 9.5v13L16 29 4 22.5v-13L16 3Z" fill={light ? "#f7f4ee" : "#1b1a17"} />
      <path d="M16 3v13m0 0 12-6.5M16 16 4 9.5M16 16v13" stroke={light ? "#1b1a17" : "#f7f4ee"} strokeWidth="1.2" strokeDasharray="2.5 2" />
      <circle cx="16" cy="16" r="2.2" fill="#e2461f" />
    </svg>
  );
}
export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark light={light} />
      <span className={`font-display text-xl font-semibold tracking-tight ${light ? "text-paper" : "text-ink"}`}>
        DIGI<span className="text-cut">BOX</span>
      </span>
    </span>
  );
}
