import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ToolId } from '../engine/config.ts';
import { TextureLibrary } from '../three/ProceduralTextures.ts';

export interface ToolModelInstance {
  group: THREE.Group;
  update: (dt: number, elapsed: number, scoopActive: boolean) => void;
  dispose: () => void;
}

function getTierMaterialParams(tier: number): {
  color: string;
  metalness: number;
  roughness: number;
  emissive: string;
  emissiveIntensity: number;
  accentHex: string;
} {
  switch (tier) {
    case 2:
      return {
        color: '#cfd8e3',
        metalness: 0.88,
        roughness: 0.22,
        emissive: '#000000',
        emissiveIntensity: 0,
        accentHex: '#94a3b8',
      };
    case 3:
      return {
        color: '#f7c948',
        metalness: 0.92,
        roughness: 0.16,
        emissive: '#b36b00',
        emissiveIntensity: 0.18,
        accentHex: '#ffd700',
      };
    case 4:
      return {
        color: '#1f2937',
        metalness: 0.82,
        roughness: 0.24,
        emissive: '#00d9ff',
        emissiveIntensity: 0.55,
        accentHex: '#00e5ff',
      };
    case 5:
      return {
        color: '#321754',
        metalness: 0.88,
        roughness: 0.18,
        emissive: '#a855f7',
        emissiveIntensity: 0.72,
        accentHex: '#00e5ff',
      };
    default:
      return {
        color: '#c4915b',
        metalness: 0.06,
        roughness: 0.68,
        emissive: '#000000',
        emissiveIntensity: 0,
        accentHex: '#8d6e63',
      };
  }
}

/**
 * Adds visible tier upgrade attachments (gold rim / neon cyber rings / cosmic halo).
 */
function addTierDecor(parent: THREE.Group, tier: number, accentHex: string, scale = 1): THREE.Object3D | null {
  if (tier < 3) return null;
  const ringGroup = new THREE.Group();
  const ringMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: tier === 5 ? 1.15 : tier === 4 ? 0.9 : 0.35,
    metalness: 0.8,
    roughness: 0.2,
  });
  const torus = new THREE.Mesh(new THREE.TorusGeometry(0.68 * scale, 0.045 * scale, 10, 32), ringMat);
  torus.rotation.x = Math.PI / 2;
  ringGroup.add(torus);

  if (tier === 5) {
    const outer = new THREE.Mesh(
      new THREE.TorusGeometry(0.92 * scale, 0.032 * scale, 10, 32),
      new THREE.MeshStandardMaterial({
        color: '#00e5ff',
        emissive: '#00e5ff',
        emissiveIntensity: 1.25,
      }),
    );
    outer.rotation.x = Math.PI * 0.38;
    outer.rotation.y = Math.PI * 0.2;
    ringGroup.add(outer);
  }

  parent.add(ringGroup);
  return ringGroup;
}

const gltfCache = new Map<string, THREE.Group>();
const gltfLoader = new GLTFLoader();

function tryAttachOptionalGlb(toolId: ToolId, container: THREE.Group, fallbackGroup: THREE.Group): void {
  const path = `/models/tools/${toolId}.glb`;
  const cached = gltfCache.get(path);
  if (cached) {
    fallbackGroup.visible = false;
    container.add(cached.clone(true));
    return;
  }
  // Silent check: only load if a custom Blender GLB actually exists at /models/tools/<id>.glb
  fetch(path, { method: 'HEAD' })
    .then((res) => {
      if (!res.ok) return;
      const ct = res.headers.get('content-type') ?? '';
      if (ct.includes('text/html')) return;
      gltfLoader.load(
        path,
        (gltf) => {
          gltfCache.set(path, gltf.scene);
          fallbackGroup.visible = false;
          container.add(gltf.scene.clone(true));
        },
        undefined,
        () => {
          /* keep procedural high-detail model */
        },
      );
    })
    .catch(() => {
      /* keep procedural high-detail model */
    });
}

