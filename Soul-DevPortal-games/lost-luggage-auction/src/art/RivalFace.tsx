import type { CSSProperties, JSX } from 'react';
import { RIVAL_MAP } from '../game/data';
import type { Mood } from '../game/types';

function Eyes({ mood }: { mood: Mood }) {
  const L = 38;
  const R = 62;
  const Y = 50;
  switch (mood) {
    case 'bored':
      return (
        <g>
          {[L, R].map((x) => (
            <g key={x}>
              <circle cx={x} cy={Y} r="5" fill="#fff" />
              <circle cx={x} cy={Y + 1.5} r="2.6" fill="#111" />
              <rect x={x - 6} y={Y - 6} width="12" height="6" fill="var(--skin)" />
              <path d={`M${x - 6} ${Y} H${x + 6}`} stroke="#111" strokeWidth="2" />
            </g>
          ))}
        </g>
      );
    case 'excited':
      return (
        <g>
          {[L, R].map((x) => (
            <g key={x}>
              <circle cx={x} cy={Y} r="7" fill="#fff" stroke="#111" strokeWidth="1.5" />
              <circle cx={x} cy={Y} r="4" fill="#111" />
              <circle cx={x + 1.5} cy={Y - 1.5} r="1.6" fill="#fff" />
            </g>
          ))}
        </g>
      );
    case 'fold':
      return (
        <g fill="none" stroke="#111" strokeWidth="2.5" strokeLinecap="round">
          <path d={`M${L - 5} ${Y - 3} L${L + 5} ${Y + 3} M${L + 5} ${Y - 3} L${L - 5} ${Y + 3}`} />
          <path d={`M${R - 5} ${Y - 3} L${R + 5} ${Y + 3} M${R + 5} ${Y - 3} L${R - 5} ${Y + 3}`} />
        </g>
      );
    case 'win':
      return (
        <g fill="none" stroke="#111" strokeWidth="2.5" strokeLinecap="round">
          <path d={`M${L - 5} ${Y + 1} Q${L} ${Y - 4} ${L + 5} ${Y + 1}`} />
          <path d={`M${R - 5} ${Y + 1} Q${R} ${Y - 4} ${R + 5} ${Y + 1}`} />
        </g>
      );
    case 'thinking':
      return (
        <g>
          {[L, R].map((x) => (
            <g key={x}>
              <circle cx={x} cy={Y} r="5" fill="#fff" />
              <circle cx={x + 2} cy={Y - 2} r="2.6" fill="#111" />
            </g>
          ))}
        </g>
      );
    default:
      return (
        <g>
          {[L, R].map((x) => (
            <g key={x}>
              <circle cx={x} cy={Y} r="5.5" fill="#fff" />
              <circle cx={x} cy={Y} r="3" fill="#111" />
            </g>
          ))}
        </g>
      );
  }
}

function Brows({ mood }: { mood: Mood }) {
  const p: Record<Mood, [string, string]> = {
    thinking: ['M31 41 L45 39', 'M55 38 L69 40'],
    bored: ['M31 43 L45 43', 'M55 43 L69 43'],
    neutral: ['M31 41 L45 41', 'M55 41 L69 41'],
    interested: ['M31 39 Q38 35 45 38', 'M55 38 Q62 35 69 39'],
    excited: ['M31 36 Q38 31 45 35', 'M55 35 Q62 31 69 36'],
    sweat: ['M31 38 L45 42', 'M55 42 L69 38'],
    fold: ['M31 42 L45 40', 'M55 40 L69 42'],
    win: ['M31 41 L45 41', 'M55 37 Q62 33 69 37'],
  };
  return (
    <g stroke="var(--hair)" strokeWidth="3.2" strokeLinecap="round" fill="none">
      <path d={p[mood][0]} />
      <path d={p[mood][1]} />
    </g>
  );
}

function Mouth({ mood }: { mood: Mood }) {
  switch (mood) {
    case 'excited':
      return (
        <g>
          <path d="M38 68 Q50 84 62 68 Z" fill="#7f1d1d" stroke="#111" strokeWidth="2" strokeLinejoin="round" />
          <path d="M42 70 H58" stroke="#fff" strokeWidth="3" />
        </g>
      );
    case 'interested':
      return <path d="M40 69 Q50 77 60 69" fill="none" stroke="#111" strokeWidth="2.5" strokeLinecap="round" />;
    case 'bored':
      return <ellipse cx="52" cy="71" rx="5" ry="3" fill="#7f1d1d" stroke="#111" strokeWidth="1.5" />;
    case 'sweat':
      return <path d="M40 72 Q44 68 48 72 Q52 76 56 72 Q58 70 60 72" fill="none" stroke="#111" strokeWidth="2.5" strokeLinecap="round" />;
    case 'fold':
      return <path d="M40 75 Q50 66 60 75" fill="none" stroke="#111" strokeWidth="2.5" strokeLinecap="round" />;
    case 'win':
      return <path d="M42 70 Q54 76 62 66" fill="none" stroke="#111" strokeWidth="2.5" strokeLinecap="round" />;
    case 'thinking':
      return <path d="M44 72 H56" stroke="#111" strokeWidth="2.5" strokeLinecap="round" />;
    default:
      return <path d="M42 71 H58" stroke="#111" strokeWidth="2.5" strokeLinecap="round" />;
  }
}

