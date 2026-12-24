import * as THREE from 'three';
import { getVarietyConfig, RiceVarietyId } from '../engine/config.ts';
import { TextureLibrary } from './ProceduralTextures.ts';

function createOrganicMoundGeometry(radius: number, height: number, isSphere: boolean): THREE.BufferGeometry {
  if (isSphere) {
    const geo = new THREE.SphereGeometry(radius, 40, 32);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const n =
        Math.sin(x * 3.4 + z * 2.1) * 0.032 +
        Math.cos(y * 4.2 - x * 1.7) * 0.025 +
        Math.sin(z * 5.0 + y * 3.1) * 0.018;
      pos.setXYZ(i, x * (1 + n), y * (1 + n), z * (1 + n));
    }
    geo.computeVertexNormals();
    return geo;
  }

  // High-detail sculpted dome with soft organic grain-mound lumps
  const geo = new THREE.SphereGeometry(radius, 40, 22, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const horiz = Math.hypot(x, z) / Math.max(0.001, radius);
    const angle = Math.atan2(z, x);

    // Conical-softened Katamari-style rice mound profile
    const bell = Math.pow(Math.max(0, 1 - horiz * horiz), 0.72);
    y = Math.max(0, bell * height);

    // Organic lumpy ridges
    const lump =
      (Math.sin(angle * 3.0 + horiz * 4.2) * 0.065 +
        Math.cos(angle * 5.0 - horiz * 6.0) * 0.042 +
        Math.sin(x * 2.8 + z * 2.3) * 0.04) *
      (1 - horiz * 0.35);

    x *= 1 + lump * 0.55;
    z *= 1 + lump * 0.55;
    y += Math.max(-0.04, lump * height * 0.65);

    // Pin rim smoothly to floor
    if (horiz > 0.94) {
      y *= Math.max(0, (1 - horiz) / 0.06);
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export class RicePileMesh {
  public readonly group = new THREE.Group();
  public readonly mesh: THREE.Mesh;
  public readonly material: THREE.MeshPhysicalMaterial;
  private sparkles: THREE.Points;
  private sparkleMat: THREE.PointsMaterial;
  private auraRing: THREE.Mesh;
  private auraMat: THREE.MeshBasicMaterial;
  private isSphere: boolean;
  private disableAura: boolean;
  private baseRadius: number;
  private baseHeight: number;

  // Spring bounce squash/stretch physics
  private squash = 0;
  private squashVel = 0;
  private currentFill = 0.65;
  private targetFill = 0.65;
  private activeVariety: RiceVarietyId = 'white';

  constructor(options: {
    radius: number;
    height: number;
    isSphere?: boolean;
    initialFill?: number;
    repeat?: number;
    disableAura?: boolean;
  }) {
    this.baseRadius = options.radius;
    this.baseHeight = options.height;
    this.isSphere = Boolean(options.isSphere);
    this.disableAura = Boolean(options.disableAura);
    this.currentFill = options.initialFill ?? 0.65;
    this.targetFill = this.currentFill;

    const repeat = options.repeat ?? (this.isSphere ? 4 : 2.6);
    const pbr = TextureLibrary.getRicePbr(repeat, repeat);

    this.material = new THREE.MeshPhysicalMaterial({
      map: pbr.map,
      bumpMap: pbr.bumpMap,
      bumpScale: this.isSphere ? 0.14 : 0.095,
      roughnessMap: pbr.roughnessMap,
      roughness: 0.58,
      metalness: 0.04,
      color: new THREE.Color('#FAF8F0'),
      emissive: new THREE.Color('#3a3529'),
      emissiveIntensity: 0.08,
      clearcoat: 0.22,
      clearcoatRoughness: 0.45,
      sheen: 0.45,
      sheenColor: new THREE.Color('#fff9e8'),
      sheenRoughness: 0.65,
    });

    const geo = createOrganicMoundGeometry(this.baseRadius, this.baseHeight, this.isSphere);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);

    // Twinkling micro-specular sparkle shell over pile surface
    const sparkleCount = this.isSphere ? 260 : 120;
    const positions = new Float32Array(sparkleCount * 3);
    for (let i = 0; i < sparkleCount; i++) {
      if (this.isSphere) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const r = this.baseRadius * (1.03 + Math.random() * 0.18);
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.cos(phi);
        positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      } else {
        const ang = Math.random() * Math.PI * 2;
        const dist = Math.sqrt(Math.random()) * this.baseRadius * 0.88;
        const normD = dist / Math.max(0.01, this.baseRadius);
        const py = Math.pow(Math.max(0, 1 - normD * normD), 0.72) * this.baseHeight + 0.08;
        positions[i * 3] = Math.cos(ang) * dist;
        positions[i * 3 + 1] = py;
        positions[i * 3 + 2] = Math.sin(ang) * dist;
      }
    }
    const sparkleGeo = new THREE.BufferGeometry();
    sparkleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.sparkleMat = new THREE.PointsMaterial({
      map: TextureLibrary.getSparkleSprite(),
      color: new THREE.Color('#fffef0'),
      size: this.isSphere ? 0.42 : 0.24,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.sparkles = new THREE.Points(sparkleGeo, this.sparkleMat);
    this.group.add(this.sparkles);

    // Subtle colored aura ring for Jade/Golden/Cosmic states
    const ringGeo = new THREE.RingGeometry(this.baseRadius * 0.92, this.baseRadius * 1.18, 48);
    ringGeo.rotateX(-Math.PI / 2);
    this.auraMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffd700'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.auraRing = new THREE.Mesh(ringGeo, this.auraMat);
    this.auraRing.position.y = 0.05;
    this.group.add(this.auraRing);

    this.applyScale();
  }

  public setFill(fill: number): void {
    this.targetFill = Math.max(0.04, Math.min(1.18, fill));
  }

  public triggerBounce(strength = 0.22): void {
    this.squashVel += Math.min(1.6, strength * 5.2);
  }

  public setVariety(varietyId: RiceVarietyId, isRush: boolean): void {
    this.activeVariety = varietyId;
    const cfg = getVarietyConfig(isRush ? 'golden' : varietyId);

    this.material.color.set(cfg.primaryColor);
    this.material.emissive.set(cfg.emissiveColor);

    if (isRush) {
      this.material.emissiveIntensity = 0.42;
      this.material.metalness = 0.42;
      this.material.roughness = 0.28;
      this.sparkleMat.color.set('#ffd700');
      this.auraMat.color.set('#ffa500');
    } else if (varietyId === 'black') {
      this.material.emissiveIntensity = 0.18;
      this.material.metalness = 0.25;
      this.material.roughness = 0.28;
      this.sparkleMat.color.set('#d29bff');
      this.auraMat.color.set('#8e44ad');
    } else if (varietyId === 'jade') {
      this.material.emissiveIntensity = 0.34;
      this.material.metalness = 0.12;
      this.material.roughness = 0.34;
      this.sparkleMat.color.set('#a3e4d7');
      this.auraMat.color.set('#2ecc71');
    } else if (varietyId === 'starlight') {
      this.material.emissiveIntensity = 0.55;
      this.material.metalness = 0.2;
      this.material.roughness = 0.2;
      this.sparkleMat.color.set('#00e5ff');
      this.auraMat.color.set('#00e5ff');
    } else if (varietyId === 'sticky') {
      this.material.emissiveIntensity = 0.08;
      this.material.metalness = 0.05;
      this.material.roughness = 0.26;
      this.material.clearcoat = 0.55;
      this.sparkleMat.color.set('#ffffff');
    } else {
      this.material.emissiveIntensity = 0.08;
      this.material.metalness = 0.04;
      this.material.roughness = 0.58;
      this.material.clearcoat = 0.22;
      this.sparkleMat.color.set('#fffdf2');
    }
  }

  private applyScale(): void {
    const k = 1 - Math.max(-0.24, Math.min(0.28, this.squash));
    const xz = 1 + (1 - k) * 0.45;
    if (this.isSphere) {
      const s = 0.42 + this.currentFill * 0.68;
      this.mesh.scale.set(s * xz, s * k, s * xz);
      this.sparkles.scale.setScalar(s * 1.02);
      this.auraRing.scale.setScalar(s * 1.15);
    } else {
      const hScale = Math.max(0.08, this.currentFill);
      const rScale = 0.72 + Math.min(1, this.currentFill) * 0.28;
      this.mesh.scale.set(rScale * xz, hScale * k, rScale * xz);
      this.sparkles.scale.set(rScale, hScale, rScale);
    }
  }

  public update(dt: number, elapsed: number, isRush: boolean): void {
    // Smooth fill lerp
    this.currentFill += (this.targetFill - this.currentFill) * Math.min(1, dt * 6.5);

    // Damped spring bounce
    const stiffness = 140;
    const damping = 12;
    this.squashVel += (-stiffness * this.squash - damping * this.squashVel) * dt;
    this.squash += this.squashVel * dt;

    this.applyScale();

    // Twinkle sparkles & aura pulse
    const showAura =
      isRush ||
      this.activeVariety === 'jade' ||
      this.activeVariety === 'starlight' ||
      this.activeVariety === 'black';
    const targetAuraOpacity = this.disableAura
      ? 0
      : isRush
        ? 0.48 + Math.sin(elapsed * 7.0) * 0.16
        : showAura
          ? 0.24 + Math.sin(elapsed * 3.2) * 0.1
          : 0;
    this.auraMat.opacity += (targetAuraOpacity - this.auraMat.opacity) * Math.min(1, dt * 6);
    if (this.auraMat.opacity > 0.01) {
      const ringPulse = 1 + Math.sin(elapsed * (isRush ? 5.5 : 2.2)) * 0.07;
      this.auraRing.scale.setScalar(ringPulse);
    }

    this.sparkles.rotation.y += dt * (this.isSphere ? 0.12 : 0.09);
    const sparkleBase = isRush || this.activeVariety === 'starlight' ? 0.92 : 0.62;
    this.sparkleMat.opacity = sparkleBase + Math.sin(elapsed * 4.5) * 0.22;

    if (this.isSphere) {
      this.mesh.rotation.y += dt * 0.11;
    }
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.sparkles.geometry.dispose();
    this.sparkleMat.dispose();
    this.auraRing.geometry.dispose();
    this.auraMat.dispose();
  }
}
