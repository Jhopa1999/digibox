import sharp from "sharp";

type Shape = "box" | "envelope" | "bag" | "tag" | "tray";
const W = 1200;

function darken(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => c(v).toString(16).padStart(2, "0")).join("")}`;
}

function shapeSvg(shape: Shape, color: string, variant: number) {
  const dk = darken(color, 0.82), dkk = darken(color, 0.66), lt = darken(color, 1.12);
  const dash = `stroke="rgba(255,255,255,.55)" stroke-width="3" stroke-dasharray="10 9" fill="none"`;
  switch (shape) {
    case "box":
      return variant % 2
        ? `<polygon points="360,520 840,520 840,880 360,880" fill="${color}"/><polygon points="360,520 840,520 780,440 420,440" fill="${lt}"/><path d="M360 520h480" ${dash}/><rect x="540" y="640" width="120" height="14" rx="7" fill="${dkk}" opacity=".5"/>`
        : `<polygon points="600,330 900,480 900,830 600,980 300,830 300,480" fill="${color}"/><polygon points="600,330 900,480 600,630 300,480" fill="${lt}"/><polygon points="600,630 900,480 900,830 600,980" fill="${dk}"/><path d="M600 630v350M300 480l300 150 300-150" ${dash}/>`;
    case "envelope":
      return `<rect x="250" y="450" width="700" height="480" rx="14" fill="${color}"/><polygon points="250,450 600,720 950,450" fill="${dk}"/><polygon points="250,930 520,690 600,740 680,690 950,930" fill="${lt}" opacity=".85"/><path d="M250 450 600 720 950 450" ${dash}/>`;
    case "bag":
      return `<path d="M470 420c0-110 260-110 260 0" stroke="${dkk}" stroke-width="14" fill="none" stroke-linecap="round"/><polygon points="330,430 870,430 910,960 290,960" fill="${color}"/><polygon points="330,430 600,430 600,960 290,960" fill="${lt}" opacity=".35"/><path d="M290 880h620M330 430l-40 530" ${dash}/><circle cx="470" cy="470" r="10" fill="${dkk}"/><circle cx="730" cy="470" r="10" fill="${dkk}"/>`;
    case "tag":
      return `<rect x="380" y="320" width="440" height="640" rx="36" fill="${color}"/><circle cx="600" cy="400" r="34" fill="#f7f4ee"/><rect x="380" y="320" width="440" height="640" rx="36" ${dash}/><rect x="470" y="600" width="260" height="14" rx="7" fill="${dkk}" opacity=".5"/><rect x="510" y="650" width="180" height="14" rx="7" fill="${dkk}" opacity=".35"/>`;
    case "tray":
      return `<polygon points="260,600 940,600 880,860 320,860" fill="${color}"/><polygon points="260,600 940,600 900,520 300,520" fill="${lt}"/><polygon points="320,860 880,860 880,900 320,900" fill="${dkk}"/><path d="M300 520 260 600M900 520l40 80" ${dash}/>`;
  }
}

export async function placeholder(shape: Shape, color: string, variant = 0, bg = "#efeae0") {
  const bg2 = darken(bg, 0.94);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}" viewBox="0 0 ${W} ${W}">
  <defs><radialGradient id="g" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${bg2}"/></radialGradient>
  <filter id="s" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="30" stdDeviation="26" flood-color="#1b1a17" flood-opacity=".22"/></filter></defs>
  <rect width="${W}" height="${W}" fill="url(#g)"/>
  <ellipse cx="600" cy="${shape === "bag" ? 985 : 960}" rx="360" ry="34" fill="#1b1a17" opacity=".08"/>
  <g filter="url(#s)" transform="translate(${variant === 2 ? 60 : 0},0)">${shapeSvg(shape, color, variant)}</g>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer();
}

export async function swatch(color: string, pattern: "plain" | "lines" | "grain" | "dots" = "plain") {
  const pat = {
    plain: "",
    lines: `<pattern id="p" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M0 7h14" stroke="rgba(0,0,0,.12)" stroke-width="2"/></pattern><rect width="${W}" height="${W}" fill="url(#p)"/>`,
    grain: `<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .18 0"/></filter><rect width="${W}" height="${W}" filter="url(#n)"/>`,
    dots: `<pattern id="p" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="11" cy="11" r="2.2" fill="rgba(255,255,255,.35)"/></pattern><rect width="${W}" height="${W}" fill="url(#p)"/>`,
  }[pattern];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}"><rect width="${W}" height="${W}" fill="${color}"/>${pat}<polygon points="${W},${W} ${W},${W - 220} ${W - 220},${W}" fill="rgba(0,0,0,.12)"/></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer();
}
