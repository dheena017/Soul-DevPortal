import type { Sound, UpgradeId } from '../game/types';

type P = { size?: number; className?: string };

export const Coin = ({ size = 20, className = '' }: P) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={className}>
    <circle cx="12" cy="12" r="10" fill="#f59e0b" stroke="#92400e" strokeWidth="1.5" />
    <circle cx="12" cy="12" r="7" fill="#fbbf24" stroke="#b45309" strokeWidth="1" />
    <path d="M12 7 V17 M9.5 9.5 Q12 8 14 9.5 Q14 12 12 12 Q10 12 10 14.5 Q12 16 14.5 14.5" fill="none" stroke="#92400e" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);

export const PeekToken = ({ size = 22, used = false }: P & { used?: boolean }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={used ? 'opacity-25 grayscale' : ''}>
    <circle cx="12" cy="12" r="11" fill="#1e293b" stroke={used ? '#475569' : '#f472b6'} strokeWidth="2" />
    <circle cx="10.5" cy="10.5" r="4.5" fill="none" stroke="#fff" strokeWidth="2" />
    <path d="M14 14 L18 18" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

export const ShakeIcon = ({ size = 40 }: P) => (
  <svg viewBox="0 0 48 48" width={size} height={size}>
    <g className="wiggle-soft">
      <rect x="12" y="14" width="24" height="26" rx="4" fill="#3b82f6" stroke="#0f172a" strokeWidth="2" />
      <path d="M19 14 V9 H29 V14" fill="none" stroke="#0f172a" strokeWidth="2.5" />
      <path d="M12 22 H36" stroke="#1e3a8a" strokeWidth="2" />
    </g>
    <path d="M6 18 Q3 24 6 30 M42 18 Q45 24 42 30 M2 14 Q-2 24 2 34 M46 14 Q50 24 46 34" fill="none" stroke="#facc15" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const ScaleIcon = ({ size = 40 }: P) => (
  <svg viewBox="0 0 48 48" width={size} height={size}>
    <rect x="6" y="30" width="36" height="12" rx="3" fill="#a3e635" stroke="#0f172a" strokeWidth="2" />
    <rect x="4" y="26" width="40" height="5" rx="2" fill="#d9f99d" stroke="#0f172a" strokeWidth="2" />
    <circle cx="24" cy="15" r="10" fill="#f8fafc" stroke="#0f172a" strokeWidth="2" />
    <path d="M24 15 L29 10" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M24 25 V26" stroke="#0f172a" strokeWidth="3" />
  </svg>
);

export const WandIcon = ({ size = 40 }: P) => (
  <svg viewBox="0 0 48 48" width={size} height={size}>
    <rect x="18" y="26" width="10" height="20" rx="3" fill="#334155" stroke="#0f172a" strokeWidth="2" transform="rotate(-30 23 36)" />
    <rect x="12" y="6" width="22" height="24" rx="6" fill="#0e7490" stroke="#0f172a" strokeWidth="2" transform="rotate(-30 23 18)" />
    <rect x="15" y="10" width="16" height="14" rx="3" fill="#22d3ee" transform="rotate(-30 23 17)" className="glow-pulse" />
    <path d="M38 6 l1.5 3 l3 1.5 l-3 1.5 l-1.5 3 l-1.5 -3 l-3 -1.5 l3 -1.5 z" fill="#a5f3fc" />
  </svg>
);

export function DogArt({ size = 64, sniffing = false, alert = false }: P & { sniffing?: boolean; alert?: boolean }) {
  return (
    <svg viewBox="0 0 80 64" width={size} height={size * 0.8}>
      <path d="M14 30 Q4 22 8 14" fill="none" stroke="#92400e" strokeWidth="4" strokeLinecap="round" className={alert ? 'tail-wag' : ''} />
      <ellipse cx="34" cy="36" rx="22" ry="13" fill="#d97706" stroke="#451a03" strokeWidth="2" />
      <ellipse cx="32" cy="40" rx="12" ry="7" fill="#fef3c7" />
      <path d="M38 28 Q36 18 44 26 Z" fill="#fff" opacity="0.6" />
      {[18, 26, 42, 50].map((x) => (
        <rect key={x} x={x - 3} y="44" width="6" height="14" rx="3" fill="#b45309" stroke="#451a03" strokeWidth="1.5" />
      ))}
      <g className={sniffing ? 'sniff-head' : ''}>
        <ellipse cx="60" cy="26" rx="13" ry="11" fill="#d97706" stroke="#451a03" strokeWidth="2" />
        <ellipse cx="70" cy="30" rx="8" ry="6" fill="#fef3c7" stroke="#451a03" strokeWidth="1.5" />
        <ellipse cx="76" cy="28" rx="3" ry="2.5" fill="#111" />
        <circle cx="62" cy="22" r="2.2" fill="#111" />
        <path d="M52 18 Q46 26 50 38 Q56 34 56 22 Z" fill="#78350f" stroke="#451a03" strokeWidth="1.5" className={alert ? 'ear-up' : ''} />
        <rect x="46" y="32" width="12" height="4" rx="2" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1" />
      </g>
      {alert && <path d="M74 8 L76 2 M70 10 L68 4 M78 12 L84 9" stroke="#fbbf24" strokeWidth="2.5" strokeLinecap="round" />}
    </svg>
  );
}

export const Paw = ({ size = 22, on = true }: P & { on?: boolean }) => (
  <svg viewBox="0 0 24 24" width={size} height={size}>
    <g fill={on ? '#fbbf24' : '#334155'}>
      <ellipse cx="12" cy="16" rx="5" ry="4.5" />
      <circle cx="5.5" cy="10.5" r="2.4" />
      <circle cx="9.5" cy="6" r="2.4" />
      <circle cx="14.5" cy="6" r="2.4" />
      <circle cx="18.5" cy="10.5" r="2.4" />
    </g>
  </svg>
);

export function SoundGlyph({ s, size = 18 }: { s: Sound; size?: number }) {
  const g = {
    soft: <path d="M6 18 Q4 8 16 4 Q18 12 10 16 M6 18 L12 10" fill="#60a5fa" stroke="#0f172a" strokeWidth="1.5" strokeLinejoin="round" />,
    clunk: (
      <g stroke="#0f172a" strokeWidth="1.5">
        <rect x="4" y="8" width="12" height="12" fill="#fb923c" />
        <path d="M4 8 L8 4 H20 L16 8 M16 20 L20 16 V4" fill="#fdba74" />
      </g>
    ),
    rattle: (
      <g fill="#facc15" stroke="#0f172a" strokeWidth="1.2">
        <circle cx="7" cy="8" r="3" />
        <circle cx="16" cy="7" r="3" />
        <circle cx="11" cy="15" r="3" />
        <circle cx="18" cy="17" r="2.4" />
      </g>
    ),
    slosh: <path d="M12 3 Q19 12 19 15 A7 7 0 0 1 5 15 Q5 12 12 3 Z" fill="#2dd4bf" stroke="#0f172a" strokeWidth="1.5" />,
    jingle: <path d="M12 2 L14 9 L21 12 L14 15 L12 22 L10 15 L3 12 L10 9 Z" fill="#f472b6" stroke="#0f172a" strokeWidth="1.3" strokeLinejoin="round" />,
  }[s];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size}>
      {g}
    </svg>
  );
}

