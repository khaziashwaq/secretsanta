import type { CoverKey } from "@/lib/catalog";

const kraft = "#ddbf92", berry = "#a93636", gold = "#c8932f", cream = "#fbf5e9", forest = "#1c4b36", ink = "#22332a";

const covers = {
  parcels: {
    background: forest,
    drawing: (
      <>
        <path d="M40 38h80v72H40zM250 22h110v88H250z" fill={kraft} />
        <path d="M140 58h90v52h-90zM298 22h13v88h-13z" fill={berry} />
        <path d="M74 38h11v72H74zM179 58h11v52h-11z" fill={gold} />
      </>
    ),
  },
  books: {
    background: berry,
    drawing: (
      <g transform="translate(50)">
        <path d="M70 30h22v80H70z" fill={cream} />
        <path d="M96 18h28v92H96z" fill={gold} />
        <path d="M128 40h18v70h-18z" fill={forest} />
        <path d="M150 26h32v84h-32z" fill={kraft} />
        <path d="M200 28h22v84h-22z" fill={cream} transform="rotate(12 211 110)" />
      </g>
    ),
  },
  coffee: {
    background: gold,
    drawing: (
      <g transform="translate(50)">
        <path d="M105 38h80v36a32 32 0 0 1-32 32h-16a32 32 0 0 1-32-32z" fill={cream} />
        <path d="M185 48h10a16 16 0 0 1 0 32h-10" fill="none" stroke={cream} strokeWidth="8" />
        <ellipse cx="145" cy="38" rx="40" ry="8" fill="#5a3a1e" />
      </g>
    ),
  },
  stationery: {
    background: kraft,
    drawing: (
      <>
        <path d="M110 20h90v90h-90z" fill={cream} />
        <path d="M110 20h16v90h-16z" fill={forest} />
        <path d="M140 42h46M140 58h46M140 74h30" stroke={kraft} strokeWidth="4" />
        <path d="m236 110 34-84 14 6-34 84z" fill={berry} />
        <path d="m270 26 9-14 5 20z" fill={ink} />
      </>
    ),
  },
  strangers: {
    background: ink,
    drawing: (
      <>
        <path d="M70 110a45 45 0 0 1 90 0z" fill={berry} />
        <circle cx="115" cy="42" r="22" fill={kraft} />
        <path d="M240 110a45 45 0 0 1 90 0z" fill={forest} />
        <circle cx="285" cy="42" r="22" fill={kraft} />
        <path d="M172 62h56v40h-56z" fill={gold} />
        <path d="M195 62h10v40h-10z" fill={cream} />
      </>
    ),
  },
  sweets: {
    background: forest,
    drawing: (
      <>
        <path d="M120 74h160v36H120z" fill={berry} />
        <path d="M112 66h176v12H112z" fill={gold} />
        {[142, 181, 220, 259].map((x) => <circle key={x} cx={x} cy="50" r="18" fill={gold} />)}
        {[161, 200, 239].map((x) => <circle key={x} cx={x} cy="24" r="18" fill={kraft} />)}
      </>
    ),
  },
  plants: {
    background: gold,
    drawing: (
      <>
        <path d="M160 70h80l-10 40h-60z" fill={berry} />
        <path d="M200 70V26" stroke={forest} strokeWidth="6" />
        <path d="M200 60c-34 2-48-16-50-38 28 0 48 12 50 38zM200 46c32 0 46-16 48-36-28 0-46 12-48 36z" fill={forest} />
      </>
    ),
  },
  handmade: {
    background: berry,
    drawing: (
      <>
        <path d="M222 62 316 14" stroke={kraft} strokeWidth="6" strokeLinecap="round" />
        <circle cx="190" cy="62" r="42" fill={cream} />
        <path d="M152 48c26-16 56-12 78 8M149 66c28-14 58-8 76 18M168 26c-16 22-16 50 2 74M192 20c-14 26-12 56 6 82" fill="none" stroke={gold} strokeWidth="4" />
        <path d="M160 92c-30 24-70 6-110 14" fill="none" stroke={cream} strokeWidth="4" strokeLinecap="round" />
      </>
    ),
  },
} as const satisfies Record<CoverKey, unknown>;

export function Cover({ name, className }: { name: CoverKey; className?: string }) {
  const { background, drawing } = covers[name];
  return (
    <svg viewBox="0 0 400 110" preserveAspectRatio="xMidYMid slice" className={className} style={{ background }} aria-hidden>
      {drawing}
    </svg>
  );
}
