import { useId, type JSX } from 'react';
import { ITEM_MAP } from '../game/data';
import type { Bag, LotItem, Sticker } from '../game/types';
import { ItemShape } from './ItemArt';

interface Props {
  bag: Bag;
  xray?: number; // 0 = off, 1..3 wand level
  items?: LotItem[];
  dogSpots?: boolean;
  className?: string;
}

function bodyPath(type: Bag['type']): string {
  switch (type) {
    case 'carry':
      return 'M88 50 H212 Q230 50 230 68 V197 Q230 215 212 215 H88 Q70 215 70 197 V68 Q70 50 88 50 Z';
    case 'hardshell':
      return 'M84 45 H216 Q240 45 240 69 V191 Q240 215 216 215 H84 Q60 215 60 191 V69 Q60 45 84 45 Z';
    case 'duffel':
      return 'M90 90 H210 Q270 90 270 150 Q270 210 210 210 H90 Q30 210 30 150 Q30 90 90 90 Z';
    case 'trunk':
      return 'M46 60 H254 Q260 60 260 66 V204 Q260 210 254 210 H46 Q40 210 40 204 V66 Q40 60 46 60 Z';
    case 'backpack':
      return 'M80 215 V105 Q80 45 150 45 Q220 45 220 105 V215 Z';
    case 'designer':
      return 'M67 55 H233 Q245 55 245 67 V198 Q245 210 233 210 H67 Q55 210 55 198 V67 Q55 55 67 55 Z';
  }
}

function StickerArt({ s }: { s: Sticker }) {
  const icon: Record<Sticker['shape'], JSX.Element> = {
    plane: <path d="M-8 1 L8 -1 L10 0 L8 1 L-8 -1 M-1 -1 L-4 -8 L-1 -8 L3 -1 M-1 1 L-4 8 L-1 8 L3 1 M-8 0 L-10 -4 L-8 -4 L-6 0" fill="#fff" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />,
    palm: <g fill="#fff"><rect x="-1" y="-2" width="2" height="10" /><path d="M0 -3 Q-8 -8 -9 -2 Q-5 -6 0 -3 Q8 -8 9 -2 Q5 -6 0 -3 Q-2 -10 2 -10 Q1 -6 0 -3" /></g>,
    star: <path d="M0 -9 L2.6 -3 L9 -2.8 L4 1.4 L5.6 8 L0 4.4 L-5.6 8 L-4 1.4 L-9 -2.8 L-2.6 -3 Z" fill="#fff" />,
    globe: <g fill="none" stroke="#fff" strokeWidth="1.6"><circle r="8" /><ellipse rx="3.5" ry="8" /><path d="M-8 0 H8 M-7 -4 H7 M-7 4 H7" /></g>,
    mountain: <path d="M-9 6 L-3 -5 L1 1 L4 -3 L9 6 Z" fill="#fff" />,
    heart: <path d="M0 7 L-7 0 A4 4 0 0 1 0 -5 A4 4 0 0 1 7 0 Z" fill="#fff" />,
  };
  return (
    <g transform={`translate(${s.x} ${s.y}) rotate(${s.rot})`}>
      <circle r="15" fill={s.color} stroke="#fff" strokeWidth="2.5" />
      <circle r="11.5" fill="none" stroke="#fff" strokeWidth="0.8" strokeDasharray="2 2" opacity="0.7" />
      {icon[s.shape]}
    </g>
  );
}

function Tag({ tag, x, y }: { tag: Bag['tag']; x: number; y: number }) {
  const fill = tag === 'first' ? '#fbbf24' : tag === 'biz' ? '#3b82f6' : '#f1f5f9';
  const stripe = tag === 'first' ? '#92400e' : tag === 'biz' ? '#1e3a8a' : '#94a3b8';
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="tag-swing">
      <path d="M0 0 Q6 14 4 26" fill="none" stroke="#0f172a" strokeWidth="2" />
      <g transform="translate(4 26) rotate(12)">
        <rect x="-12" y="0" width="24" height="38" rx="4" fill={fill} stroke="#0f172a" strokeWidth="2" />
        <circle cx="0" cy="6" r="2.5" fill="#0f172a" />
        <rect x="-8" y="13" width="16" height="4" rx="1" fill={stripe} />
        {tag === 'first' ? (
          <path d="M0 21 L2 26 L7 26 L3 29 L5 34 L0 31 L-5 34 L-3 29 L-7 26 L-2 26 Z" fill="#fff" />
        ) : tag === 'biz' ? (
          <path d="M-6 26 h12 M-6 31 h8" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
        ) : (
          <path d="M-6 26 h12 M-6 31 h12" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" />
        )}
      </g>
      </g>
    </g>
  );
}

