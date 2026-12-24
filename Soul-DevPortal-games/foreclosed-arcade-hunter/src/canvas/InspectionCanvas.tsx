import React, { useEffect, useRef } from 'react';
import { RARITY_COLORS } from '../data/CabinetCatalog';
import { InputManager, type LensMode } from '../engine/InputManager';
import type { ClutterProp, GeneratedLot, LotItem } from '../systems/LotGenerator';
import { getFlashlightRadius, getUvRadius, getXrayRadius } from '../systems/UpgradeConfig';

export type GamePhase = 'title' | 'shutter_open' | 'inspecting' | 'shutter_close' | 'bidding' | 'reveal';

interface InspectionCanvasProps {
  lot: GeneratedLot | null;
  phase: GamePhase;
  lensMode: LensMode;
  flashlightLevel: number;
  uvLevel: number;
  xrayLevel: number;
  paused: boolean;
  confettiTrigger: number;
}

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

function drawClutter(ctx: CanvasRenderingContext2D, c: ClutterProp, w: number, h: number): void {
  const x = c.xNorm * w;
  const y = c.yNorm * h;
  ctx.save();
  ctx.translate(x, y);

  if (c.kind === 'box') {
    ctx.fillStyle = '#5c4028';
    ctx.strokeStyle = '#3b2716';
    ctx.lineWidth = 2;
    ctx.fillRect(-c.width / 2, -c.height, c.width, c.height);
    ctx.strokeRect(-c.width / 2, -c.height, c.width, c.height);
    // Tape strip
    ctx.fillStyle = '#a1805b';
    ctx.fillRect(-c.width * 0.15, -c.height, c.width * 0.3, c.height * 0.35);
  } else if (c.kind === 'crate') {
    ctx.fillStyle = '#473320';
    ctx.strokeStyle = '#291d12';
    ctx.lineWidth = 2;
    ctx.fillRect(-c.width / 2, -c.height, c.width, c.height);
    ctx.strokeRect(-c.width / 2, -c.height, c.width, c.height);
    ctx.beginPath();
    ctx.moveTo(-c.width / 2, -c.height);
    ctx.lineTo(c.width / 2, 0);
    ctx.moveTo(c.width / 2, -c.height);
    ctx.lineTo(-c.width / 2, 0);
    ctx.stroke();
  } else if (c.kind === 'barrel') {
    ctx.fillStyle = '#27272a';
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = 2;
    ctx.fillRect(-c.width * 0.36, -c.height * 1.1, c.width * 0.72, c.height * 1.1);
    ctx.strokeRect(-c.width * 0.36, -c.height * 1.1, c.width * 0.72, c.height * 1.1);
    ctx.fillStyle = '#52525b';
    ctx.fillRect(-c.width * 0.38, -c.height * 0.8, c.width * 0.76, 4);
    ctx.fillRect(-c.width * 0.38, -c.height * 0.35, c.width * 0.76, 4);
  } else {
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, -4, c.width * 0.45, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawScreenMotif(
  ctx: CanvasRenderingContext2D,
  item: LotItem,
  sx: number,
  sy: number,
  sw: number,
  sh: number
): void {
  ctx.fillStyle = '#09090b';
  ctx.fillRect(sx, sy, sw, sh);

  ctx.save();
  ctx.beginPath();
  ctx.rect(sx, sy, sw, sh);
  ctx.clip();

  const color = item.spec.screenColor;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.5;

  const motif = item.spec.artMotif;
  if (motif === 'space') {
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(sx + ((i * 19) % sw), sy + ((i * 13) % sh), 2, 2);
    }
    ctx.beginPath();
    ctx.moveTo(sx + sw * 0.5, sy + sh * 0.25);
    ctx.lineTo(sx + sw * 0.32, sy + sh * 0.75);
    ctx.lineTo(sx + sw * 0.68, sy + sh * 0.75);
    ctx.closePath();
    ctx.stroke();
  } else if (motif === 'maze') {
    ctx.strokeRect(sx + 4, sy + 4, sw - 8, sh - 8);
    ctx.strokeRect(sx + 10, sy + 10, sw - 20, sh - 20);
    ctx.beginPath();
    ctx.arc(sx + sw * 0.5, sy + sh * 0.5, 5, 0.25 * Math.PI, 1.75 * Math.PI);
    ctx.lineTo(sx + sw * 0.5, sy + sh * 0.5);
    ctx.fill();
  } else if (motif === 'fighter') {
    ctx.fillRect(sx + 5, sy + 5, sw * 0.35, 3);
    ctx.fillRect(sx + sw * 0.6, sy + 5, sw * 0.35, 3);
    ctx.fillRect(sx + sw * 0.22, sy + sh * 0.45, 7, 14);
    ctx.fillRect(sx + sw * 0.68, sy + sh * 0.42, 7, 15);
  } else if (motif === 'racer') {
    ctx.beginPath();
    ctx.moveTo(sx + sw * 0.38, sy + sh * 0.2);
    ctx.lineTo(sx + sw * 0.1, sy + sh);
    ctx.moveTo(sx + sw * 0.62, sy + sh * 0.2);
    ctx.lineTo(sx + sw * 0.9, sy + sh);
    ctx.stroke();
    ctx.fillRect(sx + sw * 0.42, sy + sh * 0.65, sw * 0.16, 8);
  } else if (motif === 'pinball') {
    ctx.beginPath();
    ctx.arc(sx + sw * 0.35, sy + sh * 0.4, 4, 0, Math.PI * 2);
    ctx.arc(sx + sw * 0.65, sy + sh * 0.4, 4, 0, Math.PI * 2);
    ctx.stroke();
  } else if (motif === 'gun') {
    ctx.beginPath();
    ctx.arc(sx + sw * 0.5, sy + sh * 0.5, 9, 0, Math.PI * 2);
    ctx.moveTo(sx + sw * 0.5 - 13, sy + sh * 0.5);
    ctx.lineTo(sx + sw * 0.5 + 13, sy + sh * 0.5);
    ctx.moveTo(sx + sw * 0.5, sy + sh * 0.5 - 13);
    ctx.lineTo(sx + sw * 0.5, sy + sh * 0.5 + 13);
    ctx.stroke();
  } else if (motif === 'chip') {
    ctx.strokeRect(sx + sw * 0.28, sy + sh * 0.25, sw * 0.44, sh * 0.5);
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(sx + sw * 0.2, sy + sh * (0.3 + i * 0.12), 4, 2);
      ctx.fillRect(sx + sw * 0.74, sy + sh * (0.3 + i * 0.12), 4, 2);
    }
  } else {
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(item.spec.marqueeText, sx + sw * 0.5, sy + sh * 0.6);
  }

  ctx.restore();
}

