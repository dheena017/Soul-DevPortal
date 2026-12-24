import * as THREE from 'three';
import { HazardId } from '../engine/config.ts';

export class HazardVisuals {
  public readonly group = new THREE.Group();
  public readonly clickableRoots: THREE.Object3D[] = [];

  private activeId: HazardId | null = null;
  private antsGroup = new THREE.Group();
  private antActors: THREE.Group[] = [];

  private pigeonsGroup = new THREE.Group();
  private pigeonActors: Array<{ root: THREE.Group; leftWing: THREE.Mesh; rightWing: THREE.Mesh; phase: number }> = [];

  private windGroup = new THREE.Group();
  private windRibbons: THREE.Mesh[] = [];

  private rainGroup = new THREE.Group();
  private rainDrops: THREE.Points;
  private shieldDome: THREE.Mesh;

  private flareGroup = new THREE.Group();
  private flareBeam: THREE.Mesh;

  constructor() {
    this.buildAnts();
    this.buildPigeons();
    this.buildWind();
    this.rainDrops = this.buildRain();
    this.shieldDome = this.buildShieldDome();
    this.flareBeam = this.buildSolarFlare();

    this.group.add(this.antsGroup, this.pigeonsGroup, this.windGroup, this.rainGroup, this.shieldDome, this.flareGroup);
    this.setHazard(null, false);
  }

  private buildAnts(): void {
    const antMat = new THREE.MeshStandardMaterial({ color: '#1b1411', roughness: 0.4 });
    const grainMat = new THREE.MeshStandardMaterial({ color: '#faf8f0', roughness: 0.5 });
    for (let i = 0; i < 6; i++) {
      const ant = new THREE.Group();
      ant.name = 'hazard_ant';
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), antMat);
      head.position.x = 0.22;
      const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), antMat);
      const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), antMat);
      abdomen.position.x = -0.24;
      const carried = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), grainMat);
      carried.scale.set(1.5, 0.85, 0.85);
      carried.position.set(0.32, 0.18, 0);
      // Invisible larger hitbox for easy tapping
      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 8, 8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hit.name = 'hazard_ant';
      ant.add(head, thorax, abdomen, carried, hit);
      ant.position.set(-4.2 + i * 0.42, 0.18, 1.85 + Math.sin(i) * 0.25);
      ant.rotation.y = Math.PI;
      this.antsGroup.add(ant);
      this.antActors.push(ant);
      this.clickableRoots.push(ant);
    }
  }

  private buildPigeons(): void {
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#7c8ea0', roughness: 0.6 });
    const wingMat = new THREE.MeshStandardMaterial({ color: '#4d5c6e', roughness: 0.65 });
    const beakMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.4 });
    for (let i = 0; i < 3; i++) {
      const root = new THREE.Group();
      root.name = 'hazard_pigeon';
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), bodyMat);
      body.scale.set(1.3, 0.85, 0.8);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), bodyMat);
      head.position.set(0.42, 0.24, 0);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 6), beakMat);
      beak.rotation.z = -Math.PI / 2;
      beak.position.set(0.68, 0.22, 0);

      const wingGeo = new THREE.BoxGeometry(0.52, 0.08, 0.88);
      const leftWing = new THREE.Mesh(wingGeo, wingMat);
      leftWing.position.set(0, 0.12, 0.52);
      const rightWing = new THREE.Mesh(wingGeo, wingMat);
      rightWing.position.set(0, 0.12, -0.52);

      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(1.0, 8, 8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hit.name = 'hazard_pigeon';

      root.add(body, head, beak, leftWing, rightWing, hit);
      this.pigeonsGroup.add(root);
      this.pigeonActors.push({ root, leftWing, rightWing, phase: i * 2.1 });
      this.clickableRoots.push(root);
    }
  }

  private buildWind(): void {
    const ribbonMat = new THREE.MeshBasicMaterial({
      color: '#e0f7ff',
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.18), ribbonMat);
      m.position.set(-4 + (i % 3) * 3.5, 1.4 + i * 0.55, -1.6 + (i % 2) * 3.2);
      this.windGroup.add(m);
      this.windRibbons.push(m);
    }
  }

  private buildRain(): THREE.Points {
    // Dark storm cloud cluster overhead
    const cloudMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.9 });
    for (let i = 0; i < 5; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(1.3 + (i % 2) * 0.35, 14, 12), cloudMat);
      puff.position.set(-2.2 + i * 1.15, 5.8 + (i % 2) * 0.3, -0.3 + (i % 2) * 0.5);
      this.rainGroup.add(puff);
    }

    const count = 240;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 11;
      pos[i * 3 + 1] = Math.random() * 6;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 6;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: '#a5d8ff',
      size: 0.18,
      transparent: true,
      opacity: 0.78,
    });
    const pts = new THREE.Points(geo, mat);
    this.rainGroup.add(pts);
    return pts;
  }

  private buildShieldDome(): THREE.Mesh {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(5.6, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshBasicMaterial({
        color: '#00e5ff',
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    dome.position.set(0, -0.1, 0);
    return dome;
  }

  private buildSolarFlare(): THREE.Mesh {
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 14, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#ff3b3b',
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    beam.rotation.z = Math.PI / 2;
    beam.position.set(0, 2.2, 0);
    this.flareGroup.add(beam);
    return beam;
  }

  public setHazard(id: HazardId | null, shielded: boolean): void {
    this.activeId = id;
    this.antsGroup.visible = id === 'ants';
    this.pigeonsGroup.visible = id === 'pigeons';
    this.windGroup.visible = id === 'wind';
    this.rainGroup.visible = id === 'rain';
    this.flareGroup.visible = id === 'solar_flare';
    this.shieldDome.visible = shielded && (id === 'wind' || id === 'rain');
  }

  public update(dt: number, elapsed: number): void {
    if (this.activeId === 'ants') {
      this.antActors.forEach((ant, i) => {
        const march = ((elapsed * 0.8 + i * 0.55) % 3.6);
        ant.position.x = -3.1 - march;
        ant.position.z = 1.6 + Math.sin(elapsed * 8 + i) * 0.08;
        ant.position.y = 0.16 + Math.abs(Math.sin(elapsed * 14 + i)) * 0.05;
      });
    } else if (this.activeId === 'pigeons') {
      for (const p of this.pigeonActors) {
        const a = elapsed * 1.45 + p.phase;
        p.root.position.set(Math.cos(a) * 4.2, 2.4 + Math.sin(a * 2) * 0.85, Math.sin(a) * 2.1);
        p.root.rotation.y = -a - Math.PI / 2;
        const flap = Math.sin(elapsed * 18 + p.phase) * 0.65;
        p.leftWing.rotation.x = flap;
        p.rightWing.rotation.x = -flap;
      }
    } else if (this.activeId === 'wind') {
      this.windRibbons.forEach((r, i) => {
        r.position.z = -3.5 + ((elapsed * 4.5 + i * 1.4) % 7.0);
        r.rotation.y = Math.sin(elapsed * 2 + i) * 0.15;
      });
    } else if (this.activeId === 'rain') {
      const attr = this.rainDrops.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - dt * 9.5;
        if (y < 0) y = 5.8;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    } else if (this.activeId === 'solar_flare') {
      const pulse = 0.85 + Math.sin(elapsed * 18) * 0.35;
      this.flareBeam.scale.set(pulse, 1, pulse);
      this.flareBeam.position.y = 2.0 + Math.sin(elapsed * 6) * 0.35;
    }
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        const m = obj.material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else m.dispose();
      }
    });
  }
}
