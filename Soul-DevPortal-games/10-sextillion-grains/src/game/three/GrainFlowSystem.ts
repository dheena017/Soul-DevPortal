import * as THREE from 'three';
import { getVarietyConfig, GraphicsQuality, RiceVarietyId } from '../engine/config.ts';
import { createFlowRibbonMaterial } from './CustomShaders.ts';
import { TextureLibrary } from './ProceduralTextures.ts';

interface FlyingGrain {
  active: boolean;
  t: number;
  duration: number;
  p0: THREE.Vector3;
  p1: THREE.Vector3;
  p2: THREE.Vector3;
  rot: THREE.Vector3;
  rotSpeed: THREE.Vector3;
  scale: number;
  isSpill: boolean;
  vel: THREE.Vector3;
  colorHex: string;
}

interface DustPuff {
  active: boolean;
  t: number;
  duration: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  scale: number;
}

function createPlumpGrainGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const segs = 9;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const angle = u * Math.PI;
    const r = Math.max(0.002, Math.sin(angle) * 0.068);
    const y = -Math.cos(angle) * 0.16;
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export class GrainFlowSystem {
  public readonly group = new THREE.Group();
  public readonly goldenGrainMesh: THREE.Group;

  private instanced: THREE.InstancedMesh;
  private grainGeo: THREE.BufferGeometry;
  private grainMat: THREE.MeshStandardMaterial;
  private grains: FlyingGrain[] = [];
  private cursor = 0;
  private maxGrains: number;

  private dustInstanced: THREE.InstancedMesh;
  private dustGeo: THREE.BufferGeometry;
  private dustMat: THREE.MeshBasicMaterial;
  private puffs: DustPuff[] = [];
  private dustCursor = 0;

  private flowRibbon: THREE.Mesh;
  private flowRibbonMat: THREE.ShaderMaterial;
  private ribbonFade = 0;
  private ribbonP0 = new THREE.Vector3(-3, 1, 0);
  private ribbonP1 = new THREE.Vector3(0, 3.2, 0);
  private ribbonP2 = new THREE.Vector3(3, 1, 0);

  private goldenHalo: THREE.Mesh;
  private goldenMat: THREE.MeshStandardMaterial;
  private dummy = new THREE.Object3D();
  private tmpPos = new THREE.Vector3();
  private tmpColor = new THREE.Color();

  constructor(quality: GraphicsQuality) {
    this.maxGrains = quality === 'high' ? 1800 : quality === 'medium' ? 950 : 420;
    this.grainGeo = createPlumpGrainGeometry();
    this.grainMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      roughness: 0.36,
      metalness: 0.08,
    });
    this.instanced = new THREE.InstancedMesh(this.grainGeo, this.grainMat, this.maxGrains);
    this.instanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instanced.count = this.maxGrains;
    this.instanced.frustumCulled = false;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.maxGrains; i++) {
      this.instanced.setMatrixAt(i, zeroMat);
      this.instanced.setColorAt(i, new THREE.Color('#faf8f0'));
      this.grains.push({
        active: false,
        t: 0,
        duration: 0.8,
        p0: new THREE.Vector3(),
        p1: new THREE.Vector3(),
        p2: new THREE.Vector3(),
        rot: new THREE.Vector3(),
        rotSpeed: new THREE.Vector3(),
        scale: 1,
        isSpill: false,
        vel: new THREE.Vector3(),
        colorHex: '#faf8f0',
      });
    }
    this.group.add(this.instanced);

    // Dust puff pool
    const puffMax = 90;
    this.dustGeo = new THREE.SphereGeometry(0.18, 8, 8);
    this.dustMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#faf8f0'),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.dustInstanced = new THREE.InstancedMesh(this.dustGeo, this.dustMat, puffMax);
    this.dustInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dustInstanced.frustumCulled = false;
    for (let i = 0; i < puffMax; i++) {
      this.dustInstanced.setMatrixAt(i, zeroMat);
      this.puffs.push({
        active: false,
        t: 0,
        duration: 0.55,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        scale: 1,
      });
    }
    this.group.add(this.dustInstanced);

    // Glowing additive flow arc ribbon
    this.flowRibbonMat = createFlowRibbonMaterial();
    const ribGeo = new THREE.PlaneGeometry(1, 1, 24, 1);
    this.flowRibbon = new THREE.Mesh(ribGeo, this.flowRibbonMat);
    this.flowRibbon.frustumCulled = false;
    this.group.add(this.flowRibbon);

    // Clickable hero Golden Grain perched on Source Pile
    this.goldenGrainMesh = new THREE.Group();
    this.goldenGrainMesh.visible = false;
    this.goldenGrainMesh.name = 'golden_grain_pickup';
    const heroGeo = createPlumpGrainGeometry();
    heroGeo.scale(2.8, 2.8, 2.8);
    this.goldenMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffd700'),
      emissive: new THREE.Color('#ffa500'),
      emissiveIntensity: 0.85,
      metalness: 0.82,
      roughness: 0.16,
    });
    const heroGrain = new THREE.Mesh(heroGeo, this.goldenMat);
    heroGrain.rotation.z = Math.PI * 0.38;
    heroGrain.name = 'golden_grain_pickup';
    this.goldenGrainMesh.add(heroGrain);

    const haloGeo = new THREE.RingGeometry(0.46, 0.58, 32);
    const haloMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffd700'),
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.goldenHalo = new THREE.Mesh(haloGeo, haloMat);
    this.goldenGrainMesh.add(this.goldenHalo);

    const sparkGeo = new THREE.BufferGeometry();
    const sp = new Float32Array(18 * 3);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      sp[i * 3] = Math.cos(a) * (0.55 + Math.random() * 0.25);
      sp[i * 3 + 1] = (Math.random() - 0.5) * 0.65;
      sp[i * 3 + 2] = Math.sin(a) * (0.55 + Math.random() * 0.25);
    }
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const sparkPoints = new THREE.Points(
      sparkGeo,
      new THREE.PointsMaterial({
        map: TextureLibrary.getSparkleSprite(),
        color: '#ffe875',
        size: 0.34,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.goldenGrainMesh.add(sparkPoints);
    this.group.add(this.goldenGrainMesh);
  }

  public setQuality(quality: GraphicsQuality): void {
    const targetCap = quality === 'high' ? 1800 : quality === 'medium' ? 950 : 420;
    this.maxGrains = Math.min(this.grains.length, targetCap);
  }

  public setGoldenVisible(visible: boolean, sourcePos: THREE.Vector3): void {
    this.goldenGrainMesh.visible = visible;
    if (visible) {
      this.goldenGrainMesh.position.set(sourcePos.x, sourcePos.y + 1.55, sourcePos.z + 0.15);
    }
  }

  public spawnArcBurst(options: {
    from: THREE.Vector3;
    to: THREE.Vector3;
    count: number;
    variety: RiceVarietyId;
    isRush: boolean;
    windOffset?: number;
    grainScale?: number;
  }): void {
    const vCfg = getVarietyConfig(options.isRush ? 'golden' : options.variety);
    const scale = options.grainScale ?? 1;
    const wind = options.windOffset ?? 0;

    // Update ribbon path & brighten
    this.ribbonP0.copy(options.from);
    this.ribbonP2.copy(options.to);
    this.ribbonP1.lerpVectors(options.from, options.to, 0.5);
    this.ribbonP1.y += 2.3 + Math.min(1.4, options.from.distanceTo(options.to) * 0.18);
    this.ribbonP1.z += wind * 1.4;
    this.ribbonFade = 1.0;

    if (options.isRush) {
      this.flowRibbonMat.uniforms.uColorA.value.set('#fff9c4');
      this.flowRibbonMat.uniforms.uColorB.value.set('#ffa500');
    } else if (options.variety === 'jade') {
      this.flowRibbonMat.uniforms.uColorA.value.set('#a3e4d7');
      this.flowRibbonMat.uniforms.uColorB.value.set('#2ecc71');
    } else if (options.variety === 'starlight') {
      this.flowRibbonMat.uniforms.uColorA.value.set('#e0fbff');
      this.flowRibbonMat.uniforms.uColorB.value.set('#8e44ad');
    } else {
      this.flowRibbonMat.uniforms.uColorA.value.set('#ffffff');
      this.flowRibbonMat.uniforms.uColorB.value.set(vCfg.secondaryColor);
    }

    const total = Math.min(60, Math.max(1, options.count));
    for (let i = 0; i < total; i++) {
      const slot = this.grains[this.cursor];
      this.cursor = (this.cursor + 1) % this.maxGrains;

      slot.active = true;
      slot.isSpill = false;
      slot.t = -i * 0.014;
      slot.duration = 0.52 + Math.random() * 0.28;
      slot.p0.copy(options.from).add(
        new THREE.Vector3((Math.random() - 0.5) * 1.1, Math.random() * 0.4, (Math.random() - 0.5) * 1.0),
      );
      slot.p2.copy(options.to).add(
        new THREE.Vector3((Math.random() - 0.5) * 0.9, Math.random() * 0.25, (Math.random() - 0.5) * 0.9),
      );
      slot.p1.lerpVectors(slot.p0, slot.p2, 0.5);
      slot.p1.y += 1.9 + Math.random() * 1.45;
      slot.p1.z += (Math.random() - 0.5) * 0.7 + wind * (1.2 + Math.random() * 1.2);
      slot.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      slot.rotSpeed.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 10);
      slot.scale = scale * (0.85 + Math.random() * 0.48);
      slot.colorHex = Math.random() > 0.35 ? vCfg.primaryColor : vCfg.secondaryColor;
    }

    this.spawnDust(options.to, options.isRush ? '#ffe082' : options.variety === 'jade' ? '#a3e4d7' : '#faf8f0', 4);
  }

  public spawnSpillBurst(from: THREE.Vector3, count: number, variety: RiceVarietyId): void {
    const vCfg = getVarietyConfig(variety);
    const total = Math.min(28, Math.max(1, count));
    for (let i = 0; i < total; i++) {
      const slot = this.grains[this.cursor];
      this.cursor = (this.cursor + 1) % this.maxGrains;

      slot.active = true;
      slot.isSpill = true;
      slot.t = 0;
      slot.duration = 0.95 + Math.random() * 0.45;
      slot.p0.copy(from);
      slot.vel.set((Math.random() - 0.5) * 5.2, 2.2 + Math.random() * 2.8, (Math.random() - 0.5) * 5.2);
      slot.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      slot.rotSpeed.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16);
      slot.scale = 0.95 + Math.random() * 0.35;
      slot.colorHex = vCfg.secondaryColor;
    }
  }

  public spawnDust(pos: THREE.Vector3, colorHex: string, count = 5): void {
    this.dustMat.color.set(colorHex);
    for (let i = 0; i < count; i++) {
      const puff = this.puffs[this.dustCursor];
      this.dustCursor = (this.dustCursor + 1) % this.puffs.length;
      puff.active = true;
      puff.t = 0;
      puff.duration = 0.45 + Math.random() * 0.28;
      puff.pos.copy(pos).add(
        new THREE.Vector3((Math.random() - 0.5) * 0.7, 0.1 + Math.random() * 0.25, (Math.random() - 0.5) * 0.7),
      );
      puff.vel.set((Math.random() - 0.5) * 1.4, 0.7 + Math.random() * 1.1, (Math.random() - 0.5) * 1.4);
      puff.scale = 0.55 + Math.random() * 0.75;
    }
  }

  private updateRibbonGeometry(dt: number, elapsed: number): void {
    this.ribbonFade = Math.max(0, this.ribbonFade - dt * 2.4);
    this.flowRibbonMat.uniforms.uTime.value = elapsed;
    this.flowRibbonMat.uniforms.uOpacity.value = this.ribbonFade * 0.85;
    this.flowRibbon.visible = this.ribbonFade > 0.02;
    if (!this.flowRibbon.visible) return;

    const pos = this.flowRibbon.geometry.attributes.position as THREE.BufferAttribute;
    const width = 0.38;
    const segs = 24;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const inv = 1 - u;
      const x = inv * inv * this.ribbonP0.x + 2 * inv * u * this.ribbonP1.x + u * u * this.ribbonP2.x;
      const y = inv * inv * this.ribbonP0.y + 2 * inv * u * this.ribbonP1.y + u * u * this.ribbonP2.y;
      const z = inv * inv * this.ribbonP0.z + 2 * inv * u * this.ribbonP1.z + u * u * this.ribbonP2.z;
      const wave = Math.sin(u * Math.PI * 3 - elapsed * 10) * 0.12;
      // Top edge
      pos.setXYZ(i, x, y + width * 0.5 + wave, z);
      // Bottom edge
      pos.setXYZ(i + (segs + 1), x, y - width * 0.5 + wave, z);
    }
    pos.needsUpdate = true;
  }

  public update(dt: number, elapsed: number, onGrainLand?: () => void): void {
    let landedThisFrame = false;

    for (let i = 0; i < this.grains.length; i++) {
      const g = this.grains[i];
      if (!g.active) continue;

      g.t += dt;
      if (g.t < 0) {
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.instanced.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      if (g.isSpill) {
        g.vel.y -= 11.5 * dt;
        g.p0.addScaledVector(g.vel, dt);
        if (g.p0.y < 0.08) {
          g.p0.y = 0.08;
          g.vel.y *= -0.32;
          g.vel.x *= 0.65;
          g.vel.z *= 0.65;
        }
        const fade = 1 - Math.max(0, (g.t - g.duration * 0.6) / (g.duration * 0.4));
        if (g.t >= g.duration) {
          g.active = false;
          this.dummy.scale.set(0, 0, 0);
        } else {
          this.dummy.position.copy(g.p0);
          g.rot.addScaledVector(g.rotSpeed, dt);
          this.dummy.rotation.set(g.rot.x, g.rot.y, g.rot.z);
          this.dummy.scale.setScalar(g.scale * fade);
        }
      } else {
        const u = Math.min(1, g.t / g.duration);
        if (u >= 1) {
          g.active = false;
          landedThisFrame = true;
          this.dummy.scale.set(0, 0, 0);
        } else {
          const inv = 1 - u;
          this.tmpPos.set(
            inv * inv * g.p0.x + 2 * inv * u * g.p1.x + u * u * g.p2.x,
            inv * inv * g.p0.y + 2 * inv * u * g.p1.y + u * u * g.p2.y,
            inv * inv * g.p0.z + 2 * inv * u * g.p1.z + u * u * g.p2.z,
          );
          this.dummy.position.copy(this.tmpPos);
          g.rot.addScaledVector(g.rotSpeed, dt);
          this.dummy.rotation.set(g.rot.x, g.rot.y, g.rot.z);
          const popScale = Math.sin(u * Math.PI) * 0.3 + 0.85;
          this.dummy.scale.setScalar(g.scale * popScale);
        }
      }

      this.dummy.updateMatrix();
      this.instanced.setMatrixAt(i, this.dummy.matrix);
      this.tmpColor.set(g.colorHex);
      this.instanced.setColorAt(i, this.tmpColor);
    }

    this.instanced.instanceMatrix.needsUpdate = true;
    if (this.instanced.instanceColor) {
      this.instanced.instanceColor.needsUpdate = true;
    }

    if (landedThisFrame && onGrainLand) {
      onGrainLand();
    }

    // Update dust puffs
    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      if (!p.active) continue;
      p.t += dt;
      if (p.t >= p.duration) {
        p.active = false;
        this.dummy.scale.set(0, 0, 0);
      } else {
        const u = p.t / p.duration;
        p.pos.addScaledVector(p.vel, dt);
        this.dummy.position.copy(p.pos);
        this.dummy.scale.setScalar(p.scale * (0.4 + u * 1.4) * (1 - u * 0.7));
      }
      this.dummy.updateMatrix();
      this.dustInstanced.setMatrixAt(i, this.dummy.matrix);
    }
    this.dustInstanced.instanceMatrix.needsUpdate = true;

    this.updateRibbonGeometry(dt, elapsed);

    // Animate hero Golden Grain pickup
    if (this.goldenGrainMesh.visible) {
      this.goldenGrainMesh.rotation.y += dt * 1.85;
      this.goldenGrainMesh.position.y += Math.sin(elapsed * 4.2) * dt * 0.32;
      const haloScale = 1 + Math.sin(elapsed * 5.2) * 0.16;
      this.goldenHalo.scale.setScalar(haloScale);
      this.goldenMat.emissiveIntensity = 0.75 + Math.sin(elapsed * 6.0) * 0.25;
    }
  }

  public dispose(): void {
    this.grainGeo.dispose();
    this.grainMat.dispose();
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.flowRibbon.geometry.dispose();
    this.flowRibbonMat.dispose();
    this.goldenGrainMesh.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.Points) {
        child.geometry.dispose();
        const m = child.material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m.dispose();
      }
    });
  }
}