function drawCabinetGeometry(
  ctx: CanvasRenderingContext2D,
  item: LotItem,
  wireframeOnly: boolean
): void {
  const { shape, primaryColor, secondaryColor, marqueeText } = item.spec;

  if (wireframeOnly) {
    ctx.strokeStyle = '#38bdf8';
    ctx.fillStyle = 'rgba(37, 99, 235, 0.18)';
    ctx.lineWidth = 2;
  }

  if (shape === 'upright' || shape === 'lightgun') {
    const w = 68;
    const h = 138;
    if (!wireframeOnly) {
      // Side depth panel
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.moveTo(w / 2, -h);
      ctx.lineTo(w / 2 + 14, -h + 8);
      ctx.lineTo(w / 2 + 14, -4);
      ctx.lineTo(w / 2, 0);
      ctx.closePath();
      ctx.fill();

      // Main cabinet body
      ctx.fillStyle = primaryColor;
      ctx.fillRect(-w / 2, -h, w, h);
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 2;
      ctx.strokeRect(-w / 2, -h, w, h);

      // Marquee header
      ctx.fillStyle = secondaryColor;
      ctx.fillRect(-w / 2 + 4, -h + 5, w - 8, 18);
      ctx.fillStyle = '#09090b';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(marqueeText, 0, -h + 17);

      // CRT screen
      drawScreenMotif(ctx, item, -w / 2 + 8, -h + 30, w - 16, 44);

      // Control deck
      ctx.fillStyle = '#27272a';
      ctx.beginPath();
      ctx.moveTo(-w / 2 - 4, -54);
      ctx.lineTo(w / 2 + 4, -54);
      ctx.lineTo(w / 2, -42);
      ctx.lineTo(-w / 2, -42);
      ctx.closePath();
      ctx.fill();

      // Joysticks / gun holsters
      ctx.fillStyle = secondaryColor;
      ctx.fillRect(-18, -60, 4, 8);
      ctx.beginPath();
      ctx.arc(-16, -61, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(6, -56, 5, 3);
      ctx.fillRect(14, -56, 5, 3);

      // Coin door
      ctx.fillStyle = '#18181b';
      ctx.strokeStyle = '#52525b';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-16, -34, 32, 26);
      ctx.strokeRect(-16, -34, 32, 26);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-10, -28, 6, 8);
      ctx.fillRect(4, -28, 6, 8);
    } else {
      ctx.fillRect(-w / 2, -h, w, h);
      ctx.strokeRect(-w / 2, -h, w, h);
      ctx.strokeRect(-w / 2 + 8, -h + 30, w - 16, 44);
      ctx.strokeRect(-16, -34, 32, 26);
    }
  } else if (shape === 'pinball') {
    const w = 86;
    const h = 112;
    if (!wireframeOnly) {
      // Legs
      ctx.fillStyle = '#52525b';
      ctx.fillRect(-w / 2 + 4, -46, 5, 46);
      ctx.fillRect(w / 2 - 9, -46, 5, 46);

      // Playfield body
      ctx.fillStyle = primaryColor;
      ctx.beginPath();
      ctx.moveTo(-w / 2, -52);
      ctx.lineTo(w / 2, -52);
      ctx.lineTo(w / 2 - 6, -74);
      ctx.lineTo(-w / 2 + 6, -74);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Glass playfield highlight
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(-w / 2 + 8, -68, w - 16, 12);

      // Backbox
      ctx.fillStyle = primaryColor;
      ctx.fillRect(-w / 2 + 8, -h, w - 16, 42);
      ctx.strokeRect(-w / 2 + 8, -h, w - 16, 42);
      drawScreenMotif(ctx, item, -w / 2 + 13, -h + 6, w - 26, 28);
    } else {
      ctx.strokeRect(-w / 2 + 8, -h, w - 16, 42);
      ctx.strokeRect(-w / 2, -74, w, 24);
      ctx.strokeRect(-w / 2 + 4, -46, 5, 46);
      ctx.strokeRect(w / 2 - 9, -46, 5, 46);
    }
  } else if (shape === 'candy') {
    const w = 74;
    const h = 122;
    if (!wireframeOnly) {
      // Rounded fiberglass shell
      ctx.fillStyle = primaryColor;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h, w, h, [14, 14, 4, 4]);
      ctx.fill();
      ctx.strokeStyle = '#27272a';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Accent stripe
      ctx.fillStyle = secondaryColor;
      ctx.fillRect(-w / 2 + 4, -h + 8, w - 8, 10);

      // Curved CRT
      drawScreenMotif(ctx, item, -w / 2 + 8, -h + 24, w - 16, 46);

      // Control shelf
      ctx.fillStyle = '#e4e4e7';
      ctx.fillRect(-w / 2 - 3, -48, w + 6, 11);
      ctx.fillStyle = secondaryColor;
      ctx.beginPath();
      ctx.arc(-16, -48, 4, 0, Math.PI * 2);
      ctx.arc(12, -48, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h, w, h, [14, 14, 4, 4]);
      ctx.fill();
      ctx.stroke();
      ctx.strokeRect(-w / 2 + 8, -h + 24, w - 16, 46);
    }
  } else if (shape === 'racing') {
    const w = 92;
    const h = 104;
    if (!wireframeOnly) {
      // Base chassis
      ctx.fillStyle = primaryColor;
      ctx.fillRect(-w / 2, -32, w, 32);
      // Hood & Screen
      ctx.fillRect(-w / 2, -h, 46, 72);
      drawScreenMotif(ctx, item, -w / 2 + 6, -h + 16, 34, 30);
      // Steering wheel
      ctx.strokeStyle = '#e4e4e7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-2, -52, 8, 0, Math.PI * 2);
      ctx.stroke();
      // Bucket seat
      ctx.fillStyle = '#18181b';
      ctx.fillRect(16, -72, 22, 42);
      ctx.fillStyle = secondaryColor;
      ctx.fillRect(20, -68, 14, 12);
    } else {
      ctx.strokeRect(-w / 2, -32, w, 32);
      ctx.strokeRect(-w / 2, -h, 46, 72);
      ctx.strokeRect(16, -72, 22, 42);
    }
  } else if (shape === 'neonsign') {
    const w = 88;
    const h = 54;
    if (!wireframeOnly) {
      ctx.fillStyle = '#18181b';
      ctx.strokeStyle = primaryColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h - 32, w, h, 8);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = secondaryColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(-w / 2 + 6, -h - 26, w - 12, h - 12);

      ctx.fillStyle = secondaryColor;
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(marqueeText, 0, -h - 1);
    } else {
      ctx.strokeRect(-w / 2, -h - 32, w, h);
    }
  } else {
    // devkit
    const w = 72;
    const h = 68;
    if (!wireframeOnly) {
      ctx.fillStyle = '#27272a';
      ctx.strokeStyle = '#52525b';
      ctx.lineWidth = 2;
      ctx.fillRect(-w / 2, -h, w, h);
      ctx.strokeRect(-w / 2, -h, w, h);
      drawScreenMotif(ctx, item, -w / 2 + 8, -h + 8, w - 16, 28);
      // Exposed PCB rack
      ctx.fillStyle = '#14532d';
      ctx.fillRect(-w / 2 + 8, -26, w - 16, 18);
      ctx.fillStyle = secondaryColor;
      ctx.fillRect(-20, -21, 6, 6);
      ctx.fillRect(-8, -21, 6, 6);
      ctx.fillRect(6, -21, 14, 6);
    } else {
      ctx.strokeRect(-w / 2, -h, w, h);
      ctx.strokeRect(-w / 2 + 8, -26, w - 16, 18);
    }
  }
}

