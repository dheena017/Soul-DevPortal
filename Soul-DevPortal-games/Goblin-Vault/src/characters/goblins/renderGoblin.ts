import type { GoblinWorkerVisual } from '../../types/characters';
import { GOBLIN_ROLES } from './goblinData';
import type { FloorGeometry } from '../../elements/floors/renderFloor';

export function renderGoblin(
  ctx: CanvasRenderingContext2D,
  worker: GoblinWorkerVisual,
  geom: FloorGeometry
): void {
  const def = GOBLIN_ROLES[worker.role];
  const x = geom.corridorLeft + worker.x * geom.corridorWidth;
  const bob = Math.abs(Math.sin(worker.phase)) * 2.9;
  const footY = geom.floorLineY;

  ctx.save();
  ctx.translate(x, footY - bob);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(0, bob, 9.5, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.scale(worker.direction, 1);

  // Scurrying legs & cuffed goblin boots
  const stride = Math.sin(worker.phase) * 3.8;
  const earTwitch = Math.sin(worker.phase * 1.4) * 1.2;
  ctx.strokeStyle = '#365314';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2, -6.5);
  ctx.lineTo(-2 + stride, -1);
  ctx.moveTo(2, -6.5);
  ctx.lineTo(2 - stride, -1);
  ctx.stroke();

  ctx.fillStyle = '#451A03';
  ctx.beginPath();
  ctx.ellipse(-1.2 + stride, -0.8, 2.4, 1.3, 0, 0, Math.PI * 2);
  ctx.ellipse(2.8 - stride, -0.8, 2.4, 1.3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Layered leather foreman tunic with belt & brass buckle
  const tunicGrad = ctx.createLinearGradient(-6, -17, 6, -5);
  tunicGrad.addColorStop(0, def.hatColor);
  tunicGrad.addColorStop(1, '#1C1917');
  ctx.fillStyle = tunicGrad;
  ctx.beginPath();
  ctx.roundRect(-6, -16.8, 12, 12, 3.2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 199, 104, 0.42)';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // Utility belt + shiny brass buckle
  ctx.fillStyle = '#451A03';
  ctx.fillRect(-6, -9.5, 12, 2.2);
  ctx.fillStyle = '#F5C768';
  ctx.fillRect(-1.2, -9.9, 2.6, 3);

  // Back pointed ear (subtle depth)
  ctx.fillStyle = '#3F6212';
  ctx.beginPath();
  ctx.moveTo(2.5, -22);
  ctx.lineTo(9.5, -24.5 - earTwitch * 0.6);
  ctx.lineTo(3.5, -19.5);
  ctx.closePath();
  ctx.fill();

  // Goblin head with warm rim-lit emerald skin gradient
  const skinGrad = ctx.createRadialGradient(2, -22, 1, 0, -20.5, 6.2);
  skinGrad.addColorStop(0, '#84CC16');
  skinGrad.addColorStop(0.7, '#65A30D');
  skinGrad.addColorStop(1, '#3F6212');
  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.arc(0, -20.8, 5.4, 0, Math.PI * 2);
  ctx.fill();

  // Pointy goblin nose snout
  ctx.fillStyle = '#84CC16';
  ctx.beginPath();
  ctx.moveTo(4.2, -21.2);
  ctx.lineTo(7.4, -20.2);
  ctx.lineTo(4.4, -19.2);
  ctx.closePath();
  ctx.fill();

  // Long expressive foreground pointed ear with inner crease
  ctx.fillStyle = '#4D7C0F';
  ctx.beginPath();
  ctx.moveTo(-3.8, -21.5);
  ctx.lineTo(-13.2, -24.8 + earTwitch);
  ctx.lineTo(-4, -18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#365314';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-4.8, -20.5);
  ctx.lineTo(-10.5, -23.2 + earTwitch * 0.7);
  ctx.stroke();

  // Mischievous glowing amber eye + tiny dark pupil + cheeky fanged grin
  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.ellipse(2.4, -22.2, 1.8, 1.3, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#141210';
  ctx.fillRect(2.8, -22.6, 0.9, 1.1);
  // Mischievous grin + tiny white fang
  ctx.strokeStyle = '#1A2E05';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(1.2, -18.2);
  ctx.quadraticCurveTo(3.2, -17.4, 4.6, -18.5);
  ctx.stroke();
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(3.2, -18.2, 1, 1.1);

  // Role headgear & animated tools
  const swing = worker.actionTimer > 0 ? -0.82 : Math.sin(worker.phase) * 0.1;
  if (worker.role === 'mechanic') {
    // Brass engineer cap & glowing cyan lens goggles
    ctx.fillStyle = '#78350F';
    ctx.beginPath();
    ctx.arc(0, -22.5, 5.6, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F5C768';
    ctx.fillRect(-4, -24.5, 8.8, 2.8);
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(2.5, -23.1, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E0F2FE';
    ctx.fillRect(2.6, -23.8, 0.8, 0.8);

    // Arm + gleaming brass spanner wrench
    ctx.save();
    ctx.translate(4.5, -12.5);
    ctx.rotate(swing);
    ctx.strokeStyle = '#65A30D';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-1, 0);
    ctx.lineTo(3.5, -2);
    ctx.stroke();
    ctx.strokeStyle = '#F5C768';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(2, -1);
    ctx.lineTo(10, -9);
    ctx.stroke();
    // Open wrench jaws
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(11, -10, 2.8, 0.4, Math.PI * 1.6);
    ctx.stroke();
    if (worker.actionTimer > 0) {
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(12.5, -11, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (worker.role === 'scavenger') {
    // Crimson scavenger bandana
    ctx.fillStyle = '#991B1B';
    ctx.beginPath();
    ctx.arc(0, -22.2, 5.5, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-5, -23);
    ctx.lineTo(-10, -21);
    ctx.lineTo(-9, -24.5);
    ctx.closePath();
    ctx.fill();

    // Overflowing gold-gleaming burlap coin sack slung on back
    ctx.fillStyle = '#92400E';
    ctx.beginPath();
    ctx.arc(-8.8, -10.5, 6.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#F5C768';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // Spilling gold coin gleam
    ctx.fillStyle = '#E5A93B';
    ctx.beginPath();
    ctx.arc(-9.5, -15.5, 2.6, 0, Math.PI * 2);
    ctx.arc(-6.8, -15, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(-9.5, -16, 1.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (worker.role === 'alchemist') {
    // Pointed violet alchemist hood with gold star band
    ctx.fillStyle = '#581C87';
    ctx.beginPath();
    ctx.moveTo(-6.5, -22.5);
    ctx.quadraticCurveTo(-4, -31, -1.5, -34.5);
    ctx.lineTo(6, -22.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#E5A93B';
    ctx.fillRect(-5.8, -23.8, 11.6, 2);

    // Glowing glass elixir flask held in hand
    ctx.save();
    ctx.translate(6.2, -12.5);
    ctx.rotate(worker.actionTimer > 0 ? 0.58 : -0.1);
    // Soft elixir glow
    const flaskGlow = ctx.createRadialGradient(2.5, 1.5, 1, 2.5, 1.5, 7.5);
    flaskGlow.addColorStop(0, 'rgba(52, 211, 153, 0.5)');
    flaskGlow.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = flaskGlow;
    ctx.beginPath();
    ctx.arc(2.5, 1.5, 7.5, 0, Math.PI * 2);
    ctx.fill();
    // Flask body
    ctx.fillStyle = '#A855F7';
    ctx.beginPath();
    ctx.arc(2.5, 1.5, 4.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#34D399';
    ctx.beginPath();
    ctx.arc(2.5, 2.4, 2.6, 0, Math.PI * 2);
    ctx.fill();
    // Glass neck & cork
    ctx.strokeStyle = '#E9D5FF';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(2.5, -2.5);
    ctx.lineTo(2.5, -5.4);
    ctx.stroke();
    // Rising haste bubbles when brewing
    const bubbleY = -6.5 - ((worker.phase * 1.4) % 5.5);
    ctx.fillStyle = worker.actionTimer > 0 ? '#6EE7B7' : 'rgba(192, 132, 252, 0.8)';
    ctx.beginPath();
    ctx.arc(3.4, bubbleY, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (worker.role === 'hauler') {
    // Iron miner helmet with glowing warm headlamp beam
    ctx.fillStyle = '#78350F';
    ctx.beginPath();
    ctx.arc(0, -22.4, 6, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(-6.2, -22.8, 12.8, 2);
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(5, -24.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
    const beam = ctx.createLinearGradient(6.5, -24.5, 22, -24.5);
    beam.addColorStop(0, 'rgba(254, 240, 138, 0.35)');
    beam.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(6.5, -24.5);
    ctx.lineTo(22, -29.5);
    ctx.lineTo(22, -19.5);
    ctx.closePath();
    ctx.fill();

    // Rolling iron-banded wooden minecart pushed ahead heaped with gold coins
    ctx.save();
    ctx.translate(12.8, bob);
    ctx.fillStyle = '#5C3A21';
    ctx.beginPath();
    ctx.moveTo(-7.2, -11.5);
    ctx.lineTo(8.5, -11.5);
    ctx.lineTo(6.8, -4);
    ctx.lineTo(-5.8, -4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#A89F91';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Heaped glittering GP coins
    ctx.fillStyle = '#E5A93B';
    ctx.beginPath();
    ctx.arc(-2.2, -11.8, 3.4, Math.PI, Math.PI * 2);
    ctx.arc(2.8, -12, 3.8, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(0.5, -14.6, 2.3, 0, Math.PI * 2);
    ctx.fill();

    // Cart push-bar
    ctx.strokeStyle = '#78716C';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-7.2, -10.8);
    ctx.lineTo(-10.8, -12.8);
    ctx.stroke();

    // Rotating spoked iron cart wheels
    for (const wx of [-4, 4.8]) {
      ctx.save();
      ctx.translate(wx, -3.2);
      ctx.rotate(worker.phase * 0.9);
      ctx.fillStyle = '#292524';
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#D6CEC2';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-2.5, 0);
      ctx.lineTo(2.5, 0);
      ctx.moveTo(0, -2.5);
      ctx.lineTo(0, 2.5);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  } else if (worker.role === 'engineer') {
    // Rotating brass steam-cogwheel backpack
    ctx.save();
    ctx.translate(-7.8, -11.8);
    ctx.rotate(worker.phase * (worker.actionTimer > 0 ? 1.8 : 0.5));
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#F5C768';
    ctx.lineWidth = 1.7;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 3.6, Math.sin(a) * 3.6);
      ctx.lineTo(Math.cos(a) * 6.5, Math.sin(a) * 6.5);
      ctx.stroke();
    }
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Brass steam-visor cap
    ctx.fillStyle = '#0C4A6E';
    ctx.beginPath();
    ctx.arc(0, -22.2, 5.8, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(-1.5, -24.5, 6.6, 2.6);
    ctx.fillStyle = '#E0F2FE';
    ctx.fillRect(2.4, -24, 1.8, 1.4);

    // Crackling arc-spanner wrench
    ctx.save();
    ctx.translate(5.5, -12);
    ctx.rotate(swing);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(10.5, -8.5);
    ctx.stroke();
    ctx.strokeStyle = worker.actionTimer > 0 ? '#BAE6FD' : '#38BDF8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(11, -9, 3.4, 0.4, Math.PI * 1.6);
    ctx.stroke();
    ctx.restore();
  } else {
    // Spiked iron enforcer helmet + heavy studded bash club + swing swoosh
    ctx.fillStyle = '#44403C';
    ctx.beginPath();
    ctx.arc(0, -22.2, 5.8, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(-1.2, -27.5);
    ctx.lineTo(0, -33);
    ctx.lineTo(1.6, -27.5);
    ctx.closePath();
    ctx.fill();
    // Side iron horns
    ctx.beginPath();
    ctx.moveTo(-5.2, -24);
    ctx.lineTo(-8.2, -27);
    ctx.lineTo(-4.5, -26);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.translate(5, -12);
    ctx.rotate(swing);
    if (worker.actionTimer > 0) {
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(4, -5, 11, -1.2, 0.3);
      ctx.stroke();
    }
    ctx.strokeStyle = '#9F1239';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(11.5, -10.5);
    ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(8.2, -11.5, 2.2, 2.2);
    ctx.fillRect(10.8, -8.8, 2.2, 2.2);
    ctx.restore();
  }

  ctx.restore();
}
