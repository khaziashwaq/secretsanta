import type { AvatarKey } from "@/lib/catalog";

const C = { cream: "#fbf5e9", kraft: "#ddbf92", forest: "#1c4b36", berry: "#a93636", gold: "#c8932f", ink: "#22332a" };

const art: Record<AvatarKey, { background: string; drawing: React.ReactNode }> = {
  parcel: {
    background: C.forest,
    drawing: (
      <>
        <rect x="16" y="22" width="32" height="26" rx="2" fill={C.kraft} />
        <path d="M32 22v26M16 33h32" stroke={C.berry} strokeWidth="4" />
        <path d="M32 21c-3-9-13-9-11-3 1 3 7 3 11 3 4 0 10 0 11-3 2-6-8-6-11 3z" fill="none" stroke={C.berry} strokeWidth="3" />
      </>
    ),
  },
  kite: {
    background: C.gold,
    drawing: (
      <>
        <path d="M34 10 52 28 34 46 16 28z" fill={C.cream} />
        <path d="M34 10 52 28H16z" fill={C.berry} />
        <path d="M34 46c-2 6 6 6 2 12" fill="none" stroke={C.cream} strokeWidth="2.5" />
      </>
    ),
  },
  chai: {
    background: C.berry,
    drawing: (
      <>
        <path d="M20 24h24l-4 28H24z" fill={C.cream} />
        <path d="M21.600 34h20.800l-2.700 18H24.300z" fill={C.kraft} />
        <path d="M28 19c-3-4 3-5 0-9M36 19c-3-4 3-5 0-9" fill="none" stroke={C.cream} strokeWidth="2.500" strokeLinecap="round" />
      </>
    ),
  },
  marigold: {
    background: C.forest,
    drawing: (
      <>
        {Array.from({ length: 12 }, (_, i) => (
          <ellipse key={i} cx="32" cy="19" rx="5" ry="8" fill={C.gold} transform={`rotate(${i * 30} 32 32)`} />
        ))}
        <circle cx="32" cy="32" r="8" fill={C.berry} />
      </>
    ),
  },
  book: {
    background: C.kraft,
    drawing: (
      <>
        <path d="M32 20c-5-4-12-4-18-3v28c6-1 13-1 18 3 5-4 12-4 18-3V17c-6-1-13-1-18 3z" fill={C.cream} />
        <path d="M32 20v28M20 25h7M20 31h7M37 25h7M37 31h7" stroke={C.forest} strokeWidth="2.500" />
      </>
    ),
  },
  lamp: {
    background: C.ink,
    drawing: (
      <>
        <path d="M12 36h40c-2 10-10 14-20 14S14 46 12 36z" fill={C.gold} />
        <path d="M32 12c7 9 6 20 0 20s-7-11 0-20z" fill={C.cream} />
        <path d="M32 21c3 4 3 9 0 9s-3-5 0-9z" fill={C.berry} />
      </>
    ),
  },
  mango: {
    background: C.berry,
    drawing: (
      <>
        <path d="M38 18c12 4 13 22 2 30-9 6-24 3-25-9-1-11 11-25 23-21z" fill={C.gold} />
        <path d="M37 18c1-6 7-9 13-7-1 6-7 9-13 7z" fill={C.cream} />
      </>
    ),
  },
  peacock: {
    background: C.gold,
    drawing: (
      <>
        {[-60, -30, 0, 30, 60].map((angle) => (
          <g key={angle} transform={`rotate(${angle} 32 50)`}>
            <ellipse cx="32" cy="24" rx="7" ry="13" fill={C.forest} />
            <circle cx="32" cy="18" r="4" fill={C.cream} />
            <circle cx="32" cy="18" r="2" fill={C.berry} />
          </g>
        ))}
        <circle cx="32" cy="46" r="9" fill={C.ink} />
      </>
    ),
  },
};

export function Avatar({ name, className }: { name: AvatarKey; className?: string }) {
  const { background, drawing } = art[name];
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="12" fill={background} />
      {drawing}
    </svg>
  );
}
