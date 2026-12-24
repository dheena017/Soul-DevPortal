import React, { useEffect, useRef, useState } from 'react';
import { type AvatarPose, REST_POSE, settle } from './overlays/avatarPhysics';

export type AvatarState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'acting'
  | 'confirm'
  | 'success'
  | 'error'
  | 'love'
  | 'sleepy'
  | 'surprised'
  | 'wave';

export type DesktopActionKind =
  | ''
  | 'move'
  | 'click'
  | 'double_click'
  | 'right_click'
  | 'drag'
  | 'scroll'
  | 'type'
  | 'key'
  | 'observe'
  | 'open'
  | 'focus'
  | 'wait';

export const AVATAR_NAME = 'Soul';

export const STATE_META: Record<AvatarState, { label: string; color: string; glow: string }> = {
  idle: { label: 'Ready', color: '#e4e4e7', glow: 'rgba(255, 255, 255, 0.2)' },
  listening: { label: 'Listening', color: '#6ee7b7', glow: 'rgba(52, 211, 153, 0.34)' },
  thinking: { label: 'Thinking', color: '#c4b5fd', glow: 'rgba(167, 139, 250, 0.34)' },
  acting: { label: 'Working', color: '#7dd3fc', glow: 'rgba(56, 189, 248, 0.34)' },
  confirm: { label: 'Confirm needed', color: '#fde047', glow: 'rgba(251, 191, 36, 0.34)' },
  success: { label: 'Done', color: '#86efac', glow: 'rgba(16, 185, 129, 0.34)' },
  error: { label: 'Error', color: '#fda4af', glow: 'rgba(251, 113, 133, 0.34)' },
  love: { label: 'Vibing', color: '#f9a8d4', glow: 'rgba(244, 114, 182, 0.36)' },
  sleepy: { label: 'Sleepy', color: '#94a3b8', glow: 'rgba(148, 163, 184, 0.2)' },
  surprised: { label: 'Whoa!', color: '#fcd34d', glow: 'rgba(252, 211, 77, 0.34)' },
  wave: { label: 'Hi!', color: '#e4e4e7', glow: 'rgba(255, 255, 255, 0.24)' },
};

interface SoulBotAvatarProps {
  state: AvatarState;
  size?: number;
  tiltX?: number;
  action?: DesktopActionKind;
  controlling?: boolean;
  onClick?: () => void;
  title?: string;
  decorative?: boolean;
  dragging?: boolean;
  mode?: 'full' | 'head';
  pose?: AvatarPose;
  facing?: 1 | -1;
  musicPlaying?: boolean;
  beatEnergy?: number;
  typingKey?: string;
  zeroGravity?: boolean;
}

/**
 * Studio-grade articulated obsidian cat-ear AI robot companion.
 * - Multi-stop glossy shell + cool bottom rim bounce light + metallic joint rings
 * - Living chest reactor core (with spinning arc ring & live audio equalizer bars)
 * - True 3D horizontal orbiting dizzy stars (never clips ears or forehead!)
 * - Expressive cheek blush, spiral dazed eyes, sweat drop, floating hearts & notes
 * - Rich props: holographic keyboard, floating cursor ping, steaming coffee mug,
 *   zen meditation halo ring, bouncing ball, impact dust rings, and jet-boot thrusters!
 */
