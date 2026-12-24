import * as THREE from 'three';
import type { PlayerController } from '../player/PlayerController';
import { createBearMesh, getBearStackHeight } from './ItemMesh';
import { createPadVisual } from './PadVisual';

export class PlushPress {
  private readonly padPos = new THREE.Vector3(-4.8, 0, -1.6);
  private readonly padRadius = 1.25;
  private readonly maxPadItems = 6;
  private readonly spawnInterval = 2.0;
  private readonly transferCooldown = 0.14;

  private readonly padItems: THREE.Group[] = [];
  private readonly pressHead: THREE.Mesh;
  private spawnTimer = 0;
  private transferTimer = 0;

  constructor(scene: THREE.Scene) {
    const machinePos = new THREE.Vector3(-4.8, 0, -3.6);
    const machine = new THREE.Group();
    machine.position.copy(machinePos);

    const roseMat = new THREE.MeshStandardMaterial({ color: 0xf4a5c1, roughness: 0.75 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef6e4, roughness: 0.75 });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a24c,
      metalness: 0.7,
      roughness: 0.3,
    });

    // Rounded cylindrical base & cream platen
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.12, 0.68, 22), roseMat);
    base.position.y = 0.34;
    base.castShadow = true;
    base.receiveShadow = true;
    machine.add(base);

    const platen = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.1, 20), creamMat);
    platen.position.y = 0.72;
    platen.receiveShadow = true;
    machine.add(platen);

    const pillarGeo = new THREE.CylinderGeometry(0.12, 0.12, 1.35, 12);
    const pillarL = new THREE.Mesh(pillarGeo, brassMat);
    pillarL.position.set(-0.82, 1.25, 0);
    pillarL.castShadow = true;
    machine.add(pillarL);

    const pillarR = new THREE.Mesh(pillarGeo, brassMat);
    pillarR.position.set(0.82, 1.25, 0);
    pillarR.castShadow = true;
    machine.add(pillarR);

    const topBeam = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 1.65, 8, 12), creamMat);
    topBeam.rotation.z = Math.PI / 2;
    topBeam.position.set(0, 1.92, 0);
    topBeam.castShadow = true;
    machine.add(topBeam);

    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 8, 18), brassMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(0, 2.22, 0);
    wheel.castShadow = true;
    machine.add(wheel);

    this.pressHead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.66, 0.24, 18),
      new THREE.MeshStandardMaterial({ color: 0xe67da3, roughness: 0.75 }),
    );
    this.pressHead.position.set(0, 1.35, 0);
    this.pressHead.castShadow = true;
    machine.add(this.pressHead);

    scene.add(machine);

    // Pickup pad
    const pad = createPadVisual(0xff77b7, 1.05);
    pad.position.copy(this.padPos);
    scene.add(pad);

    // Start with 1 flat bear ready on the pad
    this.spawnFlatBear(scene);
  }

  public update(dt: number, scene: THREE.Scene, player: PlayerController): void {
    // Auto-spawn flat pink bears every 2 seconds
    if (this.padItems.length < this.maxPadItems) {
      this.spawnTimer += dt;
      // Subtle press animation near spawn time
      const phase = this.spawnTimer / this.spawnInterval;
      this.pressHead.position.y = phase > 0.75 ? 0.92 : 1.35;

      if (this.spawnTimer >= this.spawnInterval) {
        this.spawnTimer -= this.spawnInterval;
        this.spawnFlatBear(scene);
      }
    } else {
      this.spawnTimer = 0;
      this.pressHead.position.y = 1.35;
    }

    // Transfer to player when standing on pickup pad
    this.transferTimer = Math.max(0, this.transferTimer - dt);
    const dist = player.getPosition().distanceTo(this.padPos);
    if (dist <= this.padRadius && this.transferTimer <= 0 && this.padItems.length > 0) {
      if (player.pushItem('flat_bear')) {
        const popped = this.padItems.pop();
        if (popped) scene.remove(popped);
        this.transferTimer = this.transferCooldown;
      }
    }
  }

  private spawnFlatBear(scene: THREE.Scene): void {
    const bear = createBearMesh('flat_bear');
    const y = this.padItems.length * getBearStackHeight('flat_bear');
    bear.position.set(this.padPos.x, y, this.padPos.z);
    scene.add(bear);
    this.padItems.push(bear);
  }
}