export const Gavel = ({ size = 40, className = '' }: P) => (
  <svg viewBox="0 0 48 48" width={size} height={size} className={className}>
    <rect x="20" y="20" width="6" height="26" rx="2" fill="#92400e" stroke="#0f172a" strokeWidth="2" transform="rotate(-40 23 33)" />
    <rect x="8" y="6" width="26" height="14" rx="4" fill="#b45309" stroke="#0f172a" strokeWidth="2" transform="rotate(-40 21 13)" />
    <rect x="10" y="9" width="5" height="8" fill="#fbbf24" transform="rotate(-40 21 13)" />
    <rect x="27" y="9" width="5" height="8" fill="#fbbf24" transform="rotate(-40 21 13)" />
  </svg>
);

export const Eye = ({ size = 14, on = true }: P & { on?: boolean }) => (
  <svg viewBox="0 0 24 24" width={size} height={size}>
    <path d="M2 12 Q12 2 22 12 Q12 22 2 12 Z" fill={on ? '#e0f2fe' : '#334155'} stroke={on ? '#0ea5e9' : '#475569'} strokeWidth="2" />
    <circle cx="12" cy="12" r="3.5" fill={on ? '#0369a1' : '#475569'} />
  </svg>
);

export const Mask = ({ size = 14, on = true }: P & { on?: boolean }) => (
  <svg viewBox="0 0 24 24" width={size} height={size}>
    <path d="M2 8 Q12 4 22 8 Q22 18 15 17 Q12 13 9 17 Q2 18 2 8 Z" fill={on ? '#c084fc' : '#334155'} stroke={on ? '#581c87' : '#475569'} strokeWidth="1.5" />
    <ellipse cx="8" cy="10.5" rx="2.5" ry="1.6" fill="#0f172a" />
    <ellipse cx="16" cy="10.5" rx="2.5" ry="1.6" fill="#0f172a" />
  </svg>
);