const HAIR: Record<string, { back?: JSX.Element; front: JSX.Element; extra?: JSX.Element }> = {
  mae: {
    back: <circle cx="50" cy="16" r="12" fill="var(--hair)" stroke="#111" strokeWidth="2" />,
    front: <path d="M22 50 Q20 22 50 20 Q80 22 78 50 Q72 34 50 32 Q28 34 22 50 Z" fill="var(--hair)" stroke="#111" strokeWidth="2" />,
    extra: (
      <g fill="none" stroke="#7c3aed" strokeWidth="2.5">
        <circle cx="38" cy="50" r="9" />
        <circle cx="62" cy="50" r="9" />
        <path d="M47 50 H53" />
      </g>
    ),
  },
  tony: {
    front: (
      <g>
        <path d="M20 42 Q22 18 50 16 Q78 18 80 42 Z" fill="#57534e" stroke="#111" strokeWidth="2" />
        <path d="M18 42 H88 Q86 36 78 36 H22 Z" fill="#44403c" stroke="#111" strokeWidth="2" />
      </g>
    ),
    extra: <path d="M36 63 Q43 58 50 62 Q57 58 64 63 Q57 68 50 65 Q43 68 36 63 Z" fill="var(--hair)" stroke="#111" strokeWidth="1.5" />,
  },
  quill: {
    front: (
      <g fill="var(--hair)" stroke="#111" strokeWidth="2">
        <path d="M20 54 Q18 36 26 32 Q26 44 30 52 Z" />
        <path d="M80 54 Q82 36 74 32 Q74 44 70 52 Z" />
      </g>
    ),
    extra: (
      <g>
        <circle cx="62" cy="50" r="9" fill="none" stroke="#d4af37" strokeWidth="2.5" />
        <path d="M70 54 Q76 70 72 84" fill="none" stroke="#d4af37" strokeWidth="1.5" />
        <path d="M44 82 Q50 90 56 82 L50 96 Z" fill="#7f1d1d" stroke="#111" strokeWidth="1.5" />
      </g>
    ),
  },
  chip: {
    front: (
      <g>
        <path d="M22 40 Q24 16 52 16 Q78 18 78 40 Z" fill="#16a34a" stroke="#111" strokeWidth="2" />
        <path d="M22 38 Q10 38 8 44 Q18 46 26 42 Z" fill="#15803d" stroke="#111" strokeWidth="2" />
        <circle cx="52" cy="16" r="3" fill="#15803d" stroke="#111" strokeWidth="1.5" />
      </g>
    ),
    extra: (
      <g>
        <path d="M18 54 Q16 30 50 26 Q84 30 82 54" fill="none" stroke="#1f2937" strokeWidth="3" />
        <rect x="12" y="48" width="10" height="16" rx="4" fill="#f43f5e" stroke="#111" strokeWidth="1.5" />
        <rect x="78" y="48" width="10" height="16" rx="4" fill="#f43f5e" stroke="#111" strokeWidth="1.5" />
      </g>
    ),
  },
  rosa: {
    back: <path d="M16 60 Q8 30 30 16 Q50 6 70 16 Q92 30 84 60 Q90 80 76 84 L24 84 Q10 80 16 60 Z" fill="var(--hair)" stroke="#111" strokeWidth="2" />,
    front: (
      <g fill="var(--hair)" stroke="#111" strokeWidth="2">
        <circle cx="30" cy="28" r="9" />
        <circle cx="44" cy="22" r="10" />
        <circle cx="58" cy="22" r="10" />
        <circle cx="71" cy="29" r="9" />
      </g>
    ),
    extra: (
      <g>
        <circle cx="25" cy="64" r="3" fill="#fbbf24" stroke="#111" strokeWidth="1" />
        <circle cx="75" cy="64" r="3" fill="#fbbf24" stroke="#111" strokeWidth="1" />
      </g>
    ),
  },
};

export function RivalFace({ id, mood, size = 80, className = '' }: { id: string; mood: Mood; size?: number; className?: string }) {
  const r = RIVAL_MAP[id];
  const h = HAIR[id];
  const style = { '--skin': r.skin, '--hair': r.hair } as CSSProperties;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} style={style} className={className}>
      <path d="M14 100 Q14 82 50 80 Q86 82 86 100 Z" fill={r.shirt} stroke="#111" strokeWidth="2" />
      {h.back}
      <ellipse cx="50" cy="54" rx="29" ry="31" fill="var(--skin)" stroke="#111" strokeWidth="2.5" />
      <ellipse cx="21" cy="56" rx="4" ry="6" fill="var(--skin)" stroke="#111" strokeWidth="2" />
      <ellipse cx="79" cy="56" rx="4" ry="6" fill="var(--skin)" stroke="#111" strokeWidth="2" />
      {(mood === 'excited' || mood === 'win') && (
        <g fill="#f43f5e" opacity="0.35">
          <ellipse cx="31" cy="62" rx="6" ry="3.5" />
          <ellipse cx="69" cy="62" rx="6" ry="3.5" />
        </g>
      )}
      <Eyes mood={mood} />
      <Brows mood={mood} />
      <path d="M50 54 Q47 62 51 63" fill="none" stroke="#111" strokeWidth="1.8" strokeLinecap="round" opacity="0.6" />
      <Mouth mood={mood} />
      {h.front}
      {h.extra}
      {mood === 'sweat' && <path d="M76 34 Q80 42 76 46 Q72 42 76 34 Z" fill="#7dd3fc" stroke="#0369a1" strokeWidth="1.5" className="sweat-drop" />}
    </svg>
  );
}
