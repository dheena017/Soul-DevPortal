import * as THREE from 'three';

interface WorkerActor {
  root: THREE.Group;
  loadMesh: THREE.Mesh;
  phase: number;
  speed: number;
  laneZ: number;
}

/**
 * Physical 3D Auto-Scoopers & Auto-Droppers traveling left-to-right carrying visible rice loads.
 */
export class AutoWorkerVisuals {
  public readonly group = new THREE.Group();
  private workers: WorkerActor[] = [];
  private bodyMat: THREE.MeshStandardMaterial;
  private accentMat: THREE.MeshStandardMaterial;
  private riceMat: THREE.MeshStandardMaterial;
  private sourcePos = new THREE.Vector3(-3.3, 0, 0);
  private targetPos = new THREE.Vector3(3.3, 0, 0);

  constructor() {
    this.bodyMat = new THREE.MeshStandardMaterial({ color: '#e6b84c', roughness: 0.35, metalness: 0.55 });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: '#00e5ff',
      emissive: '#00e5ff',
      emissiveIntensity: 0.65,
    });
    this.riceMat = new THREE.MeshStandardMaterial({ color: '#faf8f0', roughness: 0.52 });
  }

  public setAnchors(source: THREE.Vector3, target: THREE.Vector3): void {
    this.sourcePos.copy(source);
    this.targetPos.copy(target);
  }

  public syncCount(scooperLevel: number, dropperLevel: number): void {
    const desired =
      scooperLevel <= 0 && dropperLevel <= 0
        ? 0
        : Math.min(6, Math.max(1, Math.floor((scooperLevel + dropperLevel) / 2) + 1));

    while (this.workers.length < desired) {
      const idx = this.workers.length;
      const root = new THREE.Group();

      // Cute stylized toy bot / loader hauler
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.52), this.bodyMat);
      chassis.position.y = 0.28;
      chassis.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), this.accentMat);
      head.position.set(0.24, 0.52, 0);
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.2, 10), this.bodyMat);
      bin.position.set(-0.14, 0.48, 0);
      const loadMesh = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), this.riceMat);
      loadMesh.scale.set(1, 0.68, 1);
      loadMesh.position.set(-0.14, 0.62, 0);
      const wheelMat = new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: 0.8 });
      for (const sx of [-0.2, 0.2]) {
        for (const sz of [-0.28, 0.28]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), wheelMat);
          w.rotation.x = Math.PI / 2;
          w.position.set(sx, 0.11, sz);
          root.add(w);
        }
      }
      root.add(chassis, head, bin, loadMesh);
      this.group.add(root);

      this.workers.push({
        root,
        loadMesh,
        phase: (idx * 0.33) % 1,
        speed: 0.26 + dropperLevel * 0.045,
        laneZ: (idx % 2 === 0 ? 1 : -1) * (1.2 + Math.floor(idx / 2) * 0.55),
      });
    }

    while (this.workers.length > desired) {
      const removed = this.workers.pop();
      if (removed) this.group.remove(removed.root);
    }

    // Update speed with dropper level
    for (const w of this.workers) {
      w.speed = Math.min(0.85, 0.25 + dropperLevel * 0.04);
    }
  }

  public update(dt: number): void {
    for (const w of this.workers) {
      w.phase = (w.phase + dt * w.speed) % 1;
      const goingRight = w.phase < 0.5;
      const leg = goingRight ? w.phase * 2 : (1 - w.phase) * 2;
      const eased = leg * leg * (3 - 2 * leg);

      const x = THREE.MathUtils.lerp(this.sourcePos.x + 0.5, this.targetPos.x - 0.6, eased);
      const y = THREE.MathUtils.lerp(this.sourcePos.y, Math.max(0, this.targetPos.y * 0.2), eased);
      w.root.position.set(x, y + 0.02, w.laneZ);
      w.root.rotation.y = goingRight ? 0 : Math.PI;
      w.loadMesh.visible = goingRight;
    }
  }

  public dispose(): void {
    this.bodyMat.dispose();
    this.accentMat.dispose();
    this.riceMat.dispose();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
  }
}