function drawTarp(ctx: CanvasRenderingContext2D, item: LotItem): void {
  const w = item.spec.shape === 'racing' || item.spec.shape === 'pinball' ? 92 : 76;
  const h = item.spec.shape === 'neonsign' ? 88 : 132;

  ctx.save();
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.moveTo(-w * 0.44, -h);
  ctx.quadraticCurveTo(0, -h - 8, w * 0.44, -h);
  ctx.lineTo(w * 0.54, -4);
  ctx.quadraticCurveTo(0, 4, -w * 0.54, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Fabric fold lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-w * 0.2, -h + 12);
  ctx.lineTo(-w * 0.28, -12);
  ctx.moveTo(w * 0.14, -h + 18);
  ctx.lineTo(w * 0.22, -10);
  ctx.stroke();

  // Question mark stencil on tarp
  ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('?', 0, -h * 0.52);

  ctx.restore();
}

function drawUvOverlay(ctx: CanvasRenderingContext2D, item: LotItem, uvLevel: number, timeSec: number): void {
  ctx.save();
  const h = item.spec.shape === 'neonsign' ? 86 : 120;

  if (item.condition === 'Intact PCB') {
    // Glowing green PCB traces
    ctx.strokeStyle = '#22c55e';
    ctx.fillStyle = '#22c55e';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#22c55e';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(-18, -h * 0.72);
    ctx.lineTo(-6, -h * 0.72);
    ctx.lineTo(4, -h * 0.58);
    ctx.lineTo(18, -h * 0.58);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-18, -h * 0.72, 3, 0, Math.PI * 2);
    ctx.arc(18, -h * 0.58, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('INTACT PCB', 0, -h * 0.85);
  } else if (item.condition === 'Fried Motherboard') {
    // Jagged crimson burn arcs
    ctx.strokeStyle = '#ef4444';
    ctx.fillStyle = '#ef4444';
    ctx.lineWidth = 2.5;
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(-22, -h * 0.75);
    ctx.lineTo(-8, -h * 0.62);
    ctx.lineTo(-14, -h * 0.55);
    ctx.lineTo(6, -h * 0.42);
    ctx.lineTo(18, -h * 0.48);
    ctx.stroke();

    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('FRIED BOARD', 0, -h * 0.85);
  } else if (item.condition === 'Water Damaged') {
    // Wavy blue rings
    ctx.strokeStyle = '#38bdf8';
    ctx.fillStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 10;
    const pulse = (Math.sin(timeSec * 4) + 1) * 2;
    ctx.beginPath();
    ctx.arc(0, -h * 0.58, 11 + pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -h * 0.58, 20 + pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('WATER DMG', 0, -h * 0.85);
  } else {
    // Glaring BOOTLEG stencil
    ctx.strokeStyle = '#ef4444';
    ctx.fillStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 14;
    ctx.save();
    ctx.rotate(-0.18);
    ctx.strokeRect(-32, -h * 0.66, 64, 20);
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('BOOTLEG', 0, -h * 0.52);
    ctx.restore();
  }

  // UV Scanner Level 1+: show subtle rarity tier cue
  if (uvLevel >= 1 && item.condition !== 'Bootleg Fake') {
    const rColor = RARITY_COLORS[item.spec.rarity].text;
    ctx.fillStyle = rColor;
    ctx.shadowColor = rColor;
    ctx.shadowBlur = 8;
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(item.spec.rarity.toUpperCase(), 0, -14);
  }

  ctx.restore();
}

export const InspectionCanvas: React.FC<InspectionCanvasProps> = ({
  lot,
  phase,
  lensMode,
  flashlightLevel,
  uvLevel,
  xrayLevel,
  paused,
  confettiTrigger,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const darkLayerRef = useRef<HTMLCanvasElement | null>(null);
  const dustRef = useRef<DustMote[]>([]);
  const sparksRef = useRef<SparkParticle[]>([]);
  const shutterRef = useRef<number>(0); // 0 = closed, 1 = open

  // Initialize dust motes once
  useEffect(() => {
    const motes: DustMote[] = [];
    for (let i = 0; i < 42; i++) {
      motes.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.015,
        vy: -0.004 - Math.random() * 0.01,
        r: 1 + Math.random() * 1.8,
        alpha: 0.25 + Math.random() * 0.45,
      });
    }
    dustRef.current = motes;
  }, []);

  // Trigger confetti/spark burst on auction win
  useEffect(() => {
    if (confettiTrigger <= 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = canvas.width;
    const h = canvas.height;
    const colors = ['#2563eb', '#22c55e', '#facc15', '#a855f7', '#f43f5e'];
    const burst: SparkParticle[] = [];
    for (let i = 0; i < 55; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 140 + Math.random() * 340;
      burst.push({
        x: w * 0.5,
        y: h * 0.45,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 120,
        color: colors[i % colors.length],
        size: 3 + Math.random() * 4,
        life: 0,
        maxLife: 0.9 + Math.random() * 0.6,
      });
    }
    sparksRef.current = burst;
  }, [confettiTrigger]);

  // Attach InputManager to canvas container
  useEffect(() => {
    const el = containerRef.current;
    InputManager.attachCanvas(el);
    return () => {
      InputManager.attachCanvas(null);
    };
  }, []);

  // Main render loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (!darkLayerRef.current) {
        darkLayerRef.current = document.createElement('canvas');
      }
      if (darkLayerRef.current.width !== w || darkLayerRef.current.height !== h) {
        darkLayerRef.current.width = w;
        darkLayerRef.current.height = h;
      }
    };

    resize();
    window.addEventListener('resize', resize);

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const canvas = canvasRef.current;
      const darkCanvas = darkLayerRef.current;
      if (!canvas || !darkCanvas) return;
      const ctx = canvas.getContext('2d');
      const dCtx = darkCanvas.getContext('2d');
      if (!ctx || !dCtx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width;
      const h = canvas.height;
      const cssW = w / dpr;
      const cssH = h / dpr;

      // Animate shutter
      if (!paused) {
        const targetShutter =
          phase === 'shutter_open' || phase === 'inspecting' ? 1 : 0;
        const speed = phase === 'shutter_open' ? 2.4 : phase === 'shutter_close' ? 3.8 : 2.0;
        if (shutterRef.current < targetShutter) {
          shutterRef.current = Math.min(targetShutter, shutterRef.current + dt * speed);
        } else if (shutterRef.current > targetShutter) {
          shutterRef.current = Math.max(targetShutter, shutterRef.current - dt * speed);
        }
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Background / Location Room
      const theme = lot?.location.backdropTheme ?? {
        wallTop: '#18181b',
        wallBottom: '#111113',
        floorColor: '#0c0c0e',
        stripeColor: '#27272a',
        ambientTint: 'rgba(37, 99, 235, 0.06)',
      };

      const wallGrad = ctx.createLinearGradient(0, 0, 0, cssH * 0.56);
      wallGrad.addColorStop(0, theme.wallTop);
      wallGrad.addColorStop(1, theme.wallBottom);
      ctx.fillStyle = wallGrad;
      ctx.fillRect(0, 0, cssW, cssH * 0.56);

      // Wall panels
      ctx.strokeStyle = theme.stripeColor;
      ctx.lineWidth = 1;
      for (let x = 0; x < cssW; x += 90) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, cssH * 0.56);
        ctx.stroke();
      }

      // Floor
      ctx.fillStyle = theme.floorColor;
      ctx.fillRect(0, cssH * 0.56, cssW, cssH * 0.44);

      // Perspective floor grid
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.beginPath();
      for (let i = -5; i <= 5; i++) {
        ctx.moveTo(cssW * 0.5 + i * 70, cssH * 0.56);
        ctx.lineTo(cssW * 0.5 + i * 190, cssH);
      }
      ctx.stroke();

      // 2. Draw Clutter & Cabinets in depth order
      if (lot) {
        for (const layer of [0, 1, 2] as const) {
          for (const c of lot.clutter) {
            if (c.depthLayer === layer) drawClutter(ctx, c, cssW, cssH);
          }
          for (const item of lot.items) {
            if (item.depthLayer !== layer) continue;
            const ix = item.xNorm * cssW;
            const iy = item.yNorm * cssH;
            ctx.save();
            ctx.translate(ix, iy);
            ctx.scale(item.scale, item.scale);
            ctx.rotate(item.tilt);

            // Drop shadow
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.beginPath();
            ctx.ellipse(0, 2, 42, 9, 0, 0, Math.PI * 2);
            ctx.fill();

            if (item.tarped) {
              drawTarp(ctx, item);
            } else {
              drawCabinetGeometry(ctx, item, false);
            }

            // Drone auto-tag badge (always faintly visible)
            if (item.droneTaggedFake) {
              ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
              ctx.fillRect(-38, -148, 76, 16);
              ctx.fillStyle = '#ffffff';
              ctx.font = 'bold 9px monospace';
              ctx.textAlign = 'center';
              ctx.fillText('DRONE: FAKE', 0, -137);
            }

            ctx.restore();
          }
        }
      }

      // 3. Dark-Room Lighting & Lens Masking
      const pointer = InputManager.getPointer();
      const beamX = pointer.x || cssW * 0.5;
      const beamY = pointer.y || cssH * 0.5;

      const isInspectable = phase === 'inspecting' || phase === 'shutter_open';
      const baseRadius =
        lensMode === 'flashlight'
          ? getFlashlightRadius(flashlightLevel)
          : lensMode === 'uv'
          ? getUvRadius(uvLevel)
          : getXrayRadius(xrayLevel);

      // Draw UV or X-Ray special overlays inside clipped beam circle
      if (lot && isInspectable && (lensMode === 'uv' || lensMode === 'xray')) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(beamX, beamY, baseRadius * 0.92, 0, Math.PI * 2);
        ctx.clip();

        if (lensMode === 'uv') {
          ctx.fillStyle = 'rgba(168, 85, 247, 0.16)';
          ctx.fillRect(0, 0, cssW, cssH);
          for (const item of lot.items) {
            ctx.save();
            ctx.translate(item.xNorm * cssW, item.yNorm * cssH);
            ctx.scale(item.scale, item.scale);
            ctx.rotate(item.tilt);
            drawUvOverlay(ctx, item, uvLevel, now / 1000);
            ctx.restore();
          }
        } else if (lensMode === 'xray') {
          ctx.fillStyle = 'rgba(37, 99, 235, 0.18)';
          ctx.fillRect(0, 0, cssW, cssH);
          for (const item of lot.items) {
            ctx.save();
            ctx.translate(item.xNorm * cssW, item.yNorm * cssH);
            ctx.scale(item.scale, item.scale);
            ctx.rotate(item.tilt);
            drawCabinetGeometry(ctx, item, true);
            // Highlight Grail prototypes in X-Ray
            if (item.spec.rarity === 'Grail Prototype') {
              ctx.fillStyle = '#facc15';
              ctx.font = 'bold 10px monospace';
              ctx.textAlign = 'center';
              ctx.fillText('★ GRAIL SIGNAL', 0, -142);
            } else if (xrayLevel >= 2) {
              ctx.fillStyle = '#93c5fd';
              ctx.font = 'bold 9px monospace';
              ctx.textAlign = 'center';
              ctx.fillText(item.spec.rarity.toUpperCase(), 0, -142);
            }
            ctx.restore();
          }
        }
        ctx.restore();
      }

      // Offscreen darkness mask
      dCtx.save();
      dCtx.setTransform(1, 0, 0, 1, 0, 0);
      dCtx.clearRect(0, 0, w, h);
      dCtx.scale(dpr, dpr);

      const darknessAlpha = phase === 'reveal' ? 0.35 : 0.94;
      dCtx.fillStyle = `rgba(6, 6, 10, ${darknessAlpha})`;
      dCtx.fillRect(0, 0, cssW, cssH);

      if (isInspectable && baseRadius > 0) {
        dCtx.globalCompositeOperation = 'destination-out';
        const grad = dCtx.createRadialGradient(beamX, beamY, baseRadius * 0.18, beamX, beamY, baseRadius);
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(0.65, 'rgba(0,0,0,0.85)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        dCtx.fillStyle = grad;
        dCtx.beginPath();
        dCtx.arc(beamX, beamY, baseRadius, 0, Math.PI * 2);
        dCtx.fill();
      }
      dCtx.restore();

      // Composite darkness onto main canvas
      ctx.drawImage(darkCanvas, 0, 0, cssW, cssH);

      // Subtle colored beam ring + dust motes inside the beam
      if (isInspectable && baseRadius > 0) {
        const ringColor =
          lensMode === 'flashlight'
            ? 'rgba(253, 224, 71, 0.22)'
            : lensMode === 'uv'
            ? 'rgba(168, 85, 247, 0.42)'
            : 'rgba(37, 99, 235, 0.45)';
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(beamX, beamY, baseRadius * 0.88, 0, Math.PI * 2);
        ctx.stroke();

        // Dust motes
        for (const m of dustRef.current) {
          if (!paused) {
            m.x = (m.x + m.vx * dt + 1) % 1;
            m.y = (m.y + m.vy * dt + 1) % 1;
          }
          const mx = m.x * cssW;
          const my = m.y * cssH;
          const dist = Math.hypot(mx - beamX, my - beamY);
          if (dist < baseRadius * 0.85) {
            const fade = 1 - dist / (baseRadius * 0.85);
            ctx.fillStyle =
              lensMode === 'uv'
                ? `rgba(216, 180, 254, ${m.alpha * fade})`
                : `rgba(254, 240, 138, ${m.alpha * fade})`;
            ctx.beginPath();
            ctx.arc(mx, my, m.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 4. Rolling Metal Shutter
      const shutterOpenRatio = shutterRef.current;
      if (shutterOpenRatio < 0.999) {
        const shutterBottom = cssH * (1 - shutterOpenRatio);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(0, 0, cssW, shutterBottom);

        // Corrugated slats
        ctx.strokeStyle = '#27272a';
        ctx.lineWidth = 2;
        for (let y = shutterBottom - 18; y > 0; y -= 22) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(cssW, y);
          ctx.stroke();
        }

        // Bottom hazard bar
        ctx.fillStyle = '#eab308';
        ctx.fillRect(0, Math.max(0, shutterBottom - 10), cssW, 10);
        ctx.fillStyle = '#09090b';
        for (let x = -20; x < cssW + 20; x += 32) {
          ctx.beginPath();
          ctx.moveTo(x, Math.max(0, shutterBottom - 10));
          ctx.lineTo(x + 14, Math.max(0, shutterBottom - 10));
          ctx.lineTo(x + 6, shutterBottom);
          ctx.lineTo(x - 8, shutterBottom);
          ctx.closePath();
          ctx.fill();
        }
      }

      // 5. Confetti / Spark Particles
      if (sparksRef.current.length > 0) {
        const alive: SparkParticle[] = [];
        for (const p of sparksRef.current) {
          p.life += dt;
          if (p.life < p.maxLife) {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 420 * dt;
            const alpha = 1 - p.life / p.maxLife;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x / dpr, p.y / dpr, p.size, p.size);
            alive.push(p);
          }
        }
        ctx.globalAlpha = 1;
        sparksRef.current = alive;
      }

      ctx.restore();
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [lot, phase, lensMode, flashlightLevel, uvLevel, xrayLevel, paused]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden cursor-crosshair"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
};
