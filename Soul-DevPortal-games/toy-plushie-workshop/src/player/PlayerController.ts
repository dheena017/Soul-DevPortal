import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createBearMesh, getBearStackHeight, type BearType } from '../economy/ItemMesh';
import type { FloatingJoystick } from '../ui/FloatingJoystick';
import type { WorldBounds } from '../world/WorkshopWorld';

interface StackedItem {
  type: BearType;
  mesh: THREE.Group;
}

export class PlayerController {
  public readonly group: THREE.Group;
  public readonly maxStack = 8;

  private readonly moveSpeed = 6.6;
  private readonly stackRoot: THREE.Group;
  private readonly bodyVisual: THREE.Group;
  private readonly stack: StackedItem[] = [];
  private readonly keysPressed = new Set<string>();
  private readonly joystick: FloatingJoystick;
  private readonly bounds: WorldBounds;

  private currentYaw = 0;
  private swayVelocity = 0;
  private swayValue = 0;
  private walkPhase = 0;
  private moved = false;
  private onItemChange: ((kind: 'pickup' | 'drop') => void) | null = null;

  // Isometric basis vectors in XZ (camera sits at +X, +Y, +Z looking at origin)
  private readonly isoForward = new THREE.Vector3(-1, 0, -1).normalize();
  private readonly isoRight = new THREE.Vector3(1, 0, -1).normalize();
  private readonly moveDir = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    joystick: FloatingJoystick,
    bounds: WorldBounds,
  ) {
    this.joystick = joystick;
    this.bounds = bounds;

    this.group = new THREE.Group();
    this.group.position.set(0, 0, 1.5);
    scene.add(this.group);

    this.bodyVisual = new THREE.Group();
    this.group.add(this.bodyVisual);

    this.stackRoot = new THREE.Group();
    this.stackRoot.position.set(0, 0.6, -0.45);
    this.group.add(this.stackRoot);

    this.buildCharacterMesh();
    this.loadElfModel();

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }

  public getPosition(): THREE.Vector3 {
    return this.group.position;
  }

  public getStackCount(): number {
    return this.stack.length;
  }

  public canPush(): boolean {
    return this.stack.length < this.maxStack;
  }

  public hasMoved(): boolean {
    return this.moved;
  }

  public setItemChangeCallback(cb: (kind: 'pickup' | 'drop') => void): void {
    this.onItemChange = cb;
  }

  public pushItem(type: BearType): boolean {
    if (!this.canPush()) return false;
    const mesh = createBearMesh(type);
    this.stackRoot.add(mesh);
    this.stack.push({ type, mesh });
    this.layoutStack();
    this.onItemChange?.('pickup');
    return true;
  }

  public hasItem(type: BearType): boolean {
    return this.stack.some((item) => item.type === type);
  }

  public popItem(type: BearType): boolean {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      if (this.stack[i].type === type) {
        const [removed] = this.stack.splice(i, 1);
        this.stackRoot.remove(removed.mesh);
        this.layoutStack();
        this.onItemChange?.('drop');
        return true;
      }
    }
    return false;
  }

  public update(dt: number): void {
    const input = this.readInput();
    const inputMag = Math.hypot(input.x, input.y);

    let turnRate = 0;

    if (inputMag > 0.05) {
      this.moved = true;
      this.walkPhase += dt * 13 * Math.min(1, inputMag);
      this.bodyVisual.position.y = Math.abs(Math.sin(this.walkPhase)) * 0.09;

      this.moveDir
        .set(0, 0, 0)
        .addScaledVector(this.isoRight, input.x)
        .addScaledVector(this.isoForward, -input.y);

      if (this.moveDir.lengthSq() > 0.0001) {
        this.moveDir.normalize();
        const speedFactor = Math.min(1, inputMag);

        this.group.position.addScaledVector(
          this.moveDir,
          this.moveSpeed * speedFactor * dt,
        );
        this.group.position.x = THREE.MathUtils.clamp(
          this.group.position.x,
          this.bounds.minX,
          this.bounds.maxX,
        );
        this.group.position.z = THREE.MathUtils.clamp(
          this.group.position.z,
          this.bounds.minZ,
          this.bounds.maxZ,
        );

        const targetYaw = Math.atan2(this.moveDir.x, this.moveDir.z);
        const deltaAngle = this.shortestAngleDiff(this.currentYaw, targetYaw);
        const rotAlpha = 1 - Math.exp(-14 * dt);
        const step = deltaAngle * rotAlpha;
        this.currentYaw += step;
        this.group.rotation.y = this.currentYaw;

        turnRate = THREE.MathUtils.clamp(step / Math.max(dt, 0.001), -12, 12);
      }
    } else {
      this.bodyVisual.position.y *= Math.max(0, 1 - 12 * dt);
    }

    this.updateStackSway(turnRate, inputMag, dt);
  }

  private buildCharacterMesh(): void {
    // Ground contact shadow ring
    const shadowRing = new THREE.Mesh(
      new THREE.CircleGeometry(0.52, 24),
      new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      }),
    );
    shadowRing.rotation.x = -Math.PI / 2;
    shadowRing.position.y = 0.015;
    this.group.add(shadowRing);

    const tunicMat = new THREE.MeshStandardMaterial({ color: 0x5b8fd9, roughness: 0.75 });
    const apronMat = new THREE.MeshStandardMaterial({ color: 0xfef6e4, roughness: 0.75 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde2c8, roughness: 0.75 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xd96b6b, roughness: 0.75 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.75 });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a24c,
      metalness: 0.7,
      roughness: 0.3,
    });

    // Rounded boots
    const bootGeo = new THREE.CapsuleGeometry(0.11, 0.12, 6, 10);
    const bootL = new THREE.Mesh(bootGeo, bootMat);
    bootL.position.set(-0.15, 0.13, 0.02);
    bootL.castShadow = true;
    this.bodyVisual.add(bootL);

    const bootR = new THREE.Mesh(bootGeo, bootMat);
    bootR.position.set(0.15, 0.13, 0.02);
    bootR.castShadow = true;
    this.bodyVisual.add(bootR);

    // Rounded capsule torso
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.32, 0.42, 8, 16),
      tunicMat,
    );
    torso.position.y = 0.62;
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.bodyVisual.add(torso);

    // Apron front + brass buckle
    const apron = new THREE.Mesh(
      new THREE.CylinderGeometry(0.33, 0.35, 0.44, 16, 1, false, -Math.PI * 0.35, Math.PI * 0.7),
      apronMat,
    );
    apron.position.set(0, 0.54, 0.02);
    this.bodyVisual.add(apron);

    const buckle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12), brassMat);
    buckle.rotation.x = Math.PI / 2;
    buckle.position.set(0, 0.56, 0.34);
    this.bodyVisual.add(buckle);

    // Rounded arms
    const armGeo = new THREE.CapsuleGeometry(0.09, 0.28, 6, 10);
    const armL = new THREE.Mesh(armGeo, tunicMat);
    armL.position.set(-0.4, 0.64, 0);
    armL.rotation.z = 0.22;
    armL.castShadow = true;
    this.bodyVisual.add(armL);

    const armR = new THREE.Mesh(armGeo, tunicMat);
    armR.position.set(0.4, 0.64, 0);
    armR.rotation.z = -0.22;
    armR.castShadow = true;
    this.bodyVisual.add(armR);

    // Sphere head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 14), skinMat);
    head.position.y = 1.24;
    head.castShadow = true;
    this.bodyVisual.add(head);

    // Cozy workshop cap + pom-pom
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.44, 14), capMat);
    cap.position.set(0, 1.56, -0.04);
    cap.rotation.x = -0.18;
    cap.castShadow = true;
    this.bodyVisual.add(cap);

    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), apronMat);
    pom.position.set(0, 1.77, -0.09);
    this.bodyVisual.add(pom);

    // Eyes (facing +Z local forward)
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
    const eyeGeo = new THREE.SphereGeometry(0.042, 8, 8);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.1, 1.27, 0.24);
    this.bodyVisual.add(eyeL);

    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.1, 1.27, 0.24);
    this.bodyVisual.add(eyeR);
  }

  private loadElfModel(): void {
    const loader = new GLTFLoader();
    loader.load(
      '/models/elf.glb',
      (gltf) => {
        const model = gltf.scene;

        // Normalize scale to ~1.85 units tall and rest feet at y = 0
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const targetHeight = 1.85;
        const scale = size.y > 0 ? targetHeight / size.y : 1;
        model.scale.setScalar(scale);

        // Recompute bounds after scaling so feet sit cleanly on y = 0
        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);

        model.position.x -= scaledCenter.x;
        model.position.z -= scaledCenter.z;
        model.position.y -= scaledBox.min.y;

        model.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });

        this.bodyVisual.clear();
        this.bodyVisual.add(model);
      },
      undefined,
      (err) => {
        console.warn('Failed to load /models/elf.glb, keeping procedural character:', err);
      },
    );
  }

  private readInput(): { x: number; y: number } {
    let kx = 0;
    let ky = 0;
    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) ky -= 1;
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) ky += 1;
    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) kx -= 1;
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) kx += 1;

    if (kx !== 0 || ky !== 0) {
      const len = Math.hypot(kx, ky);
      return { x: kx / len, y: ky / len };
    }

    return this.joystick.getVector();
  }

  private layoutStack(): void {
    let y = 0;
    for (const item of this.stack) {
      item.mesh.position.set(0, y, 0);
      y += getBearStackHeight(item.type);
    }
  }

  private updateStackSway(turnRate: number, moveMag: number, dt: number): void {
    // Spring-damper for subtle sway when turning
    const targetSway = THREE.MathUtils.clamp(-turnRate * 0.06, -0.5, 0.5);
    const stiffness = 65;
    const damping = 10;
    const accel = (targetSway - this.swayValue) * stiffness - this.swayVelocity * damping;
    this.swayVelocity += accel * dt;
    this.swayValue += this.swayVelocity * dt;

    const backwardTilt = Math.min(1, moveMag) * 0.03;

    for (let i = 0; i < this.stack.length; i++) {
      const mesh = this.stack[i].mesh;
      const heightFactor = (i + 1) / this.maxStack;
      mesh.position.x = this.swayValue * heightFactor * 0.45;
      mesh.position.z = -backwardTilt * heightFactor * 0.8;
      mesh.rotation.z = -this.swayValue * heightFactor * 0.32;
      mesh.rotation.x = -backwardTilt * heightFactor * 1.4;
    }
  }

  private shortestAngleDiff(from: number, to: number): number {
    let diff = (to - from + Math.PI) % (Math.PI * 2);
    if (diff < 0) diff += Math.PI * 2;
    return diff - Math.PI;
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    this.keysPressed.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keysPressed.delete(e.code);
  };

  private readonly onBlur = (): void => {
    this.keysPressed.clear();
  };
}
