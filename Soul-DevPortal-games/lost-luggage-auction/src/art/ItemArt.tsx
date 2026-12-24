import type { JSX } from 'react';
import type { ItemKind } from '../game/types';

/** All item drawings live in a 64x64 box, centered at 32,32 */
const ART: Record<ItemKind, () => JSX.Element> = {
  tshirt: () => (
    <g>
      <path d="M22 10 L32 14 L42 10 L56 20 L50 30 L45 27 L45 54 L19 54 L19 27 L14 30 L8 20 Z" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="2" strokeLinejoin="round" />
      <path d="M27 12 Q32 19 37 12" fill="none" stroke="#0c4a6e" strokeWidth="2" />
      <circle cx="32" cy="34" r="5" fill="#fde047" />
    </g>
  ),
  socks: () => (
    <g stroke="#7f1d1d" strokeWidth="2" strokeLinejoin="round">
      <path d="M18 8 h12 v26 l10 8 a6 6 0 0 1 -6 10 l-16 -10 z" fill="#f87171" />
      <rect x="18" y="8" width="12" height="6" fill="#fef2f2" />
      <path d="M34 12 h12 v24 l8 7 a6 6 0 0 1 -6 9 l-14 -9 z" fill="#fca5a5" />
      <rect x="34" y="12" width="12" height="6" fill="#fef2f2" />
    </g>
  ),
  jeans: () => (
    <g stroke="#1e3a8a" strokeWidth="2" strokeLinejoin="round">
      <path d="M18 8 h28 l4 48 h-12 l-6 -32 l-6 32 h-12 z" fill="#3b82f6" />
      <path d="M18 14 h28" stroke="#93c5fd" />
      <path d="M32 14 v10" stroke="#93c5fd" />
      <circle cx="32" cy="11" r="1.6" fill="#fbbf24" stroke="none" />
    </g>
  ),
  book: () => (
    <g stroke="#3f1d0b" strokeWidth="2" strokeLinejoin="round">
      <path d="M14 12 h32 a4 4 0 0 1 4 4 v36 h-32 a4 4 0 0 1 -4 -4 z" fill="#b45309" />
      <path d="M18 48 h32 v6 h-32 a3 3 0 0 1 0 -6" fill="#fef3c7" />
      <rect x="24" y="20" width="18" height="8" rx="1" fill="#fde68a" stroke="none" />
    </g>
  ),
  toiletry: () => (
    <g stroke="#134e4a" strokeWidth="2" strokeLinejoin="round">
      <rect x="10" y="22" width="44" height="32" rx="8" fill="#14b8a6" />
      <path d="M10 32 h44" stroke="#99f6e4" />
      <rect x="26" y="8" width="8" height="14" rx="2" fill="#f0fdfa" />
      <rect x="38" y="12" width="6" height="10" rx="2" fill="#fda4af" />
    </g>
  ),
  umbrella: () => (
    <g stroke="#3b0764" strokeWidth="2" strokeLinejoin="round">
      <path d="M8 30 Q32 2 56 30 Q50 26 44 30 Q38 26 32 30 Q26 26 20 30 Q14 26 8 30 Z" fill="#a855f7" />
      <path d="M32 30 v20 a5 5 0 0 1 -10 0" fill="none" />
    </g>
  ),
  duck: () => (
    <g stroke="#854d0e" strokeWidth="2" strokeLinejoin="round">
      <path d="M12 38 Q12 54 32 54 Q52 54 52 40 Q52 32 44 34 Q46 30 44 24 Q40 14 30 16 Q20 18 22 30 Q14 28 12 38 Z" fill="#fde047" />
      <path d="M22 24 l-10 2 l9 4 z" fill="#fb923c" />
      <circle cx="28" cy="22" r="2.2" fill="#111" stroke="none" />
    </g>
  ),
  teddy: () => (
    <g stroke="#451a03" strokeWidth="2">
      <circle cx="18" cy="14" r="6" fill="#a16207" />
      <circle cx="46" cy="14" r="6" fill="#a16207" />
      <circle cx="32" cy="24" r="14" fill="#ca8a04" />
      <ellipse cx="32" cy="48" rx="14" ry="10" fill="#ca8a04" />
      <ellipse cx="32" cy="29" rx="6" ry="4" fill="#fde68a" />
      <circle cx="26" cy="21" r="1.8" fill="#111" stroke="none" />
      <circle cx="38" cy="21" r="1.8" fill="#111" stroke="none" />
      <circle cx="32" cy="28" r="1.8" fill="#111" stroke="none" />
    </g>
  ),
  sneakers: () => (
    <g stroke="#1f2937" strokeWidth="2" strokeLinejoin="round">
      <path d="M6 44 Q6 28 14 26 L24 34 Q36 36 46 38 Q58 40 58 48 L58 50 H6 Z" fill="#f8fafc" />
      <path d="M6 50 H58 V54 H6 Z" fill="#ef4444" />
      <path d="M18 30 l4 6 M24 32 l3 5 M30 34 l2 4" stroke="#ef4444" />
    </g>
  ),
  headphones: () => (
    <g stroke="#111827" strokeWidth="2" strokeLinejoin="round">
      <path d="M12 38 V30 a20 20 0 0 1 40 0 V38" fill="none" strokeWidth="5" stroke="#374151" />
      <rect x="6" y="34" width="14" height="20" rx="5" fill="#ef4444" />
      <rect x="44" y="34" width="14" height="20" rx="5" fill="#ef4444" />
    </g>
  ),
  sunglasses: () => (
    <g stroke="#111" strokeWidth="2" strokeLinejoin="round">
      <path d="M6 24 h52" strokeWidth="3" />
      <path d="M8 24 h20 v6 a10 10 0 0 1 -20 0 z" fill="#1e293b" />
      <path d="M36 24 h20 v6 a10 10 0 0 1 -20 0 z" fill="#1e293b" />
      <path d="M12 27 l6 0" stroke="#7dd3fc" />
      <path d="M40 27 l6 0" stroke="#7dd3fc" />
    </g>
  ),
  perfume: () => (
    <g stroke="#831843" strokeWidth="2" strokeLinejoin="round">
      <rect x="26" y="8" width="12" height="8" rx="2" fill="#fbbf24" />
      <rect x="29" y="16" width="6" height="6" fill="#fde68a" />
      <path d="M16 30 Q16 22 24 22 H40 Q48 22 48 30 V50 Q48 56 42 56 H22 Q16 56 16 50 Z" fill="#f9a8d4" />
      <path d="M22 30 v18" stroke="#fdf2f8" strokeWidth="3" strokeLinecap="round" />
    </g>
  ),
  camera: () => (
    <g stroke="#111827" strokeWidth="2" strokeLinejoin="round">
      <path d="M8 22 h12 l4 -6 h16 l4 6 h12 v30 h-48 z" fill="#475569" />
      <circle cx="32" cy="36" r="11" fill="#1e293b" />
      <circle cx="32" cy="36" r="6" fill="#38bdf8" />
      <circle cx="29" cy="33" r="2" fill="#e0f2fe" stroke="none" />
      <rect x="46" y="25" width="6" height="4" fill="#fbbf24" stroke="none" />
    </g>
  ),
  phone: () => (
    <g stroke="#0f172a" strokeWidth="2">
      <rect x="18" y="6" width="28" height="52" rx="6" fill="#1e293b" />
      <rect x="21" y="12" width="22" height="38" rx="2" fill="#6366f1" />
      <path d="M21 30 L43 18 V30 L21 42 Z" fill="#a5b4fc" stroke="none" opacity="0.6" />
      <circle cx="32" cy="54" r="1.6" fill="#64748b" stroke="none" />
    </g>
  ),
  tablet: () => (
    <g stroke="#0f172a" strokeWidth="2">
      <rect x="8" y="10" width="48" height="44" rx="5" fill="#334155" />
      <rect x="12" y="14" width="40" height="36" rx="2" fill="#0ea5e9" />
      <circle cx="24" cy="26" r="5" fill="#fde047" stroke="none" />
      <path d="M12 50 L26 34 L36 44 L42 38 L52 50 Z" fill="#22c55e" stroke="none" />
    </g>
  ),
  laptop: () => (
    <g stroke="#0f172a" strokeWidth="2" strokeLinejoin="round">
      <rect x="12" y="10" width="40" height="30" rx="3" fill="#94a3b8" />
      <rect x="15" y="13" width="34" height="24" rx="1" fill="#1d4ed8" />
      <path d="M4 44 H60 L56 52 H8 Z" fill="#cbd5e1" />
      <path d="M26 47 h12" stroke="#64748b" />
    </g>
  ),
  console: () => (
    <g stroke="#111827" strokeWidth="2" strokeLinejoin="round">
      <path d="M10 26 Q10 18 18 18 H46 Q54 18 54 26 L58 46 Q58 54 50 52 L42 44 H22 L14 52 Q6 54 6 46 Z" fill="#1f2937" />
      <path d="M18 28 v8 M14 32 h8" stroke="#e5e7eb" strokeWidth="3" />
      <circle cx="44" cy="29" r="2.5" fill="#ef4444" stroke="none" />
      <circle cx="49" cy="34" r="2.5" fill="#22c55e" stroke="none" />
      <circle cx="39" cy="34" r="2.5" fill="#3b82f6" stroke="none" />
    </g>
  ),
  drone: () => (
    <g stroke="#111827" strokeWidth="2">
      <path d="M14 18 L50 46 M50 18 L14 46" strokeWidth="4" stroke="#475569" />
      {[[14, 18], [50, 18], [14, 46], [50, 46]].map(([x, y]) => (
        <ellipse key={`${x}${y}`} cx={x} cy={y} rx="11" ry="3.5" fill="#cbd5e1" opacity="0.9" />
      ))}
      <rect x="24" y="26" width="16" height="12" rx="4" fill="#f97316" />
      <circle cx="32" cy="36" r="3" fill="#111827" />
    </g>
  ),
  handbag: () => (
    <g stroke="#3b1d0b" strokeWidth="2" strokeLinejoin="round">
      <path d="M22 22 Q22 8 32 8 Q42 8 42 22" fill="none" strokeWidth="3" />
      <path d="M10 22 H54 L50 56 H14 Z" fill="#92400e" />
      <path d="M10 22 H54 L52 32 Q32 38 12 32 Z" fill="#78350f" />
      <rect x="28" y="30" width="8" height="6" rx="1" fill="#fbbf24" />
      {[18, 26, 34, 42].map((x) => (
        <path key={x} d={`M${x} 42 l3 3 l-3 3 l-3 -3 z`} fill="#fbbf24" stroke="none" opacity="0.7" />
      ))}
    </g>
  ),
  ring: () => (
    <g stroke="#713f12" strokeWidth="2">
      <circle cx="32" cy="40" r="14" fill="none" stroke="#facc15" strokeWidth="6" />
      <circle cx="32" cy="40" r="14" fill="none" stroke="#a16207" strokeWidth="1" />
      <path d="M24 18 L32 10 L40 18 L32 28 Z" fill="#e0f2fe" stroke="#0369a1" />
      <path d="M24 18 H40" stroke="#0369a1" />
    </g>
  ),
  necklace: () => (
    <g>
      <path d="M10 10 Q12 40 32 44 Q52 40 54 10" fill="none" stroke="#facc15" strokeWidth="3" strokeDasharray="3 2" />
      <path d="M26 44 L32 40 L38 44 L32 56 Z" fill="#f43f5e" stroke="#881337" strokeWidth="2" />
      <circle cx="31" cy="45" r="1.5" fill="#fff" />
    </g>
  ),
  watch: () => (
    <g stroke="#422006" strokeWidth="2">
      <rect x="24" y="2" width="16" height="16" rx="3" fill="#a16207" />
      <rect x="24" y="46" width="16" height="16" rx="3" fill="#a16207" />
      <circle cx="32" cy="32" r="17" fill="#facc15" />
      <circle cx="32" cy="32" r="13" fill="#0f172a" />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6;
        return <circle key={i} cx={32 + Math.sin(a) * 10.5} cy={32 - Math.cos(a) * 10.5} r="0.9" fill="#fde68a" stroke="none" />;
      })}
      <path d="M32 32 V24 M32 32 L38 35" stroke="#fde68a" strokeLinecap="round" />
      <rect x="49" y="29" width="4" height="6" rx="1" fill="#ca8a04" />
    </g>
  ),
  goldbar: () => (
    <g stroke="#713f12" strokeWidth="2" strokeLinejoin="round">
      <path d="M6 46 L16 24 H48 L58 46 Z" fill="#eab308" />
      <path d="M16 24 H48 L44 32 H20 Z" fill="#fde047" />
      <path d="M22 38 h20" stroke="#a16207" />
      <path d="M50 14 l2 4 l4 2 l-4 2 l-2 4 l-2 -4 l-4 -2 l4 -2 z" fill="#fff" stroke="none" />
    </g>
  ),
  prototype: () => (
    <g stroke="#0f172a" strokeWidth="2">
      <rect x="16" y="6" width="32" height="52" rx="8" fill="#0f172a" />
      <rect x="19" y="10" width="26" height="44" rx="5" fill="url(#protoGrad)" />
      <defs>
        <linearGradient id="protoGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f472b6" />
          <stop offset="0.5" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <path d="M26 30 l6 -8 l6 8 l-6 8 z" fill="#fff" stroke="none" opacity="0.8" />
    </g>
  ),
  diamond: () => (
    <g stroke="#0c4a6e" strokeWidth="2" strokeLinejoin="round">
      <path d="M10 24 L20 10 H44 L54 24 L32 56 Z" fill="#bae6fd" />
      <path d="M10 24 H54 M20 10 L26 24 L32 56 L38 24 L44 10 M26 24 L32 10 L38 24" fill="none" stroke="#0369a1" strokeWidth="1.5" />
      <path d="M18 18 l4 -4" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
    </g>
  ),
  vintagecam: () => (
    <g stroke="#1c1917" strokeWidth="2" strokeLinejoin="round">
      <rect x="6" y="20" width="52" height="32" rx="4" fill="#292524" />
      <rect x="6" y="28" width="52" height="16" fill="#a16207" />
      <rect x="22" y="12" width="20" height="10" rx="2" fill="#d6d3d1" />
      <circle cx="32" cy="36" r="12" fill="#d6d3d1" />
      <circle cx="32" cy="36" r="8" fill="#1c1917" />
      <circle cx="30" cy="34" r="2.5" fill="#a8a29e" stroke="none" />
      <rect x="46" y="14" width="8" height="6" rx="1" fill="#d6d3d1" />
    </g>
  ),
};

export function ItemShape({ kind }: { kind: ItemKind }) {
  return ART[kind]();
}

export function ItemIcon({ kind, size = 48, className = '' }: { kind: ItemKind; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className}>
      <ItemShape kind={kind} />
    </svg>
  );
}