function Fragile({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(-8)`}>
      <rect x="-20" y="-14" width="40" height="28" rx="2" fill="#dc2626" stroke="#fff" strokeWidth="2" />
      <path d="M-6 -9 H6 L4 1 Q0 5 -4 1 Z" fill="#fff" />
      <path d="M0 4 V9 M-5 10 H5" stroke="#fff" strokeWidth="2" />
      <path d="M-1 -9 L1 -4 L-1 -1" stroke="#dc2626" strokeWidth="1.5" fill="none" />
    </g>
  );
}

function Ribbon({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0 L-10 -7 L-10 7 Z M0 0 L10 -7 L10 7 Z" fill={color} stroke="#0f172a" strokeWidth="1.5" />
      <path d="M-2 2 L-6 16 M2 2 L6 16" stroke={color} strokeWidth="3" strokeLinecap="round" />
      <circle r="3" fill={color} stroke="#0f172a" strokeWidth="1.5" />
    </g>
  );
}

const INNER: Record<Bag['type'], [number, number, number, number]> = {
  carry: [70, 230, 55, 212],
  hardshell: [60, 240, 50, 212],
  duffel: [45, 255, 95, 205],
  trunk: [42, 258, 102, 208],
  backpack: [86, 214, 72, 212],
  designer: [56, 244, 88, 208],
};

/** Map generator slot coords (x 77..228, y 89..171) into this bag's interior */
function place(type: Bag['type'], it: LotItem): { x: number; y: number; s: number } {
  const [x0, x1, y0, y1] = INNER[type];
  const s = Math.min(0.72, (x1 - x0) / 250, (y1 - y0) / 150);
  const pad = 32 * s + 4;
  const x = x0 + pad + ((it.x - 77) / 151) * (x1 - x0 - pad * 2);
  const y = y0 + pad + ((it.y - 89) / 82) * (y1 - y0 - pad * 2);
  return { x, y, s };
}

export function SuitcaseArt({ bag, xray = 0, items = [], dogSpots = false, className = '' }: Props) {
  const uid = useId().replace(/:/g, '');
  const body = bodyPath(bag.type);
  const c = bag.color;
  const a = bag.accent;
  const dark = 'rgba(0,0,0,0.28)';
  const light = 'rgba(255,255,255,0.18)';
  let handleAnchor: [number, number] = [150, 45];

  const parts: JSX.Element[] = [];
  switch (bag.type) {
    case 'carry':
      handleAnchor = [190, 12];
      parts.push(
        <g key="h">
          <rect x="128" y="14" width="6" height="38" fill="#9ca3af" stroke="#1f2937" strokeWidth="2" />
          <rect x="166" y="14" width="6" height="38" fill="#9ca3af" stroke="#1f2937" strokeWidth="2" />
          <rect x="118" y="6" width="64" height="14" rx="7" fill="#1f2937" />
        </g>,
        <g key="w">
          {[95, 205].map((x) => (
            <g key={x}>
              <rect x={x - 8} y="210" width="16" height="10" fill="#1f2937" />
              <circle cx={x} cy="224" r="10" fill="#111827" />
              <circle cx={x} cy="224" r="4" fill="#6b7280" />
            </g>
          ))}
        </g>,
      );
      break;
    case 'hardshell':
      handleAnchor = [172, 30];
      parts.push(
        <path key="h" d="M120 46 V34 Q120 26 128 26 H172 Q180 26 180 34 V46" fill="none" stroke="#1f2937" strokeWidth="8" strokeLinecap="round" />,
        <g key="w">
          {[78, 110, 190, 222].map((x) => (
            <circle key={x} cx={x} cy="222" r="8" fill="#111827" />
          ))}
        </g>,
      );
      break;
    case 'duffel':
      handleAnchor = [190, 60];
      parts.push(
        <path key="s" d="M40 120 Q150 10 260 120" fill="none" stroke="#1f2937" strokeWidth="6" />,
        <path key="h1" d="M115 92 Q115 55 150 55 Q185 55 185 92" fill="none" stroke={a} strokeWidth="9" strokeLinecap="round" />,
        <path key="h2" d="M115 92 Q115 55 150 55 Q185 55 185 92" fill="none" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" opacity="0.5" />,
      );
      break;
    case 'trunk':
      handleAnchor = [150, 48];
      parts.push(<path key="h" d="M125 60 V48 H175 V60" fill="none" stroke="#3b2416" strokeWidth="7" strokeLinejoin="round" />);
      break;
    case 'backpack':
      handleAnchor = [150, 30];
      parts.push(
        <path key="h" d="M132 50 Q132 26 150 26 Q168 26 168 50" fill="none" stroke="#1f2937" strokeWidth="6" />,
        <path key="st1" d="M86 80 Q64 140 82 210" fill="none" stroke="#1f2937" strokeWidth="9" strokeLinecap="round" opacity="0.6" />,
        <path key="st2" d="M214 80 Q236 140 218 210" fill="none" stroke="#1f2937" strokeWidth="9" strokeLinecap="round" opacity="0.6" />,
      );
      break;
    case 'designer':
      handleAnchor = [180, 30];
      parts.push(
        <path key="h" d="M118 56 V40 Q118 30 128 30 H172 Q182 30 182 40 V56" fill="none" stroke="#3b1d0b" strokeWidth="8" strokeLinecap="round" />,
        <circle key="r1" cx="118" cy="56" r="5" fill="#d4af37" stroke="#3b1d0b" strokeWidth="1.5" />,
        <circle key="r2" cx="182" cy="56" r="5" fill="#d4af37" stroke="#3b1d0b" strokeWidth="1.5" />,
      );
      break;
  }

  // surface details drawn on top of body, clipped
  const details: JSX.Element[] = [];
  switch (bag.type) {
    case 'carry':
      [110, 150, 190].forEach((x) => details.push(<rect key={x} x={x - 3} y="50" width="6" height="165" fill={dark} />));
      details.push(<rect key="z" x="70" y="78" width="160" height="5" fill={a} />);
      break;
    case 'hardshell':
      [90, 130, 170].forEach((y) => details.push(<path key={y} d={`M60 ${y} H240`} stroke={dark} strokeWidth="5" />));
      [90, 130, 170].forEach((y) => details.push(<path key={`l${y}`} d={`M60 ${y + 5} H240`} stroke={light} strokeWidth="2" />));
      details.push(<rect key="lk" x="140" y="56" width="20" height="14" rx="3" fill={a} stroke="#1f2937" strokeWidth="2" />);
      break;
    case 'duffel':
      details.push(<path key="z" d="M60 105 Q150 95 240 105" stroke="#1f2937" strokeWidth="4" strokeDasharray="4 3" fill="none" />);
      details.push(<circle key="e1" cx="45" cy="150" r="30" fill={a} opacity="0.85" />);
      details.push(<circle key="e2" cx="255" cy="150" r="30" fill={a} opacity="0.85" />);
      details.push(<rect key="p" x="110" y="150" width="80" height="40" rx="10" fill={dark} />);
      break;
    case 'trunk':
      for (let x = 50; x < 260; x += 22) details.push(<rect key={x} x={x} y="60" width="2" height="150" fill={dark} />);
      details.push(<rect key="lid" x="40" y="94" width="220" height="8" fill="#3b2416" />);
      details.push(<rect key="s1" x="85" y="60" width="16" height="150" fill="#3b2416" />);
      details.push(<rect key="s2" x="199" y="60" width="16" height="150" fill="#3b2416" />);
      break;
    case 'backpack':
      details.push(<rect key="p" x="102" y="135" width="96" height="62" rx="16" fill={a} stroke="#1f2937" strokeWidth="2.5" />);
      details.push(<path key="z1" d="M110 150 H190" stroke="#1f2937" strokeWidth="2.5" strokeDasharray="4 3" />);
      details.push(<path key="z2" d="M95 95 Q150 70 205 95" stroke="#1f2937" strokeWidth="2.5" strokeDasharray="4 3" fill="none" />);
      break;
    case 'designer':
      details.push(<rect key="pat" x="55" y="55" width="190" height="155" fill={`url(#mono-${uid})`} />);
      details.push(<rect key="t1" x="55" y="80" width="190" height="6" fill="#3b1d0b" />);
      details.push(<rect key="t2" x="55" y="180" width="190" height="6" fill="#3b1d0b" />);
      details.push(<rect key="lk" x="138" y="74" width="24" height="18" rx="3" fill="#d4af37" stroke="#3b1d0b" strokeWidth="2" />);
      break;
  }

  const visibleItems = xray === 1 ? items.filter((_, i) => i % 2 === 0) : items;
  const blur = xray === 1 ? 2.6 : xray === 2 ? 0.9 : 0;

  return (
    <svg viewBox="0 0 300 240" className={className} overflow="visible">
      <defs>
        <clipPath id={`clip-${uid}`}>
          <path d={body} />
        </clipPath>
        <linearGradient id={`shade-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.3" />
        </linearGradient>
        <pattern id={`mono-${uid}`} width="22" height="22" patternUnits="userSpaceOnUse">
          <path d="M11 3 L14 11 L11 19 L8 11 Z" fill={a} opacity="0.55" />
          <circle cx="0" cy="0" r="2" fill={a} opacity="0.5" />
          <circle cx="22" cy="22" r="2" fill={a} opacity="0.5" />
        </pattern>
        <filter id={`xr-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
          <feColorMatrix type="matrix" values="0 0 0 0 0.35  0.25 0.25 0.25 0 0.55  0.2 0.2 0.2 0 0.8  0 0 0 0.95 0" />
          <feGaussianBlur stdDeviation={blur} />
        </filter>
        <filter id={`xg-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
          <feColorMatrix type="matrix" values="0 0 0 0 1  0.2 0.2 0.2 0 0.7  0 0 0 0 0.15  0 0 0 0.95 0" />
          <feGaussianBlur stdDeviation={blur} />
        </filter>
        <linearGradient id={`scan-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#22d3ee" stopOpacity="0" />
          <stop offset="0.5" stopColor="#67e8f9" stopOpacity="0.9" />
          <stop offset="1" stopColor="#22d3ee" stopOpacity="0" />
        </linearGradient>
      </defs>

      <ellipse cx="150" cy="232" rx="120" ry="8" fill="#000" opacity="0.35" />
      {parts.filter((p) => p.key === 's' || p.key === 'st1' || p.key === 'st2')}
      <path d={body} fill={c} stroke="#0f172a" strokeWidth="4" />
      <g clipPath={`url(#clip-${uid})`}>
        {details}
        {bag.stickers.map((s, i) => (
          <StickerArt key={i} s={s} />
        ))}
        <path d={body} fill={`url(#shade-${uid})`} />
      </g>
      {bag.type === 'trunk' &&
        [
          [40, 60, 1, 1],
          [260, 60, -1, 1],
          [40, 210, 1, -1],
          [260, 210, -1, -1],
        ].map(([x, y, sx, sy]) => (
          <path key={`${x}${y}`} d={`M${x} ${y} h${22 * sx} v${6 * sy} h${-16 * sx} v${16 * sy} h${-6 * sx} Z`} fill={a} stroke="#1c1917" strokeWidth="1.5" />
        ))}
      {bag.type === 'trunk' && [120, 180].map((x) => <rect key={x} x={x - 7} y="90" width="14" height="16" rx="2" fill={a} stroke="#1c1917" strokeWidth="2" />)}
      {bag.type === 'designer' &&
        [
          [55, 55],
          [245, 55],
          [55, 210],
          [245, 210],
        ].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="7" fill="#d4af37" stroke="#3b1d0b" strokeWidth="2" />)}
      {parts.filter((p) => !(p.key === 's' || p.key === 'st1' || p.key === 'st2'))}
      {bag.fragile && <Fragile x={bag.type === 'duffel' ? 205 : 195} y={bag.type === 'duffel' ? 180 : 190} />}
      {bag.ribbon && <Ribbon x={handleAnchor[0] - 40} y={handleAnchor[1] + 4} color={bag.ribbon} />}
      <Tag tag={bag.tag} x={handleAnchor[0]} y={handleAnchor[1]} />

      {xray > 0 && (
        <g clipPath={`url(#clip-${uid})`} className="xray-in">
          <rect x="0" y="0" width="300" height="240" fill="#020c1b" opacity="0.94" />
          {Array.from({ length: 24 }, (_, i) => (
            <rect key={i} x="0" y={i * 10} width="300" height="1" fill="#22d3ee" opacity="0.08" />
          ))}
          <path d={body} fill="none" stroke="#22d3ee" strokeWidth="6" opacity="0.35" />
          {visibleItems.map((it) => {
            const lux = xray >= 3 && ITEM_MAP[it.kind].luxury;
            const pos = place(bag.type, it);
            return (
              <g key={it.uid} transform={`translate(${pos.x} ${pos.y}) rotate(${it.rot}) scale(${pos.s}) translate(-32 -32)`} filter={`url(#${lux ? 'xg' : 'xr'}-${uid})`}>
                <ItemShape kind={it.kind} />
              </g>
            );
          })}
          <rect x="0" y="0" width="300" height="26" fill={`url(#scan-${uid})`} className="xray-sweep" />
        </g>
      )}

      {dogSpots &&
        items
          .filter((it) => ITEM_MAP[it.kind].luxury)
          .map((it) => (
            <g key={it.uid} transform={`translate(${place(bag.type, it).x} ${place(bag.type, it).y})`}>
              <circle r="16" fill="none" stroke="#fbbf24" strokeWidth="3" className="sniff-ping" />
              <circle r="6" fill="#fbbf24" opacity="0.9" />
            </g>
          ))}
    </svg>
  );
}
