import * as THREE from 'three';
import type { PlayerController } from '../player/PlayerController';
import { createBearMesh, getBearStackHeight } from './ItemMesh';
import { createPadVisual } from './PadVisual';

export class StuffingBlower {
  private readonly inputPadPos = new THREE.Vector3(-1.5, 0, -1.5);
  private readonly outputPadPos = new THREE.Vector3(1.5, 0, -1.5);
  private readonly padRadius = 1.2;
  private readonly maxBuffer = 6;
  private readonly processDuration = 1.5;
  private readonly transferCooldown = 0.14;

  private readonly inputItems: THREE.Group[] = [];
  private readonly outputItems: THREE.Group[] = [];
  private readonly progressCanvas: HTMLCanvasElement;
  private readonly progressCtx: CanvasRenderingContext2D | null;
  private readonly progressTexture: THREE.CanvasTexture;
  private readonly progressMesh: THREE.Mesh;

  private isProcessing = false;
  private processTimer = 0;
  private inputTransferTimer = 0;
  private outputTransferTimer = 0;

  constructor(scene: THREE.Scene) {
    const machinePos = new THREE.Vector3(0, 0, -3.6);
    const machine = new THREE.Group();
    machine.position.copy(machinePos);

    const skyMat = new THREE.MeshStandardMaterial({ color: 0x8ecae6, roughness: 0.75 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef6e4, roughness: 0.75 });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a24c,
      metalness: 0.7,
      roughness: 0.3,
    });

    // Main rounded blower tank
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 1.32, 22), skyMat);
    body.position.y = 0.66;
    body.castShadow = true;
    body.receiveShadow = true;
    machine.add(body);

    // Brass collar band
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.055, 8, 24), brassMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 1.28;
    machine.add(band);

    // Fluff hopper dome on top
    const hopper = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 14), creamMat);
    hopper.position.set(0, 1.58, 0);
    hopper.castShadow = true;
    machine.add(hopper);

    // Rounded brass-trimmed nozzles
    const nozzleGeo = new THREE.CylinderGeometry(0.2, 0.24, 0.55, 14);
    const nozzleL = new THREE.Mesh(nozzleGeo, brassMat);
    nozzleL.rotation.z = Math.PI / 2;
    nozzleL.position.set(-1.1, 0.58, 0);
    nozzleL.castShadow = true;
    machine.add(nozzleL);

    const nozzleR = new THREE.Mesh(nozzleGeo, brassMat);
    nozzleR.rotation.z = Math.PI / 2;
    nozzleR.position.set(1.1, 0.58, 0);
    nozzleR.castShadow = true;
    machine.add(nozzleR);

    scene.add(machine);

    // Input & Output pads
    const inPad = createPadVisual(0xff77b7, 1.0);
    inPad.position.copy(this.inputPadPos);
    scene.add(inPad);

    const outPad = createPadVisual(0xa46434, 1.0);
    outPad.position.copy(this.outputPadPos);
    scene.add(outPad);

    // 3D Progress Ring (floating above the blower)
    this.progressCanvas = document.createElement('canvas');
    this.progressCanvas.width = 128;
    this.progressCanvas.height = 128;
    this.progressCtx = this.progressCanvas.getContext('2d');
    this.progressTexture = new THREE.CanvasTexture(this.progressCanvas);
    this.progressTexture.colorSpace = THREE.SRGBColorSpace;

    const ringPlane = new THREE.PlaneGeometry(1.35, 1.35);
    const ringMat = new THREE.MeshBasicMaterial({
      map: this.progressTexture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.progressMesh = new THREE.Mesh(ringPlane, ringMat);
    this.progressMesh.position.set(0, 2.35, 0.3);
    this.progressMesh.rotation.x = -Math.PI / 6;
    this.progressMesh.visible = false;
    scene.add(this.progressMesh);
  }

  public hasOutputItems(): boolean {
    return this.outputItems.length > 0;
  }

  public update(dt: number, scene: THREE.Scene, player: PlayerController): void {
    const playerPos = player.getPosition();

    // 1. Accept flat bears from player on input pad
    this.inputTransferTimer = Math.max(0, this.inputTransferTimer - dt);
    if (
      playerPos.distanceTo(this.inputPadPos) <= this.padRadius &&
      this.inputTransferTimer <= 0 &&
      this.inputItems.length < this.maxBuffer
    ) {
      if (player.popItem('flat_bear')) {
        const bear = createBearMesh('flat_bear');
        const y = this.inputItems.length * getBearStackHeight('flat_bear');
        bear.position.set(this.inputPadPos.x, y, this.inputPadPos.z);
        scene.add(bear);
        this.inputItems.push(bear);
        this.inputTransferTimer = this.transferCooldown;
      }
    }

    // 2. Process 1 flat bear into 1 fluffy bear over 1.5s
    if (!this.isProcessing) {
      if (this.inputItems.length > 0 && this.outputItems.length < this.maxBuffer) {
        const popped = this.inputItems.pop();
        if (popped) scene.remove(popped);
        this.isProcessing = true;
        this.processTimer = 0;
        this.progressMesh.visible = true;
        this.drawProgressRing(0);
      }
    } else {
      this.processTimer += dt;
      const ratio = Math.min(1, this.processTimer / this.processDuration);
      this.drawProgressRing(ratio);

      if (this.processTimer >= this.processDuration) {
        this.isProcessing = false;
        this.processTimer = 0;
        this.progressMesh.visible = false;

        const fluffy = createBearMesh('fluffy_bear');
        const y = this.outputItems.length * getBearStackHeight('fluffy_bear');
        fluffy.position.set(this.outputPadPos.x, y, this.outputPadPos.z);
        scene.add(fluffy);
        this.outputItems.push(fluffy);
      }
    }

    // 3. Give fluffy bears to player on output pad
    this.outputTransferTimer = Math.max(0, this.outputTransferTimer - dt);
    if (
      playerPos.distanceTo(this.outputPadPos) <= this.padRadius &&
      this.outputTransferTimer <= 0 &&
      this.outputItems.length > 0
    ) {
      if (player.pushItem('fluffy_bear')) {
        const popped = this.outputItems.pop();
        if (popped) scene.remove(popped);
        this.outputTransferTimer = this.transferCooldown;
      }
    }
  }

  private drawProgressRing(ratio: number): void {
    const ctx = this.progressCtx;
    if (!ctx) return;

    ctx.clearRect(0, 0, 128, 128);

    // Background track
    ctx.beginPath();
    ctx.arc(64, 64, 46, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = 14;
    ctx.stroke();

    // Active progress arc
    ctx.beginPath();
    const start = -Math.PI / 2;
    ctx.arc(64, 64, 46, start, start + Math.PI * 2 * ratio);
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.stroke();

    this.progressTexture.needsUpdate = true;
  }
}
