import * as THREE from 'three';
import type { PlayerController } from '../player/PlayerController';
import { createBearMesh, createCoinMesh } from './ItemMesh';
import type { ToyShelf } from './ToyShelf';

type ShopperState =
  | 'WALK_TO_SHELF'
  | 'WAIT_AT_SHELF'
  | 'WALK_TO_CHECKOUT'
  | 'PAYING'
  | 'EXITING';

interface ShopperAgent {
  group: THREE.Group;
  state: ShopperState;
  stateTimer: number;
  carriedBear: THREE.Group | null;
}

interface FloorCoin {
  mesh: THREE.Group;
  value: number;
  spawnTime: number;
}

export class ShopperManager {
  private readonly entrancePos = new THREE.Vector3(5.5, 0, 7.6);
  private readonly checkoutSpot = new THREE.Vector3(2.8, 0, 2.3);
  private readonly coinDropCenter = new THREE.Vector3(0.1, 0, 3.6);
  private readonly maxShoppers = 3;
  private readonly spawnInterval = 3.5;
  private readonly walkSpeed = 3.3;

  private readonly shoppers: ShopperAgent[] = [];
  private readonly floorCoins: FloorCoin[] = [];
  private spawnTimer = 1.8;
  private elapsed = 0;

  constructor(scene: THREE.Scene) {
    // Checkout counter visual (pastel mint + wood + brass register)
    const counter = new THREE.Group();
    counter.position.set(1.8, 0, 3.6);

    const deskMat = new THREE.MeshStandardMaterial({ color: 0x84c7ae, roughness: 0.75 });
    const topMat = new THREE.MeshStandardMaterial({ color: 0xfef6e4, roughness: 0.75 });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a24c,
      metalness: 0.7,
      roughness: 0.3,
    });

    const desk = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.95, 20), deskMat);
    desk.scale.set(1.15, 1, 0.75);
    desk.position.y = 0.475;
    desk.castShadow = true;
    desk.receiveShadow = true;
    counter.add(desk);

    const counterTop = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.12, 20), topMat);
    counterTop.scale.set(1.15, 1, 0.75);
    counterTop.position.y = 0.98;
    counterTop.castShadow = true;
    counter.add(counterTop);

    const register = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.32, 0.36), brassMat);
    register.position.set(0.25, 1.2, 0);
    register.castShadow = true;
    counter.add(register);

    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), brassMat);
    bell.position.set(-0.35, 1.08, 0.1);
    counter.add(bell);

    scene.add(counter);
  }

  public hasFloorCoins(): boolean {
    return this.floorCoins.length > 0;
  }

  public update(
    dt: number,
    scene: THREE.Scene,
    shelf: ToyShelf,
    player: PlayerController,
    onCoinsCollected: (amount: number, worldPos: THREE.Vector3) => void,
  ): void {
    this.elapsed += dt;

    // Spawn shoppers periodically
    if (this.shoppers.length < this.maxShoppers) {
      this.spawnTimer += dt;
      if (this.spawnTimer >= this.spawnInterval) {
        this.spawnTimer = 0;
        this.spawnShopper(scene);
      }
    }

    // Update shoppers
    for (let i = this.shoppers.length - 1; i >= 0; i--) {
      const shopper = this.shoppers[i];
      switch (shopper.state) {
        case 'WALK_TO_SHELF': {
          if (this.moveToward(shopper.group, shelf.shopperPickupPos, dt)) {
            shopper.state = 'WAIT_AT_SHELF';
          }
          break;
        }
        case 'WAIT_AT_SHELF': {
          if (shelf.hasBear() && shelf.takeBear(scene)) {
            const bear = createBearMesh('fluffy_bear');
            bear.position.set(0, 1.05, 0.45);
            bear.scale.setScalar(0.85);
            shopper.group.add(bear);
            shopper.carriedBear = bear;
            shopper.state = 'WALK_TO_CHECKOUT';
          }
          break;
        }
        case 'WALK_TO_CHECKOUT': {
          if (this.moveToward(shopper.group, this.checkoutSpot, dt)) {
            shopper.state = 'PAYING';
            shopper.stateTimer = 0.45;
          }
          break;
        }
        case 'PAYING': {
          shopper.stateTimer -= dt;
          if (shopper.stateTimer <= 0) {
            this.dropGoldCoins(scene, 2, 5);
            shopper.state = 'EXITING';
          }
          break;
        }
        case 'EXITING': {
          if (this.moveToward(shopper.group, this.entrancePos, dt)) {
            scene.remove(shopper.group);
            this.shoppers.splice(i, 1);
          }
          break;
        }
      }
    }

    // Animate & collect floor coins
    const playerPos = player.getPosition();
    for (let i = this.floorCoins.length - 1; i >= 0; i--) {
      const coin = this.floorCoins[i];
      coin.mesh.rotation.y += 3.2 * dt;
      coin.mesh.position.y = 0.24 + Math.sin(this.elapsed * 4 + coin.spawnTime) * 0.06;

      if (playerPos.distanceTo(coin.mesh.position) <= 1.35) {
        const collectedPos = coin.mesh.position.clone();
        scene.remove(coin.mesh);
        this.floorCoins.splice(i, 1);
        onCoinsCollected(coin.value, collectedPos);
      }
    }
  }

  private spawnShopper(scene: THREE.Scene): void {
    const group = new THREE.Group();
    const jacketColors = [0x74c69d, 0xb892ff, 0xf4a261, 0xf497b6];
    const color = jacketColors[Math.floor(Math.random() * jacketColors.length)];

    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.28, 0.42, 8, 14),
      new THREE.MeshStandardMaterial({ color, roughness: 0.75 }),
    );
    body.position.y = 0.49;
    body.castShadow = true;
    group.add(body);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.25, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xfde2c8, roughness: 0.75 }),
    );
    head.position.y = 1.12;
    head.castShadow = true;
    group.add(head);

    group.position.copy(this.entrancePos);
    scene.add(group);

    this.shoppers.push({
      group,
      state: 'WALK_TO_SHELF',
      stateTimer: 0,
      carriedBear: null,
    });
  }

  private moveToward(
    obj: THREE.Group,
    target: THREE.Vector3,
    dt: number,
  ): boolean {
    const dx = target.x - obj.position.x;
    const dz = target.z - obj.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.12) {
      obj.position.x = target.x;
      obj.position.z = target.z;
      return true;
    }

    const step = Math.min(dist, this.walkSpeed * dt);
    obj.position.x += (dx / dist) * step;
    obj.position.z += (dz / dist) * step;
    obj.rotation.y = Math.atan2(dx, dz);
    return false;
  }

  private dropGoldCoins(scene: THREE.Scene, count: number, valueEach: number): void {
    for (let i = 0; i < count; i++) {
      const coin = createCoinMesh();
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.25 + Math.random() * 0.55;
      coin.position.set(
        this.coinDropCenter.x + Math.cos(angle) * radius,
        0.24,
        this.coinDropCenter.z + Math.sin(angle) * radius,
      );
      coin.rotation.x = Math.PI / 2;
      scene.add(coin);

      this.floorCoins.push({
        mesh: coin,
        value: valueEach,
        spawnTime: this.elapsed + i * 0.5,
      });
    }
  }
}
