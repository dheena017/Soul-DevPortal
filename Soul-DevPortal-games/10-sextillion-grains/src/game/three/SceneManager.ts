import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GraphicsQuality, HazardId, RiceVarietyId, ToolId } from '../engine/config.ts';
import { AutoWorkerVisuals } from '../models/AutoWorkerVisuals.ts';
import { HazardVisuals } from '../models/HazardModels.ts';
import { buildStageDiorama, StageDiorama } from '../models/StageDioramas.ts';
import { createToolModel, ToolModelInstance } from '../models/ToolModels.ts';
import { createShockwaveMaterial } from './CustomShaders.ts';
import { GrainFlowSystem } from './GrainFlowSystem.ts';
import { TextureLibrary } from './ProceduralTextures.ts';
import { RicePileMesh } from './RicePileMesh.ts';

export interface SceneCallbacks {
  onDragTransfer: (amount: number, speedNorm: number) => { gained: number; spilled: number };
  onGoldenClick: () => void;
  onHazardTap: (id: HazardId) => void;
  onUserInteract: () => void;
}

export class SceneManager {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;

  private diorama: StageDiorama | null = null;
  private sourcePile: RicePileMesh | null = null;
  private targetPile: RicePileMesh | null = null;
  private grainFlow: GrainFlowSystem;
  private hazardVisuals: HazardVisuals;
  private autoWorkers: AutoWorkerVisuals;
  private toolInstance: ToolModelInstance | null = null;
  private currentToolKey = '';

  private shockwaveMesh: THREE.Mesh;
  private shockwaveMat: THREE.ShaderMaterial;
  private shockwaveProgress = 1;

