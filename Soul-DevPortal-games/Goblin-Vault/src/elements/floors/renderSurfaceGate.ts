/**
 * Renders a richly detailed twilight mountain entrance and fortified medieval stone gatehouse
 * above Floor 1 where invading hero parties descend into the dungeon.
 */
export function renderSurfaceGate(
  ctx: CanvasRenderingContext2D,
  width: number,
  surfaceHeight: number,
  time: number,
  frenzyActive: boolean,
  entryX = 72
): void {
  ctx.save();

  // 1. Deep multi-stop twilight / blood-moon sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, surfaceHeight);
  if (frenzyActive) {
    skyGrad.addColorStop(0, '#1D0807');
    skyGrad.addColorStop(0.5, '#3E140E');
    skyGrad.addColorStop(0.85, '#642416');
    skyGrad.addColorStop(1, '#7C2D12');
  } else {
    skyGrad.addColorStop(0, '#090D18');
    skyGrad.addColorStop(0.45, '#141A2C');
    skyGrad.addColorStop(0.8, '#232026');
    skyGrad.addColorStop(1, '#312722');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, surfaceHeight);

  // 2. Soft horizon atmospheric glow
  const horizonGlow = ctx.createRadialGradient(
    width * 0.78,
    surfaceHeight * 0.34,
    4,
    width * 0.78,
    surfaceHeight * 0.34,
    width * 0.38
  );
  horizonGlow.addColorStop(
    0,
    frenzyActive ? 'rgba(251, 146, 60, 0.28)' : 'rgba(229, 169, 59, 0.16)'
  );
  horizonGlow.addColorStop(0.55, frenzyActive ? 'rgba(220, 38, 38, 0.09)' : 'rgba(99, 102, 241, 0.06)');
  horizonGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, 0, width, surfaceHeight);

  // 3. Twinkling multi-depth starfield with occasional cross-star glints
  const stars = [
    [0.06, 0.14, 1.4],
    [0.14, 0.26, 1.2],
    [0.24, 0.11, 2.1],
    [0.36, 0.21, 1.4],
    [0.45, 0.12, 1.7],
    [0.54, 0.25, 1.2],
    [0.62, 0.13, 1.9],
    [0.71, 0.24, 1.4],
    [0.88, 0.15, 1.8],
    [0.95, 0.27, 1.3],
    [0.31, 0.31, 1.1],
    [0.51, 0.08, 1.3],
  ];
  for (let i = 0; i < stars.length; i++) {
    const [sx, sy, sz] = stars[i];
    const px = width * sx;
    const py = surfaceHeight * sy;
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(time * (1.6 + (i % 3) * 0.5) + sx * 23));
    ctx.fillStyle = i % 4 === 0 ? '#FDE68A' : '#F4EFE6';
    ctx.globalAlpha = twinkle * 0.78;
    ctx.beginPath();
    ctx.arc(px, py, sz * 0.55, 0, Math.PI * 2);
    ctx.fill();

    // Subtle 4-point sparkle on bright stars
    if (sz >= 1.8 && twinkle > 0.75) {
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.55)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(px - 3.5, py);
      ctx.lineTo(px + 3.5, py);
      ctx.moveTo(px, py - 3.5);
      ctx.lineTo(px, py + 3.5);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // Periodic subtle shooting star streaking across upper sky
  const meteorPhase = (time * 0.18) % 1;
  if (meteorPhase < 0.12) {
    const mp = meteorPhase / 0.12;
    const mx = width * (0.34 + mp * 0.22);
    const my = surfaceHeight * (0.08 + mp * 0.22);
    const tailGrad = ctx.createLinearGradient(mx - 26, my - 10, mx, my);
    tailGrad.addColorStop(0, 'rgba(254, 243, 199, 0)');
    tailGrad.addColorStop(1, `rgba(254, 243, 199, ${(1 - mp) * 0.85})`);
    ctx.strokeStyle = tailGrad;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(mx - 26, my - 10);
    ctx.lineTo(mx, my);
    ctx.stroke();
  }

  // 4. Crescent Moon with layered atmospheric halo & crater tint
  const moonX = width * 0.82;
  const moonY = surfaceHeight * 0.31;
  const moonHalo = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 42);
  moonHalo.addColorStop(
    0,
    frenzyActive ? 'rgba(252, 165, 165, 0.42)' : 'rgba(244, 239, 230, 0.28)'
  );
  moonHalo.addColorStop(
    0.45,
    frenzyActive ? 'rgba(239, 68, 68, 0.14)' : 'rgba(186, 210, 245, 0.10)'
  );
  moonHalo.addColorStop(1, 'rgba(244, 239, 230, 0)');
  ctx.fillStyle = moonHalo;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 42, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = frenzyActive ? '#FCA5A5' : '#F8F3E8';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = frenzyActive ? '#34110E' : '#13192A';
  ctx.beginPath();
  ctx.arc(moonX + 4.8, moonY - 2.6, 9.8, 0, Math.PI * 2);
  ctx.fill();

  // 5. Drifting wispy night clouds
  ctx.fillStyle = frenzyActive ? 'rgba(249, 115, 22, 0.08)' : 'rgba(148, 163, 184, 0.07)';
  for (let c = 0; c < 3; c++) {
    const cx = ((c * width * 0.38 + time * (4 + c * 1.5)) % (width + 140)) - 70;
    const cy = surfaceHeight * (0.24 + c * 0.13);
    ctx.beginPath();
    ctx.ellipse(cx, cy, 46 + c * 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Far misty mountain range
  ctx.fillStyle = frenzyActive ? '#2B110E' : '#171C2B';
  ctx.beginPath();
  ctx.moveTo(0, surfaceHeight);
  ctx.lineTo(0, surfaceHeight * 0.56);
  ctx.lineTo(width * 0.11, surfaceHeight * 0.43);
  ctx.lineTo(width * 0.24, surfaceHeight * 0.6);
  ctx.lineTo(width * 0.42, surfaceHeight * 0.34);
  ctx.lineTo(width * 0.58, surfaceHeight * 0.58);
  ctx.lineTo(width * 0.74, surfaceHeight * 0.39);
  ctx.lineTo(width * 0.9, surfaceHeight * 0.54);
  ctx.lineTo(width, surfaceHeight * 0.46);
  ctx.lineTo(width, surfaceHeight);
  ctx.closePath();
  ctx.fill();

  // Mid jagged peaks with moonlit rim edge
  ctx.fillStyle = frenzyActive ? '#220E0C' : '#14141C';
  ctx.beginPath();
  ctx.moveTo(0, surfaceHeight);
  ctx.lineTo(0, surfaceHeight * 0.67);
  ctx.lineTo(width * 0.18, surfaceHeight * 0.46);
  ctx.lineTo(width * 0.34, surfaceHeight * 0.69);
  ctx.lineTo(width * 0.53, surfaceHeight * 0.41);
  ctx.lineTo(width * 0.7, surfaceHeight * 0.66);
  ctx.lineTo(width * 0.87, surfaceHeight * 0.48);
  ctx.lineTo(width, surfaceHeight * 0.62);
  ctx.lineTo(width, surfaceHeight);
  ctx.closePath();
  ctx.fill();

  // Moonlit ridge specular edge on right-facing mountain slopes
  ctx.strokeStyle = frenzyActive ? 'rgba(251, 146, 60, 0.22)' : 'rgba(226, 232, 240, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(width * 0.53, surfaceHeight * 0.41);
  ctx.lineTo(width * 0.62, surfaceHeight * 0.54);
  ctx.moveTo(width * 0.87, surfaceHeight * 0.48);
  ctx.lineTo(width * 0.94, surfaceHeight * 0.55);
  ctx.stroke();

  // Near rocky silhouette hill
  ctx.fillStyle = '#12100E';
  ctx.beginPath();
  ctx.moveTo(0, surfaceHeight);
  ctx.lineTo(0, surfaceHeight * 0.77);
  ctx.quadraticCurveTo(width * 0.26, surfaceHeight * 0.63, width * 0.5, surfaceHeight * 0.78);
  ctx.quadraticCurveTo(width * 0.78, surfaceHeight * 0.64, width, surfaceHeight * 0.74);
  ctx.lineTo(width, surfaceHeight);
  ctx.closePath();
  ctx.fill();

  // Tiered conifer pine silhouettes along ridge
  const pines = [
    [0.23, 21],
    [0.265, 25],
    [0.295, 18],
    [0.61, 20],
    [0.645, 24],
    [0.68, 17],
    [0.71, 22],
    [0.9, 23],
    [0.935, 19],
    [0.965, 16],
  ];
  ctx.fillStyle = '#0D0B0A';
  for (const [pxNorm, ph] of pines) {
    const px = width * pxNorm;
    const baseY = surfaceHeight - 6;
    // Two-tier layered pine silhouette
    ctx.beginPath();
    ctx.moveTo(px, baseY - ph);
    ctx.lineTo(px - ph * 0.24, baseY - ph * 0.42);
    ctx.lineTo(px - ph * 0.14, baseY - ph * 0.42);
    ctx.lineTo(px - ph * 0.34, baseY);
    ctx.lineTo(px + ph * 0.34, baseY);
    ctx.lineTo(px + ph * 0.14, baseY - ph * 0.42);
    ctx.lineTo(px + ph * 0.24, baseY - ph * 0.42);
    ctx.closePath();
    ctx.fill();
  }

  // 7. Fortified Stone Gatehouse centered precisely over entryX
  const gateW = 96;
  const gateX = Math.max(14, Math.round(entryX - gateW / 2));
  const gateH = surfaceHeight * 0.79;
  const gateY = surfaceHeight - gateH;

  // Side buttress towers
  const stoneGrad = ctx.createLinearGradient(gateX, gateY, gateX, surfaceHeight);
  stoneGrad.addColorStop(0, '#4E4339');
  stoneGrad.addColorStop(0.55, '#352D27');
  stoneGrad.addColorStop(1, '#211C18');
  ctx.fillStyle = stoneGrad;

  // Battlement crenels along top with top-rim bevel
  for (let i = 0; i < 4; i++) {
    const cx = gateX + 2 + i * 24;
    ctx.fillStyle = stoneGrad;
    ctx.fillRect(cx, gateY - 6.5, 16, 8);
    ctx.fillStyle = 'rgba(245, 224, 184, 0.16)';
    ctx.fillRect(cx, gateY - 6.5, 16, 1.3);
  }

  // Main gatehouse block
  ctx.fillStyle = stoneGrad;
  ctx.beginPath();
  ctx.roundRect(gateX, gateY, gateW, gateH, [4, 4, 0, 0]);
  ctx.fill();

  // Ashlar stone brick seams on gatehouse facade
  ctx.strokeStyle = 'rgba(15, 12, 10, 0.42)';
  ctx.lineWidth = 0.9;
  for (let row = 1; row <= 4; row++) {
    const ry = gateY + row * 12;
    ctx.beginPath();
    ctx.moveTo(gateX + 2, ry);
    ctx.lineTo(gateX + gateW - 2, ry);
    ctx.stroke();
  }
  ctx.strokeStyle = '#65574A';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(gateX, gateY, gateW, gateH, [4, 4, 0, 0]);
  ctx.stroke();

  // Beveled stone keystone arch frame
  ctx.fillStyle = '#574A3E';
  ctx.beginPath();
  ctx.roundRect(gateX + 12, gateY + 11, gateW - 24, gateH - 11, [26, 26, 0, 0]);
  ctx.fill();
  ctx.strokeStyle = '#2B241E';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Carved gilded Vault Keystone Emblem directly above arch apex
  ctx.fillStyle = '#E5A93B';
  ctx.beginPath();
  ctx.moveTo(gateX + gateW / 2 - 5, gateY + 5);
  ctx.lineTo(gateX + gateW / 2 + 5, gateY + 5);
  ctx.lineTo(gateX + gateW / 2 + 3.5, gateY + 13);
  ctx.lineTo(gateX + gateW / 2 - 3.5, gateY + 13);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FEF3C7';
  ctx.beginPath();
  ctx.arc(gateX + gateW / 2, gateY + 9, 1.6, 0, Math.PI * 2);
  ctx.fill();

  // Deep dark archway portal descending straight into Floor 1
  const shaftLeft = gateX + 18;
  const shaftW = gateW - 36;
  ctx.fillStyle = '#080706';
  ctx.beginPath();
  ctx.roundRect(shaftLeft, gateY + 16, shaftW, gateH - 16, [21, 21, 0, 0]);
  ctx.fill();

  // Raised iron portcullis with forged pointed spear-tips
  ctx.strokeStyle = '#73685D';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const bx = gateX + 24 + i * 12;
    ctx.beginPath();
    ctx.moveTo(bx, gateY + 17);
    ctx.lineTo(bx, gateY + 27);
    ctx.stroke();
    // Pointed iron spike tip
    ctx.fillStyle = '#A8A29E';
    ctx.beginPath();
    ctx.moveTo(bx - 2, gateY + 26);
    ctx.lineTo(bx, gateY + 30.5);
    ctx.lineTo(bx + 2, gateY + 26);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#574E45';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(gateX + 19, gateY + 23);
  ctx.lineTo(gateX + gateW - 19, gateY + 23);
  ctx.stroke();

  // Fluttering crimson-and-gold pennant banner on top-right tower
  const wave = Math.sin(time * 5.2) * 3.2;
  ctx.strokeStyle = '#B8AFA1';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(gateX + gateW - 10, gateY - 6);
  ctx.lineTo(gateX + gateW - 10, gateY - 26);
  ctx.stroke();
  ctx.fillStyle = '#F5C768';
  ctx.beginPath();
  ctx.arc(gateX + gateW - 10, gateY - 26.5, 2.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#B91C1C';
  ctx.beginPath();
  ctx.moveTo(gateX + gateW - 9, gateY - 25);
  ctx.quadraticCurveTo(
    gateX + gateW + 7,
    gateY - 23 + wave,
    gateX + gateW + 18,
    gateY - 20 + wave * 0.65
  );
  ctx.lineTo(gateX + gateW + 12, gateY - 16 + wave * 0.45);
  ctx.lineTo(gateX + gateW - 9, gateY - 13.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#F5C768';
  ctx.fillRect(gateX + gateW - 9, gateY - 20, 8, 2);

  // Twin entrance sconces with volumetric glow & rising ember sparks
  const flicker = Math.sin(time * 14) * 1.8;
  for (let tIdx = 0; tIdx < 2; tIdx++) {
    const tx = tIdx === 0 ? gateX + 7 : gateX + gateW - 7;
    const ty = gateY + 26;
    const glow = ctx.createRadialGradient(tx, ty, 2, tx, ty, 30 + flicker);
    glow.addColorStop(
      0,
      frenzyActive ? 'rgba(255, 110, 50, 0.78)' : 'rgba(245, 169, 59, 0.62)'
    );
    glow.addColorStop(0.5, 'rgba(234, 88, 12, 0.18)');
    glow.addColorStop(1, 'rgba(245, 169, 59, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(tx, ty, 30 + flicker, 0, Math.PI * 2);
    ctx.fill();

    // Iron bracket + sconce cup
    ctx.fillStyle = '#4A3F35';
    ctx.fillRect(tx - 2, ty + 2, 4, 10);
    ctx.fillStyle = '#6B5D50';
    ctx.fillRect(tx - 4, ty + 1, 8, 2.8);

    // Dancing fire layers
    ctx.fillStyle = '#EA580C';
    ctx.beginPath();
    ctx.ellipse(tx, ty - 2, 3.6, 6.2 + flicker * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.ellipse(tx + flicker * 0.15, ty - 1.5, 2.4, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF9C3';
    ctx.beginPath();
    ctx.arc(tx, ty - 0.5, 1.7, 0, Math.PI * 2);
    ctx.fill();

    // Rising ember wisp
    const emberPhase = (time * 1.6 + tIdx * 0.5) % 1;
    const ex = tx + Math.sin(time * 6 + tIdx * 3) * 3.5;
    const ey = ty - 6 - emberPhase * 16;
    ctx.fillStyle = `rgba(254, 240, 138, ${(1 - emberPhase) * 0.8})`;
    ctx.beginPath();
    ctx.arc(ex, ey, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Carved stone plaque sign beside gatehouse
  const labelX = gateX + gateW + 16;
  ctx.fillStyle = 'rgba(15, 13, 11, 0.72)';
  ctx.font = '700 10px "Cinzel", Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('SURFACE GATE · HEROES DROP FROM TOP', labelX + 1, surfaceHeight - 16);
  ctx.fillStyle = '#D6CBB8';
  ctx.fillText('SURFACE GATE · HEROES DROP FROM TOP', labelX, surfaceHeight - 17);

  // 8. Layered stone & earthen cross-section crust — split cleanly around open descent shaft
  const crustGrad = ctx.createLinearGradient(0, surfaceHeight - 9, 0, surfaceHeight);
  crustGrad.addColorStop(0, '#55483C');
  crustGrad.addColorStop(0.35, '#3A3129');
  crustGrad.addColorStop(1, '#181411');
  ctx.fillStyle = crustGrad;
  ctx.fillRect(0, surfaceHeight - 9, shaftLeft, 9);
  ctx.fillRect(
    shaftLeft + shaftW,
    surfaceHeight - 9,
    Math.max(0, width - (shaftLeft + shaftW)),
    9
  );

  // Embedded crust pebbles & moss flecks
  ctx.fillStyle = 'rgba(245, 224, 184, 0.14)';
  for (let px = 14; px < width - 14; px += 36) {
    if (px >= shaftLeft - 6 && px <= shaftLeft + shaftW + 6) continue;
    ctx.fillRect(px, surfaceHeight - 6.5, 6, 2);
    ctx.fillRect(px + 15, surfaceHeight - 3.5, 4, 1.8);
  }

  ctx.fillStyle = 'rgba(245, 199, 104, 0.22)';
  ctx.fillRect(0, surfaceHeight - 9, shaftLeft, 1.2);
  ctx.fillRect(
    shaftLeft + shaftW,
    surfaceHeight - 9,
    Math.max(0, width - (shaftLeft + shaftW)),
    1.2
  );

  // Open shaft stone lips & iron corner brackets
  ctx.fillStyle = '#080706';
  ctx.fillRect(shaftLeft, surfaceHeight - 9, shaftW, 9);
  ctx.fillStyle = '#6B5D50';
  ctx.fillRect(shaftLeft - 2.5, surfaceHeight - 9, 3, 9);
  ctx.fillRect(shaftLeft + shaftW - 0.5, surfaceHeight - 9, 3, 9);

  ctx.restore();
}
