import * as THREE from 'three';
import type { PlayerController } from '../player/PlayerController';
import { createBearMesh } from './ItemMesh';
import { createPadVisual } from './PadVisual';

export class ToyShelf {
  public readonly shopperPickupPos = new THREE.Vector3(5.2, 0, -0.35);

  private readonly dropPadPos = new THREE.Vector3(3.4, 0, -2.0);
  private readonly padRadius = 1.2;
  private readonly maxCapacity = 8;
  private readonly transferCooldown = 0.14;

  private readonly shelfPos = new THREE.Vector3(5.2, 0, -2.0);
  private readonly bears: THREE.Group[] = [];
  private readonly slotOffsets: THREE.Vector3[] = [];
  private transferTimer = 0;

  constructor(scene: THREE.Scene) {
    const shelfGroup = new THREE.Group();
    shelfGroup.position.copy(this.shelfPos);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0xa47148, roughness: 0.75 });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a24c,
      metalness: 0.7,
      roughness: 0.3,
    });

    // Rounded side posts with brass finials
    const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.85, 12);
    const finialGeo = new THREE.SphereGeometry(0.13, 10, 10);
    for (const px of [-1.35, 1.35]) {
      for (const pz of [-0.36, 0.36]) {
        const post = new THREE.Mesh(postGeo, woodMat);
        post.position.set(px, 0.925, pz);
        post.castShadow = true;
        shelfGroup.add(post);

        const finial = new THREE.Mesh(finialGeo, brassMat);
        finial.position.set(px, 1.9, pz);
        shelfGroup.add(finial);
      }
    }

    // Two shelf planks
    const plankGeo = new THREE.BoxGeometry(2.74, 0.12, 0.88);
    const bottomPlank = new THREE.Mesh(plankGeo, woodMat);
    bottomPlank.position.set(0, 0.45, 0);
    bottomPlank.castShadow = true;
    bottomPlank.receiveShadow = true;
    shelfGroup.add(bottomPlank);

    const topPlank = new THREE.Mesh(plankGeo, woodMat);
    topPlank.position.set(0, 1.25, 0);
    topPlank.castShadow = true;
    topPlank.receiveShadow = true;
    shelfGroup.add(topPlank);

    scene.add(shelfGroup);

    // Precompute 8 display slot positions (4 bottom, 4 top)
    const xCols = [-0.95, -0.32, 0.32, 0.95];
    const yRows = [0.51, 1.31];
    for (const y of yRows) {
      for (const x of xCols) {
        this.slotOffsets.push(
          new THREE.Vector3(this.shelfPos.x + x, y, this.shelfPos.z),
        );
      }
    }

    // Player drop pad
    const dropPad = createPadVisual(0xf59e0b, 1.0);
    dropPad.position.copy(this.dropPadPos);
    scene.add(dropPad);
  }

  public update(dt: number, scene: THREE.Scene, player: PlayerController): void {
    this.transferTimer = Math.max(0, this.transferTimer - dt);

    if (
      player.getPosition().distanceTo(this.dropPadPos) <= this.padRadius &&
      this.transferTimer <= 0 &&
      this.bears.length < this.maxCapacity
    ) {
      if (player.popItem('fluffy_bear')) {
        const bear = createBearMesh('fluffy_bear');
        const slot = this.slotOffsets[this.bears.length];
        bear.position.copy(slot);
        scene.add(bear);
        this.bears.push(bear);
        this.transferTimer = this.transferCooldown;
      }
    }
  }

  public hasBear(): boolean {
    return this.bears.length > 0;
  }

  public takeBear(scene: THREE.Scene): boolean {
    if (this.bears.length === 0) return false;
    const removed = this.bears.pop();
    if (removed) scene.remove(removed);
    return true;
  }
}