  private resizeObserver: ResizeObserver;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.0);
  private intersectPt = new THREE.Vector3();

  private isPointerDown = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private dragAccumDist = 0;
  private toolWorldPos = new THREE.Vector3(-2.6, 2.0, 0.8);
  private toolTargetPos = new THREE.Vector3(-2.6, 2.0, 0.8);
  private parallaxX = 0;
  private parallaxY = 0;

  private baseCamPos = new THREE.Vector3(0, 8.2, 12.2);
  private baseCamTarget = new THREE.Vector3(0, 0.7, 0);
  private zoomPunch = 0;
  private activeStageIndex = -1;
  private currentVariety: RiceVarietyId = 'white';
  private isRush = false;
  private activeHazard: HazardId | null = null;
  private shieldActive = false;
  private currentFill = 0.05;
  private elapsed = 0;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: SceneCallbacks, quality: GraphicsQuality) {
    this.container = container;
    this.callbacks = callbacks;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 2 : 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#2f2118');
    this.scene.fog = new THREE.Fog('#2f2118', 24, 54);

    // PBR studio environment reflections
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.55;

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 140);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.baseCamTarget);

    // Three-point stylized diorama lighting
    this.hemiLight = new THREE.HemisphereLight('#fff2dc', '#593b27', 1.0);
    this.keyLight = new THREE.DirectionalLight('#ffefd1', 2.35);
    this.keyLight.position.set(8, 14, 9);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 42;
    const d = 10;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.rimLight = new THREE.DirectionalLight('#98d8ff', 0.75);
    this.rimLight.position.set(-9, 7, -8);
    this.scene.add(this.hemiLight, this.keyLight, this.rimLight);

    // Post-processing pipeline with selective bloom + OutputPass for ACESFilmic sRGB
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      quality === 'high' ? 0.28 : quality === 'medium' ? 0.16 : 0,
      0.5,
      0.86,
    );
    this.bloomPass.enabled = quality !== 'low';
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Core dynamic systems
    this.grainFlow = new GrainFlowSystem(quality);
    this.scene.add(this.grainFlow.group);

    this.hazardVisuals = new HazardVisuals();
    this.scene.add(this.hazardVisuals.group);

    this.autoWorkers = new AutoWorkerVisuals();
    this.scene.add(this.autoWorkers.group);

    // Stage Clear Cyan Shockwave Ring
    this.shockwaveMat = createShockwaveMaterial();
    this.shockwaveMesh = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), this.shockwaveMat);
    this.shockwaveMesh.rotation.x = -Math.PI / 2;
    this.shockwaveMesh.position.y = 0.25;
    this.shockwaveMesh.visible = false;
    this.scene.add(this.shockwaveMesh);

    this.loadStage(0, false);
    this.setTool('fingers', 1);

    // Events
    const el = this.renderer.domElement;
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);

    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(container);
  }

  public setQuality(quality: GraphicsQuality): void {
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 2 : 1.5));
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.bloomPass.enabled = quality !== 'low';
    this.bloomPass.strength = quality === 'high' ? 0.28 : 0.16;
    this.grainFlow.setQuality(quality);
  }

  public loadStage(stageIndex: number, playTransition = true): void {
    if (stageIndex === this.activeStageIndex) return;
    this.activeStageIndex = stageIndex;

    // Clean old diorama & piles
    if (this.diorama) {
      this.scene.remove(this.diorama.group);
      this.diorama.dispose();
    }
    if (this.sourcePile) {
      this.scene.remove(this.sourcePile.group);
      this.sourcePile.dispose();
    }
    if (this.targetPile) {
      this.scene.remove(this.targetPile.group);
      this.targetPile.dispose();
    }

    const diorama = buildStageDiorama(stageIndex);
    this.diorama = diorama;
    this.scene.add(diorama.group);

    // Apply lighting preset
    const l = diorama.lighting;
    this.scene.background = new THREE.Color(l.bgHex);
    this.scene.fog = new THREE.Fog(l.fogHex, l.fogNear, l.fogFar);
    this.hemiLight.color.set(l.hemiSky);
    this.hemiLight.groundColor.set(l.hemiGround);
    this.hemiLight.intensity = l.hemiIntensity;
    this.keyLight.color.set(l.keyColor);
    this.keyLight.intensity = l.keyIntensity;
    this.keyLight.position.set(...l.keyPos);
    this.rimLight.color.set(l.rimColor);
    this.rimLight.intensity = l.rimIntensity;
    this.rimLight.position.set(...l.rimPos);

    this.baseCamPos.set(...diorama.cameraPos);
    this.baseCamTarget.set(...diorama.cameraTarget);

    // Build Source & Target fluffy granular rice mounds
    this.sourcePile = new RicePileMesh({
      radius: diorama.sourceRadius,
      height: diorama.sourceHeight,
      initialFill: 0.96,
      repeat: stageIndex >= 5 ? 3.5 : 2.6,
    });
    this.sourcePile.group.position.copy(diorama.sourcePos);
    this.sourcePile.setVariety(this.currentVariety, this.isRush);
    this.scene.add(this.sourcePile.group);

    this.targetPile = new RicePileMesh({
      radius: diorama.targetRadius,
      height: diorama.targetHeight,
      isSphere: diorama.targetIsSphere,
      initialFill: Math.max(0.06, this.currentFill),
      repeat: diorama.targetIsSphere ? 4.2 : 2.4,
      disableAura: !diorama.targetIsSphere,
    });
    this.targetPile.group.position.copy(diorama.targetPos);
    this.targetPile.setVariety(this.currentVariety, this.isRush);
    this.scene.add(this.targetPile.group);

    this.autoWorkers.setAnchors(diorama.sourcePos, diorama.targetPos);

    if (playTransition) {
      this.shockwaveProgress = 0;
      this.shockwaveMesh.visible = true;
      this.zoomPunch = 1.0;
    }
  }

  public setTool(toolId: ToolId, tier: 1 | 2 | 3 | 4 | 5): void {
    const key = `${toolId}_${tier}`;
    if (key === this.currentToolKey && this.toolInstance) return;
    this.currentToolKey = key;

    if (this.toolInstance) {
      this.scene.remove(this.toolInstance.group);
      this.toolInstance.dispose();
    }
    this.toolInstance = createToolModel(toolId, tier);
    this.toolInstance.group.position.copy(this.toolWorldPos);
    this.scene.add(this.toolInstance.group);
  }

  public syncState(params: {
    stageIndex: number;
    fillRatio: number;
    variety: RiceVarietyId;
    isRush: boolean;
    goldenActive: boolean;
    activeHazard: HazardId | null;
    shieldActive: boolean;
    autoScooperLevel: number;
    autoDropperLevel: number;
    toolId: ToolId;
    toolTier: 1 | 2 | 3 | 4 | 5;
  }): void {
    if (params.stageIndex !== this.activeStageIndex) {
      this.loadStage(params.stageIndex, true);
    }
    this.currentFill = params.fillRatio;
    this.currentVariety = params.variety;
    this.isRush = params.isRush;
    this.activeHazard = params.activeHazard;
    this.shieldActive = params.shieldActive;

    this.sourcePile?.setVariety(params.variety, params.isRush);
    this.targetPile?.setVariety(params.variety, params.isRush);
    this.targetPile?.setFill(Math.max(0.06, params.fillRatio));
    if (this.diorama) {
      this.grainFlow.setGoldenVisible(params.goldenActive, this.diorama.sourcePos);
    }
    this.hazardVisuals.setHazard(params.activeHazard, params.shieldActive);
    this.autoWorkers.syncCount(params.autoScooperLevel, params.autoDropperLevel);
    this.setTool(params.toolId, params.toolTier);
  }

  public triggerTransferFX(spilled: number, variety: RiceVarietyId, isRush: boolean, isAuto: boolean): void {
    if (!this.diorama) return;
    const windOffset = this.activeHazard === 'wind' && !this.shieldActive ? 1.2 : 0;
    const count = isAuto ? 10 : isRush ? 36 : 22;
    this.grainFlow.spawnArcBurst({
      from: this.diorama.sourcePos.clone().add(new THREE.Vector3(0, 0.75, 0)),
      to: this.diorama.targetPos.clone().add(new THREE.Vector3(0, this.diorama.targetIsSphere ? 0 : 0.85, 0)),
      count,
      variety,
      isRush,
      windOffset,
      grainScale: this.activeStageIndex >= 6 ? 1.35 : 1.0,
    });
    if (spilled > 0) {
      const mid = new THREE.Vector3().lerpVectors(this.diorama.sourcePos, this.diorama.targetPos, 0.45);
      mid.y += 2.2;
      this.grainFlow.spawnSpillBurst(mid, 14, variety);
    }
    this.sourcePile?.triggerBounce(0.08);
  }

  public triggerGoldenBurst(): void {
    if (!this.diorama) return;
    this.grainFlow.spawnArcBurst({
      from: this.diorama.sourcePos.clone().add(new THREE.Vector3(0, 1.4, 0)),
      to: this.diorama.targetPos.clone().add(new THREE.Vector3(0, 1.0, 0)),
      count: 48,
      variety: 'golden',
      isRush: true,
      grainScale: 1.4,
    });
    this.targetPile?.triggerBounce(0.32);
  }

  public triggerStageShockwave(): void {
    this.shockwaveProgress = 0;
    this.shockwaveMesh.visible = true;
    this.zoomPunch = 1.0;
  }

  private updatePointerNdc(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.parallaxX = this.pointerNdc.x;
    this.parallaxY = this.pointerNdc.y;
  }

  private checkSpecialClicks(): boolean {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // 1. Check Golden Grain pickup
    if (this.grainFlow.goldenGrainMesh.visible) {
      const goldenHits = this.raycaster.intersectObject(this.grainFlow.goldenGrainMesh, true);
      if (goldenHits.length > 0) {
        this.callbacks.onGoldenClick();
        return true;
      }
    }

    // 2. Check Ants / Pigeons hazard tapping
    if (this.activeHazard === 'ants' || this.activeHazard === 'pigeons') {
      const hits = this.raycaster.intersectObjects(this.hazardVisuals.clickableRoots, true);
      if (hits.length > 0) {
        this.callbacks.onHazardTap(this.activeHazard);
        return true;
      }
    }
    return false;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.callbacks.onUserInteract();
    this.updatePointerNdc(e.clientX, e.clientY);
    this.isPointerDown = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.dragAccumDist = 0;

    if (this.checkSpecialClicks()) {
      this.isPointerDown = false;
      return;
    }

    // Single tap scoop for satisfying immediate responsiveness
    this.callbacks.onDragTransfer(0.85, 0.55);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerNdc(e.clientX, e.clientY);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    if (this.raycaster.ray.intersectPlane(this.dragPlane, this.intersectPt)) {
      this.toolTargetPos.set(
        THREE.MathUtils.clamp(this.intersectPt.x, -5.2, 5.2),
        1.55 + Math.sin(this.elapsed * 3) * 0.1,
        THREE.MathUtils.clamp(this.intersectPt.z, -2.5, 2.8),
      );
    }

    if (!this.isPointerDown) return;

    // Swiping across pigeons scares them away
    if (this.activeHazard === 'pigeons') {
      const hits = this.raycaster.intersectObjects(this.hazardVisuals.clickableRoots, true);
      if (hits.length > 0) {
        this.callbacks.onHazardTap('pigeons');
      }
    }

    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    const dist = Math.hypot(dx, dy);
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.dragAccumDist += dist;

    if (this.dragAccumDist >= 42) {
      const speedNorm = THREE.MathUtils.clamp(dist / 26, 0.25, 2.2);
      this.callbacks.onDragTransfer(1.0, speedNorm);
      this.dragAccumDist = 0;
    }
  };

  private handlePointerUp = (): void => {
    this.isPointerDown = false;
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  };

  public renderFrame(dt: number): void {
    if (this.disposed) return;
    this.elapsed += dt;

    // Subtle pointer parallax + Stage Clear Zoom-Out Punch
    this.zoomPunch = Math.max(0, this.zoomPunch - dt * 1.35);
    const zEase = this.zoomPunch * this.zoomPunch;
    const camX = this.baseCamPos.x + this.parallaxX * 0.85;
    const camY = this.baseCamPos.y + this.parallaxY * 0.4 + zEase * 4.5;
    const camZ = this.baseCamPos.z + zEase * 8.5;
    this.camera.position.lerp(new THREE.Vector3(camX, camY, camZ), Math.min(1, dt * 6));
    this.camera.fov = 42 + zEase * 14;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.baseCamTarget);

    // Update diorama & piles
    this.diorama?.update(dt, this.elapsed, this.currentFill);
    this.sourcePile?.update(dt, this.elapsed, this.isRush);
    this.targetPile?.update(dt, this.elapsed, this.isRush);

    // Smoothly track active 3D Tool
    this.toolWorldPos.lerp(this.toolTargetPos, Math.min(1, dt * 12));
    if (this.toolInstance) {
      this.toolInstance.group.position.copy(this.toolWorldPos);
      this.toolInstance.group.rotation.z = this.isPointerDown ? -0.18 : 0.04;
      this.toolInstance.update(dt, this.elapsed, this.isPointerDown || this.isRush);
    }

    // Instanced grain flow + bounce target pile on impact
    this.grainFlow.update(dt, this.elapsed, () => {
      this.targetPile?.triggerBounce(0.11);
    });

    this.hazardVisuals.update(dt, this.elapsed);
    this.autoWorkers.update(dt);

    // Stage Clear Cyan Shockwave Ring
    if (this.shockwaveProgress < 1) {
      this.shockwaveProgress = Math.min(1, this.shockwaveProgress + dt * 1.15);
      this.shockwaveMat.uniforms.uProgress.value = this.shockwaveProgress;
      this.shockwaveMesh.visible = this.shockwaveProgress < 1;
    }

    this.composer.render();
  }

  public dispose(): void {
    this.disposed = true;
    this.resizeObserver.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);

    this.diorama?.dispose();
    this.sourcePile?.dispose();
    this.targetPile?.dispose();
    this.grainFlow.dispose();
    this.hazardVisuals.dispose();
    this.autoWorkers.dispose();
    this.toolInstance?.dispose();
    this.shockwaveMesh.geometry.dispose();
    this.shockwaveMat.dispose();
    this.envRT.dispose();
    this.pmrem.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    TextureLibrary.disposeAll();
    if (el.parentNode) el.parentNode.removeChild(el);
  }
}