export function SoulBotAvatar({
  state,
  size = 112,
  tiltX = 0,
  action = '',
  controlling = false,
  onClick,
  title,
  decorative = false,
  mode = 'full',
  pose,
  facing = 1,
  musicPlaying = false,
  beatEnergy = 0,
  typingKey = '',
  zeroGravity = false,
}: SoulBotAvatarProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [blink, setBlink] = useState(false);
  const [look, setLook] = useState({ x: 0, y: 0 });
  const uid = useRef(`sb-${Math.random().toString(36).slice(2, 8)}`).current;

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || state === 'sleepy') {
      setLook({ x: 0, y: 0 });
      return;
    }
    const onMove = (e: PointerEvent) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const nx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (window.innerWidth * 0.45)));
      const ny = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (window.innerHeight * 0.45)));
      setLook({ x: nx, y: ny });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [state]);

  useEffect(() => {
    let timer = 0;
    const schedule = () => {
      timer = window.setTimeout(() => {
        if (!document.hidden && (state === 'idle' || state === 'love')) {
          setBlink(true);
          window.setTimeout(() => setBlink(false), 120);
        }
        schedule();
      }, 3200 + Math.random() * 2400);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [state]);

  const meta = STATE_META[state];
  const led = meta.color;
  const activePose: AvatarPose = pose ?? {
    ...REST_POSE,
    ...(state === 'wave' ? { arm: [118, -18] as [number, number], elbow: [28, -8] as [number, number], head: 5 } : {}),
    ...(state === 'thinking' ? { arm: [46, -18] as [number, number], elbow: [86, -12] as [number, number], head: -5, prop: 'dots' as const } : {}),
    ...(state === 'acting' && (action === 'type' || action === 'key' || typingKey)
      ? { arm: [-24, 24] as [number, number], elbow: [-48, 48] as [number, number], lean: 4, head: 5, prop: 'keys' as const }
      : {}),
    ...(state === 'acting' && (action === 'click' || action === 'scroll' || action === 'move' || action === 'drag')
      ? { front: false, arm: [72, -12] as [number, number], elbow: [18, 12] as [number, number], prop: 'ping' as const, mouse: true }
      : {}),
    ...(state === 'success' ? { arm: [52, -22] as [number, number], elbow: [68, -10] as [number, number], thumb: true } : {}),
    ...(musicPlaying ? { prop: 'notes' as const } : {}),
  };

  const isDazed = activePose.prop === 'stars';
  const showBlush = state === 'love' || state === 'success' || state === 'wave' || musicPlaying;
  const showSweat = state === 'surprised' || state === 'confirm';
  const faceX = state === 'thinking' ? 4.5 : state === 'sleepy' ? 0 : look.x * 4;
  const faceY = state === 'thinking' ? -2.5 : state === 'sleepy' ? 2.5 : look.y * 2.5;
  const headTilt = tiltX !== 0 ? Math.max(-18, Math.min(18, tiltX)) : activePose.head;

  const renderLeg = (side: 0 | 1, hipX: number, hipY: number) => {
    const isBack = !activePose.front && side === 1;
    const isJet = Boolean(activePose.jets) || zeroGravity;

    const upperRot = activePose.front
      ? (side === 0 ? Math.max(-14, Math.min(38, activePose.hip[0] * 0.5)) : Math.max(-38, Math.min(14, activePose.hip[1] * 0.5)))
      : -activePose.hip[side];
    const kneeRot = activePose.front
      ? (side === 0 ? Math.max(-12, Math.min(16, activePose.knee[0] * 0.22)) : Math.max(-16, Math.min(12, activePose.knee[1] * 0.22)))
      : activePose.knee[side];

    return (
      <g
        key={`leg-${side}`}
        transform={`translate(${hipX}, ${hipY}) rotate(${upperRot})`}
        opacity={isBack ? 0.76 : 1}
      >
        <circle cx="0" cy="0" r="8.5" fill="#171923" stroke="rgba(255,255,255,0.24)" strokeWidth="1.2" />
        <rect x="-9.5" y="-2" width="19" height="29" rx="9.5" fill={`url(#${uid}-shell)`} stroke="rgba(255,255,255,0.24)" strokeWidth="1.3" />
        <rect x="-5" y="3" width="5" height="15" rx="2.5" fill="#ffffff" opacity="0.14" />
        <g transform={`translate(0, 22) rotate(${kneeRot})`}>
          <circle cx="0" cy="0" r="5.6" fill="#101218" stroke={led} strokeOpacity="0.35" strokeWidth="1.2" />
          <rect x="-8.5" y="-2" width="17" height="26" rx="8.5" fill={`url(#${uid}-shell)`} stroke="rgba(255,255,255,0.24)" strokeWidth="1.3" />
          <path
            d={activePose.front
              ? 'M -11.5 19 C -11.5 13, 11.5 13, 11.5 19 L 13.5 30 C 13.5 34.5, -13.5 34.5, -13.5 30 Z'
              : 'M -11 19 C -11 13, 14 13, 18 21 L 20.5 29 C 20.5 34.5, -13 34.5, -13 29 Z'}
            fill={`url(#${uid}-shell)`}
            stroke={isJet || controlling ? led : 'rgba(255,255,255,0.3)'}
            strokeWidth="1.5"
          />
          <path
            d={activePose.front ? 'M -7 17 Q 0 14 7 17' : 'M -6 17 Q 4 14 12 19'}
            stroke="#ffffff"
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.24"
            fill="none"
          />
          <rect
            x={activePose.front ? -9 : -8}
            y="29"
            width={activePose.front ? 18 : 24}
            height="3.2"
            rx="1.6"
            fill={led}
            opacity={isJet ? 0.98 : 0.72}
          />
          {isJet && (
            <g className="sb-anim" style={{ transformOrigin: '0px 33px', animation: 'sbJet 0.14s ease-in-out infinite alternate' }}>
              <path d="M -7 33 Q 0 58 7 33 Z" fill={zeroGravity ? '#c4b5fd' : led} opacity="0.72" />
              <path d="M -3.5 33 Q 0 48 3.5 33 Z" fill="#ffffff" opacity="0.92" />
            </g>
          )}
        </g>
      </g>
    );
  };

  const renderArm = (side: 0 | 1, shX: number, shY: number) => {
    const isFront = activePose.front;
    const isBack = !isFront && side === 1;
    const upperRot = isFront
      ? (side === 0 ? activePose.arm[0] : activePose.arm[1])
      : -activePose.arm[side];
    const foreRot = isFront
      ? (side === 0 ? activePose.elbow[0] : activePose.elbow[1])
      : -activePose.elbow[side];
    const showThumb = activePose.thumb && side === 0;

    return (
      <g
        key={`arm-${side}`}
        transform={`translate(${shX}, ${shY}) rotate(${upperRot})`}
        opacity={isBack ? 0.78 : 1}
      >
        <circle cx="0" cy="0" r="9.6" fill={`url(#${uid}-shell)`} stroke="rgba(255,255,255,0.26)" strokeWidth="1.4" />
        <circle cx="-2.2" cy="-3" r="3.2" fill="#ffffff" opacity="0.18" />
        <rect x="-7.5" y="1" width="15" height="24" rx="7.5" fill={`url(#${uid}-shell)`} stroke="rgba(255,255,255,0.24)" strokeWidth="1.3" />
        <g transform={`translate(0, 21) rotate(${foreRot})`}>
          <circle cx="0" cy="0" r="5.3" fill="#101218" stroke={led} strokeOpacity="0.35" strokeWidth="1.1" />
          <rect x="-7" y="0" width="14" height="23" rx="7" fill={`url(#${uid}-shell)`} stroke="rgba(255,255,255,0.24)" strokeWidth="1.3" />
          <rect x="-7.5" y="17" width="15" height="3.6" rx="1.8" fill={led} opacity={typingKey || controlling ? 0.98 : 0.75} />
          <g transform="translate(0, 25)">
            <ellipse cx="0" cy="4" rx="9" ry="9.2" fill={`url(#${uid}-shell)`} stroke="rgba(255,255,255,0.3)" strokeWidth="1.4" />
            <circle cx="0" cy="4" r="3.4" fill={led} opacity="0.82" />
            {showThumb && (
              <rect x="-3.5" y="-12" width="7" height="12" rx="3.5" fill={`url(#${uid}-shell)`} stroke={led} strokeWidth="1.4" />
            )}
          </g>
        </g>
      </g>
    );
  };

  const renderHead = () => (
    <g
      style={{
        transformOrigin: '130px 106px',
        transform: mode === 'head' ? `rotate(${headTilt}deg)` : `rotate(${headTilt * 0.65}deg)`,
        transition: mode === 'full' ? undefined : 'transform 0.2s ease-out',
      }}
    >
      {/* Cat ears with subtle outer specular rim */}
      <path d="M 76 58 C 72 28, 86 14, 102 32 L 106 46 Z" fill={`url(#${uid}-shell)`} stroke="rgba(255,255,255,0.24)" strokeWidth="1.5" />
      <path d="M 184 58 C 188 28, 174 14, 158 32 L 154 46 Z" fill={`url(#${uid}-shell)`} stroke="rgba(255,255,255,0.24)" strokeWidth="1.5" />
      <path
        d="M 83 51 C 82 36, 89 28, 97 38 Z"
        fill={musicPlaying || state === 'listening' || state === 'love' ? led : 'rgba(255,255,255,0.14)'}
        opacity={musicPlaying ? 0.6 + 0.4 * beatEnergy : 0.5}
      />
      <path
        d="M 177 51 C 178 36, 171 28, 163 38 Z"
        fill={musicPlaying || state === 'listening' || state === 'love' ? led : 'rgba(255,255,255,0.14)'}
        opacity={musicPlaying ? 0.6 + 0.4 * beatEnergy : 0.5}
      />

      {/* Obsidian head shell + subtle bottom rim bounce */}
      <path
        d="M 130 34 C 188 34, 212 62, 212 108 C 212 158, 184 184, 130 184 C 76 184, 48 158, 48 108 C 48 62, 72 34, 130 34 Z"
        fill={`url(#${uid}-shell)`}
        stroke={controlling || musicPlaying ? led : 'rgba(255,255,255,0.26)'}
        strokeWidth="2"
      />
      {/* Top specular gloss */}
      <path d="M 86 48 C 110 37, 150 37, 174 48" stroke="#ffffff" strokeWidth="3.6" strokeLinecap="round" opacity="0.22" fill="none" />
      {/* Cool bottom ambient bounce light */}
      <path d="M 94 176 C 116 183, 144 183, 166 176" stroke={led} strokeWidth="2.2" strokeLinecap="round" opacity="0.28" fill="none" />

      {/* Glass LED visor */}
      <rect
        x="67"
        y="62"
        width="126"
        height="96"
        rx="34"
        ry="34"
        fill={`url(#${uid}-screen)`}
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="1.6"
      />
      <path d="M 86 78 C 102 68, 158 68, 174 78" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" opacity="0.16" fill="none" />

      {/* Sweat drop when surprised / confirming */}
      {showSweat && (
        <path
          d="M 192 66 Q 198 78 192 84 Q 186 78 192 66 Z"
          fill="#7dd3fc"
          opacity="0.9"
          className="sb-anim"
          style={{ animation: 'sbFloatNote 1.2s ease-in-out infinite' }}
        />
      )}

      {/* Headphones when playing a song */}
      {musicPlaying && (
        <g>
          <path d="M 48 104 C 46 36, 214 36, 212 104" fill="none" stroke="#2f3344" strokeWidth="11.5" strokeLinecap="round" />
          <path d="M 52 100 C 50 42, 210 42, 208 100" fill="none" stroke={led} strokeWidth="2.8" opacity={0.8 + 0.2 * beatEnergy} strokeLinecap="round" />
          <rect x="30" y="80" width="26" height="50" rx="12" fill={`url(#${uid}-shell)`} stroke={led} strokeWidth="2.2" />
          <circle cx="43" cy="105" r={6 + 3 * beatEnergy} fill={led} opacity="0.94" />
          <rect x="204" y="80" width="26" height="50" rx="12" fill={`url(#${uid}-shell)`} stroke={led} strokeWidth="2.2" />
          <circle cx="217" cy="105" r={6 + 3 * beatEnergy} fill={led} opacity="0.94" />
        </g>
      )}

      {/* Expressions */}
      <g
        filter={`url(#${uid}-glow)`}
        style={{
          transform: `translate(${faceX}px, ${faceY}px)`,
          transition: 'transform 0.16s ease-out',
        }}
      >
        <g
          mask={`url(#${uid}-scanMask)`}
          className={state === 'thinking' || state === 'acting' ? 'sb-anim' : undefined}
          style={{
            animation: state === 'thinking' || state === 'acting' ? 'sbPulse 1.5s ease-in-out infinite' : undefined,
          }}
        >
          {/* Soft glowing cheek blush */}
          {showBlush && (
            <>
              <ellipse cx="83" cy="121" rx="8" ry="4" fill="#fb7185" opacity="0.52" />
              <ellipse cx="177" cy="121" rx="8" ry="4" fill="#fb7185" opacity="0.52" />
            </>
          )}

          {/* Dazed hypnotic spiral eyes when stars are orbiting! */}
          {isDazed ? (
            <>
              <g className="sb-anim" style={{ transformOrigin: '102px 98px', animation: 'sbSpin 1.1s linear infinite' }}>
                <circle cx="102" cy="98" r="14" fill="none" stroke={led} strokeWidth="4.2" strokeDasharray="16 6" />
                <circle cx="102" cy="98" r="6" fill={led} />
              </g>
              <g className="sb-anim" style={{ transformOrigin: '158px 98px', animation: 'sbSpin 1.1s linear reverse infinite' }}>
                <circle cx="158" cy="98" r="14" fill="none" stroke={led} strokeWidth="4.2" strokeDasharray="16 6" />
                <circle cx="158" cy="98" r="6" fill={led} />
              </g>
              <path d="M 110 134 Q 120 124 130 134 Q 140 144 150 134" stroke={led} strokeWidth="6" strokeLinecap="round" fill="none" />
            </>
          ) : (
            <>
              {state === 'idle' && (
                <>
                  {blink ? (
                    <>
                      <rect x="86" y="96" width="32" height="9" rx="4.5" fill={led} />
                      <rect x="142" y="96" width="32" height="9" rx="4.5" fill={led} />
                    </>
                  ) : (
                    <>
                      <rect x="86" y="81" width="32" height="32" rx="10" fill={led} />
                      <rect x="142" y="81" width="32" height="32" rx="10" fill={led} />
                    </>
                  )}
                  <path d="M 110 124 Q 130 148 150 124 Z" fill={led} />
                </>
              )}

              {state === 'listening' && (
                <>
                  <rect x="84" y="79" width="34" height="36" rx="12" fill={led} />
                  <rect x="142" y="79" width="34" height="36" rx="12" fill={led} />
                  <rect x="108" y="128" width="6" height="12" rx="3" fill={led} className="sb-anim" style={{ transformOrigin: '111px 134px', animation: 'sbEq 0.7s ease-in-out infinite' }} />
                  <rect x="119" y="123" width="6" height="22" rx="3" fill={led} className="sb-anim" style={{ transformOrigin: '122px 134px', animation: 'sbEq 0.7s ease-in-out infinite 0.12s' }} />
                  <rect x="130" y="126" width="6" height="16" rx="3" fill={led} className="sb-anim" style={{ transformOrigin: '133px 134px', animation: 'sbEq 0.7s ease-in-out infinite 0.24s' }} />
                  <rect x="141" y="122" width="6" height="24" rx="3" fill={led} className="sb-anim" style={{ transformOrigin: '144px 134px', animation: 'sbEq 0.7s ease-in-out infinite 0.12s' }} />
                  <rect x="152" y="129" width="6" height="10" rx="3" fill={led} className="sb-anim" style={{ transformOrigin: '155px 134px', animation: 'sbEq 0.7s ease-in-out infinite' }} />
                </>
              )}

              {state === 'thinking' && (
                <>
                  <rect x="88" y="88" width="28" height="22" rx="8" fill={led} />
                  <rect x="144" y="84" width="28" height="26" rx="8" fill={led} />
                  <circle cx="114" cy="133" r="5" fill={led} />
                  <circle cx="130" cy="133" r="5" fill={led} />
                  <circle cx="146" cy="133" r="5" fill={led} />
                </>
              )}

              {state === 'acting' && (
                <>
                  <rect x="85" y="82" width="32" height="28" rx="9" fill={led} />
                  <rect x="143" y="82" width="32" height="28" rx="9" fill={led} />
                  <path d="M 106 122 Q 130 152 154 122 Z" fill={led} />
                </>
              )}

              {state === 'confirm' && (
                <>
                  <rect x="85" y="79" width="33" height="35" rx="11" fill={led} />
                  <rect x="143" y="86" width="30" height="20" rx="8" fill={led} />
                  <ellipse cx="130" cy="132" rx="9" ry="10" fill={led} />
                </>
              )}

              {state === 'success' && (
                <>
                  <path d="M 86 108 Q 102 78 118 108" stroke={led} strokeWidth="10" strokeLinecap="round" fill="none" />
                  <path d="M 142 108 Q 158 78 174 108" stroke={led} strokeWidth="10" strokeLinecap="round" fill="none" />
                  <path d="M 104 122 Q 130 152 156 122 Z" fill={led} />
                </>
              )}

              {state === 'error' && (
                <>
                  <path d="M 88 84 L 116 112 M 116 84 L 88 112" stroke={led} strokeWidth="8.5" strokeLinecap="round" />
                  <path d="M 144 84 L 172 112 M 172 84 L 144 112" stroke={led} strokeWidth="8.5" strokeLinecap="round" />
                  <path d="M 108 140 Q 130 120 152 140" stroke={led} strokeWidth="8" strokeLinecap="round" fill="none" />
                </>
              )}

              {state === 'love' && (
                <>
                  <path d="M 102 108 C 86 94, 86 78, 96 78 C 100 78, 102 82, 102 84 C 102 82, 104 78, 108 78 C 118 78, 118 94, 102 108 Z" fill={led} />
                  <path d="M 158 108 C 142 94, 142 78, 152 78 C 156 78, 158 82, 158 84 C 158 82, 160 78, 164 78 C 174 78, 174 94, 158 108 Z" fill={led} />
                  {musicPlaying ? (
                    <>
                      <rect x="104" y={128 - 8 * beatEnergy} width="7" height={12 + 12 * beatEnergy} rx="3.5" fill={led} />
                      <rect x="116" y={123 - 10 * beatEnergy} width="7" height={18 + 16 * beatEnergy} rx="3.5" fill={led} />
                      <rect x="128" y={126 - 6 * beatEnergy} width="7" height={14 + 12 * beatEnergy} rx="3.5" fill={led} />
                      <rect x="140" y={121 - 11 * beatEnergy} width="7" height={20 + 18 * beatEnergy} rx="3.5" fill={led} />
                      <rect x="152" y={128 - 7 * beatEnergy} width="7" height={12 + 10 * beatEnergy} rx="3.5" fill={led} />
                    </>
                  ) : (
                    <path d="M 110 124 Q 130 148 150 124 Z" fill={led} />
                  )}
                </>
              )}

              {state === 'sleepy' && (
                <>
                  <rect x="86" y="102" width="32" height="7" rx="3.5" fill={led} />
                  <rect x="142" y="102" width="32" height="7" rx="3.5" fill={led} />
                  <rect x="118" y="130" width="24" height="6" rx="3" fill={led} />
                </>
              )}

              {state === 'surprised' && (
                <>
                  <circle cx="102" cy="96" r="16" fill={led} />
                  <circle cx="158" cy="96" r="16" fill={led} />
                  <ellipse cx="130" cy="133" rx="10" ry="12" fill={led} />
                </>
              )}

              {state === 'wave' && (
                <>
                  <rect x="86" y="81" width="32" height="32" rx="10" fill={led} />
                  <rect x="142" y="95" width="32" height="9" rx="4.5" fill={led} />
                  <path d="M 106 122 Q 130 150 154 122 Z" fill={led} />
                </>
              )}
            </>
          )}
        </g>
      </g>
    </g>
  );

  // Rich action props rendered cleanly around the robot
  const renderProps = () => {
    const p = activePose.prop;
    return (
      <>
        {p === 'keys' && (
          <g transform="translate(130, 214)">
            <rect x="-50" y="-10" width="100" height="25" rx="7" fill="#0d0f16" stroke={led} strokeWidth="1.8" opacity="0.98" />
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <rect
                key={`k1-${i}`}
                x={-42 + i * 12.2}
                y={-4 + ((i + typingKey.length) % 3 === 0 ? 1.8 : 0)}
                width="9.5"
                height="6"
                rx="1.6"
                fill={(i + typingKey.length) % 3 === 0 ? led : '#272a36'}
              />
            ))}
            {[0, 1, 2, 3, 4].map((i) => (
              <rect
                key={`k2-${i}`}
                x={-35 + i * 14}
                y={5.5}
                width={i === 2 ? 22 : 11}
                height="5.5"
                rx="1.6"
                fill={i === 2 && typingKey.toLowerCase().includes('space') ? led : '#1f222c'}
              />
            ))}
          </g>
        )}

        {p === 'coffee' && (
          <g transform="translate(198, 206)">
            <rect x="-10" y="-4" width="20" height="22" rx="4" fill="#232630" stroke={led} strokeWidth="1.5" />
            <path d="M 10 1 Q 18 1 18 7 Q 18 13 10 13" fill="none" stroke={led} strokeWidth="2.2" />
            <path d="M -5 -10 Q -2 -18 -6 -24" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.8" strokeLinecap="round" className="sb-anim" style={{ animation: 'sbFloatNote 1.6s ease-in-out infinite' }} />
            <path d="M 4 -10 Q 7 -19 3 -26" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1.8" strokeLinecap="round" className="sb-anim" style={{ animation: 'sbFloatNote 1.9s ease-in-out infinite 0.3s' }} />
          </g>
        )}

        {p === 'zen' && (
          <g>
            <ellipse cx="130" cy="274" rx="58" ry="9" fill="none" stroke="#c4b5fd" strokeWidth="2.2" opacity="0.7" className="sb-anim" style={{ transformOrigin: '130px 274px', animation: 'sbPulse 1.8s ease-in-out infinite' }} />
            <ellipse cx="130" cy="274" rx="40" ry="6" fill="none" stroke="#7dd3fc" strokeWidth="1.5" opacity="0.6" />
          </g>
        )}

        {(p === 'ping' || activePose.mouse) && (
          <g transform="translate(202, 180)">
            <circle cx="0" cy="0" r="14" fill="none" stroke={led} strokeWidth="2.2" className="sb-anim" style={{ transformOrigin: '0px 0px', animation: 'sbRing 0.9s ease-out infinite' }} />
            <path d="M -2 -2 L -2 15 L 2.5 11 L 6 18 L 8.5 16.5 L 5 9.5 L 11 9.5 Z" fill="#11131a" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
          </g>
        )}

        {p === 'ball' && (
          <circle cx="202" cy={268 - (activePose.ball ?? 0) * 60} r="14" fill={led} stroke="#ffffff" strokeWidth="2" opacity="0.95" />
        )}

        {(p === 'notes' || musicPlaying) && (
          <g fill={led} className="sb-anim" style={{ animation: 'sbFloatNote 1.8s ease-in-out infinite' }}>
            <text x="198" y="48" fontSize="26" fontWeight="700">♪</text>
            <text x="34" y="68" fontSize="21" fontWeight="700" opacity="0.88">♫</text>
            <text x="218" y="88" fontSize="16" fontWeight="700" opacity="0.72">♩</text>
          </g>
        )}

        {state === 'love' && !musicPlaying && (
          <g fill="#f9a8d4" className="sb-anim" style={{ animation: 'sbFloatNote 1.7s ease-in-out infinite' }}>
            <text x="196" y="42" fontSize="20">♥</text>
            <text x="48" y="54" fontSize="16" opacity="0.8">♥</text>
          </g>
        )}

        {p === 'dots' && (
          <g fill={led}>
            <circle cx="198" cy="40" r="5" opacity="0.55" />
            <circle cx="214" cy="30" r="6" opacity="0.8" />
            <circle cx="232" cy="20" r="7" opacity="0.98" />
          </g>
        )}

        {/* True 3D horizontal elliptical halo of orbiting dizzy stars ABOVE cat ears! */}
        {p === 'stars' && (
          <g>
            <ellipse cx="130" cy="4" rx="52" ry="9" fill="none" stroke="rgba(253,224,71,0.3)" strokeWidth="1.2" strokeDasharray="6 6" />
            <text fontSize="16" fill="#fde047" className="sb-anim">
              <animateMotion dur="1.8s" repeatCount="indefinite" path="M 78 4 A 52 9 0 1 1 182 4 A 52 9 0 1 1 78 4" />
              ★
            </text>
            <text fontSize="14" fill="#fef08a" className="sb-anim">
              <animateMotion dur="1.8s" begin="-0.6s" repeatCount="indefinite" path="M 78 4 A 52 9 0 1 1 182 4 A 52 9 0 1 1 78 4" />
              ✦
            </text>
            <text fontSize="16" fill="#fde047" className="sb-anim">
              <animateMotion dur="1.8s" begin="-1.2s" repeatCount="indefinite" path="M 78 4 A 52 9 0 1 1 182 4 A 52 9 0 1 1 78 4" />
              ★
            </text>
          </g>
        )}

        {p === 'bed' && (
          <g fill="#cbd5e1" className="sb-anim" style={{ animation: 'sbFloatNote 2.4s ease-in-out infinite' }}>
            <text x="184" y="48" fontSize="20" fontWeight="700">Z</text>
            <text x="200" y="32" fontSize="16" fontWeight="700" opacity="0.8">z</text>
            <text x="212" y="18" fontSize="12" fontWeight="700" opacity="0.6">z</text>
          </g>
        )}

        {p === 'dust' && (
          <g fill="rgba(255,255,255,0.34)">
            <circle cx="72" cy="274" r="9" />
            <circle cx="58" cy="279" r="5.5" />
            <circle cx="188" cy="274" r="9" />
            <circle cx="202" cy="279" r="5.5" />
          </g>
        )}
      </>
    );
  };

  const viewBox = mode === 'head' ? '34 14 192 194' : '12 -18 236 306';
  const svgW = size;
  const svgH = mode === 'head' ? size : Math.round(size * 1.24);
  const sink = mode === 'full' ? (activePose.air || activePose.lie > 0.5 ? 0 : Math.max(0, Math.min(28, settle(activePose) * 0.62))) : 0;
  const liftY = mode === 'full' ? activePose.lift : 0;
  const squashY = 1 - activePose.squash;
  const squashX = 1 + activePose.squash * 0.7;
  const lieDeg = activePose.lie * -82;
  const flipDeg = activePose.spin ?? 0;

  return (
    <div
      ref={ref}
      role={decorative ? undefined : 'button'}
      tabIndex={decorative ? undefined : 0}
      aria-hidden={decorative || undefined}
      onClick={decorative ? undefined : onClick}
      onKeyDown={
        decorative
          ? undefined
          : (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick?.();
              }
            }
      }
      title={decorative ? undefined : title || `Click to talk to ${AVATAR_NAME}`}
      className={`relative inline-flex shrink-0 items-center justify-center select-none focus:outline-none ${
        decorative ? '' : 'cursor-pointer transition-transform duration-150 hover:scale-[1.03] active:scale-95'
      }`}
      style={{ width: svgW, height: svgH }}
    >
      <style>{`
        @keyframes sbShake { 0%, 100% { transform: translateX(0px); } 25% { transform: translateX(-3px); } 75% { transform: translateX(3px); } }
        @keyframes sbPulse { 0%, 100% { opacity: 0.78; } 50% { opacity: 1; } }
        @keyframes sbEq { 0%, 100% { transform: scaleY(0.55); } 50% { transform: scaleY(1.2); } }
        @keyframes sbJet { from { transform: scaleY(0.76); opacity: 0.7; } to { transform: scaleY(1.24); opacity: 1; } }
        @keyframes sbRing { 0% { opacity: 0.92; transform: scale(0.45); } 100% { opacity: 0; transform: scale(1.65); } }
        @keyframes sbFloatNote { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-8px); } }
        @keyframes sbSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @media (prefers-reduced-motion: reduce) {
          .sb-anim { animation: none !important; }
        }
      `}</style>

      <svg
        viewBox={viewBox}
        width={svgW}
        height={svgH}
        className="block overflow-visible drop-shadow-[0_10px_18px_rgba(0,0,0,0.7)]"
      >
        <defs>
          <radialGradient id={`${uid}-shell`} cx="35%" cy="18%" r="80%">
            <stop offset="0%" stopColor="#5c6378" />
            <stop offset="44%" stopColor="#262936" />
            <stop offset="100%" stopColor="#0d0e14" />
          </radialGradient>
          <radialGradient id={`${uid}-screen`} cx="50%" cy="28%" r="75%">
            <stop offset="0%" stopColor="#171925" />
            <stop offset="65%" stopColor="#06070a" />
            <stop offset="100%" stopColor="#020203" />
          </radialGradient>
          <pattern id={`${uid}-scan`} width="8" height="2.4" patternUnits="userSpaceOnUse">
            <rect width="8" height="1.7" fill="#ffffff" />
            <rect y="1.7" width="8" height="0.7" fill="#000000" fillOpacity="0.78" />
          </pattern>
          <mask id={`${uid}-scanMask`}>
            <rect x="0" y="0" width="260" height="210" fill={`url(#${uid}-scan)`} />
          </mask>
          <filter id={`${uid}-glow`} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="3.4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id={`${uid}-shadow`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={zeroGravity ? 'rgba(196,181,253,0.48)' : meta.glow} />
            <stop offset="100%" stopColor="rgba(0,0,0,0)" />
          </radialGradient>
        </defs>

        {mode === 'head' ? (
          <ellipse cx="130" cy="198" rx="64" ry="8" fill={`url(#${uid}-shadow)`} />
        ) : (
          <ellipse
            cx="130"
            cy="283"
            rx={Math.max(28, 60 - liftY * 0.45)}
            ry={Math.max(4, 7.5 - liftY * 0.08)}
            fill={`url(#${uid}-shadow)`}
            opacity={activePose.air ? 0.5 : 0.94}
          />
        )}

        <g
          className={state === 'error' ? 'sb-anim' : undefined}
          style={{
            transformOrigin: mode === 'head' ? '130px 106px' : '130px 282px',
            animation: state === 'error' ? 'sbShake 0.3s ease-in-out 2' : undefined,
          }}
        >
          {mode === 'head' ? (
            renderHead()
          ) : (
            <g transform={`translate(130, ${282 - liftY + sink}) scale(${facing * squashX}, ${squashY}) translate(0, -100) rotate(${flipDeg}) translate(0, 100) rotate(${lieDeg + activePose.lean * 0.72}) translate(-130, -282)`}>
              {!activePose.front && renderLeg(1, 144, 224)}
              {!activePose.front && renderArm(1, 160, 174)}

              {activePose.front && (
                <>
                  {renderLeg(0, 108, 224)}
                  {renderLeg(1, 152, 224)}
                </>
              )}
              {!activePose.front && renderLeg(0, 114, 224)}

              {/* Back thruster pods */}
              <rect x="85" y="180" width="13" height="30" rx="5" fill="#181a24" stroke="rgba(255,255,255,0.2)" strokeWidth="1.1" />
              <rect x="162" y="180" width="13" height="30" rx="5" fill="#181a24" stroke="rgba(255,255,255,0.2)" strokeWidth="1.1" />

              {/* Neck collar joint */}
              <rect x="112" y="154" width="36" height="16" rx="8" fill="#11131a" stroke="rgba(255,255,255,0.22)" strokeWidth="1.3" />

              {/* Chibi glossy obsidian torso */}
              <path
                d="M 94 166 C 94 156, 166 156, 166 166 L 170 216 C 170 234, 154 238, 130 238 C 106 238, 90 234, 90 216 Z"
                fill={`url(#${uid}-shell)`}
                stroke={controlling || musicPlaying ? led : 'rgba(255,255,255,0.26)'}
                strokeWidth="1.8"
              />
              <path d="M 104 169 C 118 163, 142 163, 156 169" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" opacity="0.24" fill="none" />

              {/* Living chest reactor core visor */}
              <rect x="106" y="178" width="48" height="30" rx="11" fill={`url(#${uid}-screen)`} stroke="rgba(255,255,255,0.18)" strokeWidth="1.3" />
              {musicPlaying ? (
                <g fill={led} filter={`url(#${uid}-glow)`}>
                  {[0, 1, 2, 3, 4].map((i) => {
                    const h = 6 + ((i === 2 ? 18 : i % 2 === 1 ? 14 : 10) * Math.max(0.25, beatEnergy));
                    return <rect key={i} x={115 + i * 6.5} y={193 - h / 2} width="4" height={h} rx="2" />;
                  })}
                </g>
              ) : (
                <g>
                  <circle
                    cx="130"
                    cy="193"
                    r="10"
                    fill="none"
                    stroke={led}
                    strokeWidth="1.4"
                    strokeDasharray="16 8"
                    opacity="0.55"
                    className="sb-anim"
                    style={{ transformOrigin: '130px 193px', animation: 'sbSpin 4s linear infinite' }}
                  />
                  <circle cx="130" cy="193" r="5.8" fill={led} filter={`url(#${uid}-glow)`} opacity="0.96" />
                </g>
              )}
              <rect x="105" y="219" width="50" height="4.2" rx="2.1" fill={led} opacity="0.5" />

              <g transform="translate(0, -14)">
                {renderHead()}
              </g>

              {activePose.front ? (
                <>
                  {renderArm(0, 88, 174)}
                  {renderArm(1, 172, 174)}
                </>
              ) : (
                renderArm(0, 96, 174)
              )}

              {renderProps()}
            </g>
          )}
        </g>
      </svg>
    </div>
  );
}