export const Lock = ({ size = 28 }: P) => (
  <svg viewBox="0 0 24 24" width={size} height={size}>
    <path d="M7 11 V7 A5 5 0 0 1 17 7 V11" fill="none" stroke="#94a3b8" strokeWidth="2.5" />
    <rect x="4" y="11" width="16" height="11" rx="2.5" fill="#64748b" stroke="#0f172a" strokeWidth="1.5" />
    <circle cx="12" cy="16" r="2" fill="#0f172a" />
  </svg>
);

export const Plane = ({ size = 24, className = '' }: P) => (
  <svg viewBox="0 0 48 24" width={size * 2} height={size} className={className}>
    <path d="M2 13 Q2 9 8 9 H36 Q46 9 46 13 Q46 15 36 15 H8 Q2 15 2 13 Z" fill="#e2e8f0" />
    <path d="M18 9 L28 0 H32 L26 9 Z M18 15 L28 24 H32 L26 15 Z M4 9 L2 3 H6 L10 9 Z" fill="#cbd5e1" />
    {[14, 18, 22, 26, 30, 34].map((x) => (
      <circle key={x} cx={x} cy="12" r="0.9" fill="#0ea5e9" />
    ))}
  </svg>
);

export function UpgradeArt({ id, size = 56 }: { id: UpgradeId; size?: number }) {
  switch (id) {
    case 'xray':
      return <WandIcon size={size} />;
    case 'dog':
      return <DogArt size={size} />;
    case 'scale':
      return <ScaleIcon size={size} />;
    case 'ears':
      return (
        <svg viewBox="0 0 48 48" width={size} height={size}>
          <path d="M14 36 Q8 30 10 20 Q12 8 24 8 Q36 8 36 20 Q36 28 28 30 Q24 32 24 38 Q24 44 18 42" fill="#fcd34d" stroke="#0f172a" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M18 22 Q18 15 24 15 Q30 15 30 21 Q30 25 25 26" fill="none" stroke="#b45309" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M40 16 Q44 22 40 28 M44 12 Q50 22 44 32" fill="none" stroke="#60a5fa" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'tokens':
      return (
        <svg viewBox="0 0 48 48" width={size} height={size}>
          <circle cx="20" cy="20" r="12" fill="#fdf2f8" stroke="#0f172a" strokeWidth="3" />
          <circle cx="20" cy="20" r="8" fill="#f9a8d4" opacity="0.5" />
          <path d="M29 29 L42 42" stroke="#0f172a" strokeWidth="6" strokeLinecap="round" />
          <path d="M29 29 L42 42" stroke="#f472b6" strokeWidth="3" strokeLinecap="round" />
          <path d="M36 6 V16 M31 11 H41" stroke="#f472b6" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'appraiser':
      return (
        <svg viewBox="0 0 48 48" width={size} height={size}>
          <rect x="8" y="6" width="28" height="36" rx="3" fill="#fef3c7" stroke="#0f172a" strokeWidth="2" />
          <path d="M14 14 H30 M14 20 H30 M14 26 H24" stroke="#b45309" strokeWidth="2" strokeLinecap="round" />
          <circle cx="34" cy="34" r="10" fill="#f59e0b" stroke="#92400e" strokeWidth="2" />
          <path d="M30 34 L33 37 L39 31" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

export function AirportArt({ idx, size = 120 }: { idx: number; size?: number }) {
  const sky = [
    ['#38bdf8', '#bae6fd'],
    ['#6366f1', '#c4b5fd'],
    ['#f59e0b', '#fde68a'],
    ['#10b981', '#a7f3d0'],
  ][idx];
  const towerH = [30, 44, 52, 36][idx];
  return (
    <svg viewBox="0 0 160 90" width={size} height={(size * 90) / 160}>
      <defs>
        <linearGradient id={`ap-sky-${idx}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky[0]} />
          <stop offset="1" stopColor={sky[1]} />
        </linearGradient>
      </defs>
      <rect width="160" height="90" rx="10" fill={`url(#ap-sky-${idx})`} />
      <circle cx="130" cy="20" r="9" fill="#fef9c3" opacity="0.9" />
      <rect x="0" y="70" width="160" height="20" fill="#334155" />
      <path d="M0 78 H160" stroke="#facc15" strokeWidth="1.5" strokeDasharray="8 6" />
      <rect x="24" y={70 - towerH} width="8" height={towerH} fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.5" />
      <path d={`M18 ${70 - towerH} H38 L35 ${62 - towerH} H21 Z`} fill="#0ea5e9" stroke="#0f172a" strokeWidth="1.5" />
      <rect x="44" y="52" width={50 + idx * 10} height="18" fill="#cbd5e1" stroke="#0f172a" strokeWidth="1.5" />
      {Array.from({ length: 5 + idx * 2 }, (_, i) => (
        <rect key={i} x={48 + i * 7} y="56" width="4" height="8" fill="#0ea5e9" opacity="0.8" />
      ))}
      {idx >= 2 && <path d={`M44 52 Q${69 + idx * 5} 38 ${94 + idx * 10} 52`} fill="#fbbf24" stroke="#0f172a" strokeWidth="1.5" />}
      <g transform={`translate(${idx === 3 ? 100 : 96} ${idx === 3 ? 30 : 22}) scale(${idx === 3 ? 0.7 : 1})`}>
        <path d="M2 13 Q2 9 8 9 H36 Q46 9 46 13 Q46 15 36 15 H8 Q2 15 2 13 Z" fill="#fff" stroke="#0f172a" strokeWidth="1" />
        <path d="M18 9 L28 0 H32 L26 9 Z M18 15 L26 22 H30 L26 15 Z M4 9 L2 3 H6 L10 9 Z" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1" />
      </g>
    </svg>
  );
}

export function ScaleDial({ value, max = 20, size = 150 }: { value: number | null; max?: number; size?: number }) {
  const v = value ?? 0;
  const angle = -120 + (Math.min(v, max) / max) * 240;
  return (
    <svg viewBox="0 0 120 84" width={size} height={(size * 84) / 120}>
      <path d="M10 70 A50 50 0 1 1 110 70" fill="#0f172a" stroke="#334155" strokeWidth="3" />
      <path d="M18 66 A43 43 0 0 1 60 17" fill="none" stroke="#22c55e" strokeWidth="5" opacity="0.6" />
      <path d="M60 17 A43 43 0 0 1 96 42" fill="none" stroke="#facc15" strokeWidth="5" opacity="0.6" />
      <path d="M96 42 A43 43 0 0 1 102 66" fill="none" stroke="#ef4444" strokeWidth="5" opacity="0.6" />
      {Array.from({ length: 13 }, (_, i) => {
        const a = ((-120 + i * 20) * Math.PI) / 180;
        const r1 = i % 2 === 0 ? 34 : 37;
        return <line key={i} x1={60 + Math.sin(a) * r1} y1={60 - Math.cos(a) * r1} x2={60 + Math.sin(a) * 40} y2={60 - Math.cos(a) * 40} stroke="#cbd5e1" strokeWidth={i % 2 === 0 ? 2 : 1} />;
      })}
      <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: '60px 60px', transition: 'transform 1.1s cubic-bezier(.34,1.56,.64,1)' }}>
        <path d="M58 60 L60 24 L62 60 Z" fill="#ef4444" />
      </g>
      <circle cx="60" cy="60" r="5" fill="#e2e8f0" stroke="#0f172a" strokeWidth="2" />
      <rect x="38" y="68" width="44" height="14" rx="3" fill="#052e16" stroke="#166534" />
      <text x="60" y="79" textAnchor="middle" fontFamily="ui-monospace, monospace" fontSize="11" fontWeight="700" fill="#4ade80">
        {value === null ? '--.-' : v.toFixed(1)}
      </text>
    </svg>
  );
}