export function createToolModel(toolId: ToolId, tier: 1 | 2 | 3 | 4 | 5): ToolModelInstance {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const tierParams = getTierMaterialParams(tier);
  const woodTex = TextureLibrary.getWoodPbr('oak');

  const mainMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(tierParams.color),
    metalness: tierParams.metalness,
    roughness: tierParams.roughness,
    emissive: new THREE.Color(tierParams.emissive),
    emissiveIntensity: tierParams.emissiveIntensity,
    map: tier === 1 && toolId === 'spoon' ? woodTex.map : null,
    bumpMap: tier === 1 && toolId === 'spoon' ? woodTex.bumpMap : null,
    bumpScale: 0.03,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(tierParams.accentHex),
    emissive: tier >= 4 ? new THREE.Color(tierParams.accentHex) : new THREE.Color('#000000'),
    emissiveIntensity: tier >= 4 ? 0.95 : 0,
    metalness: 0.78,
    roughness: 0.25,
  });

  let animatedPart: THREE.Object3D | null = null;
  let extraSpinners: THREE.Object3D[] = [];
  let riceLoadMesh: THREE.Mesh | null = null;

  const riceMat = new THREE.MeshStandardMaterial({
    color: '#faf8f0',
    map: TextureLibrary.getRicePbr(1.5, 1.5).map,
    bumpMap: TextureLibrary.getRicePbr(1.5, 1.5).bumpMap,
    bumpScale: 0.05,
    roughness: 0.55,
  });

  if (toolId === 'fingers') {
    // Precision Tweezers matching Asset Reference Sheet
    const baseMat = tier === 1 ? new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.28 }) : mainMat;
    const armGeo = new THREE.BoxGeometry(0.11, 1.45, 0.05);
    const leftArm = new THREE.Mesh(armGeo, baseMat);
    leftArm.position.set(-0.18, 0.48, 0);
    leftArm.rotation.z = -0.14;
    leftArm.castShadow = true;
    const rightArm = new THREE.Mesh(armGeo, baseMat);
    rightArm.position.set(0.18, 0.48, 0);
    rightArm.rotation.z = 0.14;
    rightArm.castShadow = true;
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 16), accentMat);
    hinge.rotation.x = Math.PI / 2;
    hinge.position.set(0, 1.15, 0);
    const pinchGrain = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), riceMat);
    pinchGrain.scale.set(0.75, 1.35, 0.75);
    pinchGrain.position.set(0, -0.18, 0);
    riceLoadMesh = pinchGrain;
    body.add(leftArm, rightArm, hinge, pinchGrain);
    body.rotation.z = -0.25;
  } else if (toolId === 'spoon') {
    // Deep carved Wooden/Steel/Gold/Cyber/Cosmic Spoon
    const bowlGeo = new THREE.SphereGeometry(0.56, 20, 14, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
    bowlGeo.scale(0.85, 0.65, 1.2);
    const bowl = new THREE.Mesh(bowlGeo, mainMat);
    bowl.material = mainMat.clone();
    (bowl.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    bowl.position.set(0, 0.18, 0);
    bowl.castShadow = true;

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.125, 1.65, 12), mainMat);
    handle.position.set(-0.98, 0.62, 0);
    handle.rotation.z = Math.PI * 0.36;
    handle.castShadow = true;

    const grip = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.04, 8, 16), accentMat);
    grip.position.set(-1.62, 0.96, 0);

    riceLoadMesh = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), riceMat);
    riceLoadMesh.scale.set(0.85, 0.52, 1.1);
    riceLoadMesh.position.set(0, 0.24, 0);

    body.add(bowl, handle, grip, riceLoadMesh);
  } else if (toolId === 'bucket') {
    // Metal Shovel & Bucket Scoop
    const bucketGeo = new THREE.CylinderGeometry(0.56, 0.44, 0.72, 18, 1, true);
    const bucketMat = mainMat.clone();
    bucketMat.side = THREE.DoubleSide;
    const bucket = new THREE.Mesh(bucketGeo, bucketMat);
    bucket.castShadow = true;
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.44, 18), mainMat);
    bottom.rotation.x = Math.PI / 2;
    bottom.position.y = -0.36;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.055, 10, 24), accentMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.36;
    const bail = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.035, 8, 20, Math.PI), accentMat);
    bail.position.y = 0.36;

    riceLoadMesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), riceMat);
    riceLoadMesh.scale.set(1, 0.55, 1);
    riceLoadMesh.position.y = 0.32;

    body.add(bucket, bottom, rim, bail, riceLoadMesh);
  } else if (toolId === 'loader') {
    // Mini Yellow Tracked Excavator Loader matching Asset Sheet
    const chassisMat =
      tier === 1
        ? new THREE.MeshStandardMaterial({ color: '#f5b82e', roughness: 0.38, metalness: 0.28 })
        : mainMat;
    const trackMat = new THREE.MeshStandardMaterial({ color: '#26292e', roughness: 0.88, metalness: 0.15 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#5ecbff',
      roughness: 0.08,
      metalness: 0.1,
      transmission: 0.55,
      transparent: true,
      opacity: 0.78,
    });

    const leftTrack = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.26, 0.24), trackMat);
    leftTrack.position.set(0, 0.13, 0.36);
    const rightTrack = leftTrack.clone();
    rightTrack.position.z = -0.36;

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.3, 0.72), chassisMat);
    base.position.set(-0.08, 0.38, 0);
    base.castShadow = true;

    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 0.56), glassMat);
    cab.position.set(0.05, 0.74, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.09, 0.62), chassisMat);
    roof.position.set(0.05, 1.02, 0);

    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.14), chassisMat);
    boom.position.set(0.65, 0.76, 0);
    boom.rotation.z = 0.52;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.12), accentMat);
    arm.position.set(1.12, 0.62, 0);
    arm.rotation.z = -0.95;

    const scoop = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.52, 8, 1, true, 0, Math.PI), chassisMat);
    (scoop.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    scoop.rotation.x = Math.PI / 2;
    scoop.position.set(1.36, 0.28, 0);

    riceLoadMesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), riceMat);
    riceLoadMesh.position.set(1.36, 0.32, 0);

    body.add(leftTrack, rightTrack, base, cab, roof, boom, arm, scoop, riceLoadMesh);
    body.scale.setScalar(0.88);
  } else if (toolId === 'drone') {
    // 4-Rotor Vacuum Drone matching Asset Reference Sheet
    const hullMat =
      tier === 1
        ? new THREE.MeshStandardMaterial({ color: '#dbe7f0', metalness: 0.45, roughness: 0.3 })
        : mainMat;
    const cyanGlow = new THREE.MeshBasicMaterial({
      color: tier === 5 ? '#c084fc' : '#00e5ff',
      transparent: true,
      opacity: 0.85,
    });

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.34, 0.24, 16), hullMat);
    core.castShadow = true;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      accentMat,
    );
    dome.position.y = 0.1;

    const offsets = [
      [0.58, 0.58],
      [-0.58, 0.58],
      [0.58, -0.58],
      [-0.58, -0.58],
    ];
    for (const [ox, oz] of offsets) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(ox, oz), 0.08, 0.1), hullMat);
      strut.position.set(ox * 0.5, 0, oz * 0.5);
      strut.rotation.y = -Math.atan2(oz, ox);
      const duct = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 20), hullMat);
      duct.rotation.x = Math.PI / 2;
      duct.position.set(ox, 0.02, oz);
      const rotorGlow = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), cyanGlow);
      rotorGlow.rotation.x = -Math.PI / 2;
      rotorGlow.position.set(ox, 0.03, oz);
      body.add(strut, duct, rotorGlow);
      extraSpinners.push(rotorGlow);
    }

    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 1.35, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: tier === 5 ? '#a855f7' : '#00e5ff',
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    cone.position.y = -0.78;
    body.add(core, dome, cone);
    animatedPart = cone;
  } else {
    // Cosmic Gravity Funnel / Laser matching Asset Sheet
    const baseRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.58, 0.09, 12, 32),
      new THREE.MeshStandardMaterial({
        color: '#8e44ad',
        emissive: '#8e44ad',
        emissiveIntensity: 0.9,
        metalness: 0.85,
        roughness: 0.2,
      }),
    );
    baseRing.rotation.x = Math.PI / 2;
    const midRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.76, 0.055, 10, 32),
      new THREE.MeshStandardMaterial({
        color: '#00e5ff',
        emissive: '#00e5ff',
        emissiveIntensity: 1.25,
      }),
    );
    midRing.rotation.x = Math.PI / 2;
    midRing.position.y = 0.28;

    const topRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.04, 10, 32),
      new THREE.MeshStandardMaterial({
        color: '#ffd700',
        emissive: '#ffa500',
        emissiveIntensity: 0.95,
      }),
    );
    topRing.rotation.x = Math.PI / 2;
    topRing.position.y = 0.56;

    const vortex = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.24, 1.8, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#00e5ff',
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    vortex.position.y = -0.35;

    const coreOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 2),
      new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    );
    coreOrb.position.y = 0.28;

    body.add(baseRing, midRing, topRing, vortex, coreOrb);
    extraSpinners = [baseRing, midRing, topRing];
    animatedPart = vortex;
  }

  const tierHalo = addTierDecor(body, tier, tierParams.accentHex, toolId === 'loader' ? 1.45 : 1.05);
  tryAttachOptionalGlb(toolId, group, body);

  return {
    group,
    update(dt: number, elapsed: number, scoopActive: boolean) {
      if (riceLoadMesh) {
        riceLoadMesh.visible = scoopActive;
      }
      if (tierHalo) {
        tierHalo.rotation.z += dt * 1.4;
        tierHalo.rotation.y += dt * 0.9;
      }
      if (animatedPart) {
        const pulse = scoopActive ? 1.15 + Math.sin(elapsed * 18) * 0.08 : 0.72;
        animatedPart.scale.set(pulse, 1, pulse);
      }
      for (let i = 0; i < extraSpinners.length; i++) {
        extraSpinners[i].rotation.z += dt * (i % 2 === 0 ? 4.2 : -3.5);
      }
      body.position.y = Math.sin(elapsed * 3.8) * 0.06;
    },
    dispose() {
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else m.dispose();
        }
      });
    },
  };
}
