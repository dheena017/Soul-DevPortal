import * as THREE from 'three';
import {
  createAtmosphereFresnelMaterial,
  createOceanWaterMaterial,
  createSpaceElevatorBeamMaterial,
} from '../three/CustomShaders.ts';
import { TextureLibrary } from '../three/ProceduralTextures.ts';

export interface StageLightingPreset {
  bgHex: string;
  fogHex: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
  keyPos: [number, number, number];
  rimColor: string;
  rimIntensity: number;
  rimPos: [number, number, number];
}

export interface StageDiorama {
  group: THREE.Group;
  sourcePos: THREE.Vector3;
  targetPos: THREE.Vector3;
  sourceRadius: number;
  sourceHeight: number;
  targetRadius: number;
  targetHeight: number;
  targetIsSphere: boolean;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  lighting: StageLightingPreset;
  update: (dt: number, elapsed: number, fillRatio: number) => void;
  dispose: () => void;
}

function makePlinth(width: number, depth: number, thickness: number, sideColor: string, topMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(width, 0.35, depth), topMat);
  top.position.y = -0.175;
  top.receiveShadow = true;
  top.castShadow = true;
  const skirt = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.16, thickness, depth - 0.16),
    new THREE.MeshStandardMaterial({ color: sideColor, roughness: 0.72, metalness: 0.08 }),
  );
  skirt.position.y = -0.35 - thickness * 0.5;
  skirt.receiveShadow = true;
  g.add(top, skirt);
  return g;
}

function createSteamPool(origin: THREE.Vector3): {
  group: THREE.Group;
  update: (dt: number) => void;
} {
  const group = new THREE.Group();
  const puffs: Array<{ mesh: THREE.Mesh; phase: number; ox: number; oz: number }> = [];
  const geo = new THREE.SphereGeometry(0.28, 10, 8);
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    const ox = (Math.random() - 0.5) * 1.1;
    const oz = (Math.random() - 0.5) * 1.1;
    group.add(m);
    puffs.push({ mesh: m, phase: Math.random(), ox, oz });
  }
  return {
    group,
    update(dt: number) {
      for (const p of puffs) {
        p.phase = (p.phase + dt * 0.42) % 1;
        p.mesh.position.set(
          origin.x + p.ox + Math.sin(p.phase * Math.PI * 2) * 0.22,
          origin.y + 0.5 + p.phase * 2.6,
          origin.z + p.oz,
        );
        p.mesh.scale.setScalar(0.55 + p.phase * 1.45);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(p.phase * Math.PI) * 0.28;
      }
    },
  };
}

export function buildStageDiorama(stageIndex: number): StageDiorama {
  const group = new THREE.Group();
  const updaters: Array<(dt: number, elapsed: number, fillRatio: number) => void> = [];

  // Default shared anchor positions
  let sourcePos = new THREE.Vector3(-3.3, 0, 0);
  let targetPos = new THREE.Vector3(3.3, 0, 0);
  let sourceRadius = 1.85;
  let sourceHeight = 1.65;
  let targetRadius = 1.35;
  let targetHeight = 1.4;
  let targetIsSphere = false;
  let cameraPos: [number, number, number] = [0, 8.2, 12.2];
  let cameraTarget: [number, number, number] = [0, 0.7, 0];

  let lighting: StageLightingPreset = {
    bgHex: '#2f2118',
    fogHex: '#2f2118',
    fogNear: 24,
    fogFar: 54,
    hemiSky: '#fff2dc',
    hemiGround: '#593b27',
    hemiIntensity: 1.0,
    keyColor: '#ffefd1',
    keyIntensity: 2.35,
    keyPos: [8, 14, 9],
    rimColor: '#98d8ff',
    rimIntensity: 0.75,
    rimPos: [-9, 7, -8],
  };

  if (stageIndex === 0) {
    // STAGE 1: MACRO WOODEN TABLE + BLUE-RIM PORCELAIN TEACUP
    const wood = TextureLibrary.getWoodPbr('oak');
    const tableMat = new THREE.MeshStandardMaterial({
      map: wood.map,
      bumpMap: wood.bumpMap,
      bumpScale: 0.04,
      roughnessMap: wood.roughnessMap,
      roughness: 0.62,
      metalness: 0.04,
    });
    group.add(makePlinth(13, 8.2, 0.9, '#613c21', tableMat));

    // Coaster/saucer under teacup
    const saucerMat = new THREE.MeshStandardMaterial({
      color: '#f5efe6',
      roughness: 0.2,
      metalness: 0.06,
    });
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.5, 0.16, 36), saucerMat);
    saucer.position.set(3.3, 0.08, 0);
    saucer.receiveShadow = true;
    saucer.castShadow = true;
    group.add(saucer);

    // Sculpted Porcelain Teacup with cobalt floral rim
    const cupPts = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(0.95, 0),
      new THREE.Vector2(1.22, 0.35),
      new THREE.Vector2(1.48, 1.2),
      new THREE.Vector2(1.56, 1.55),
      new THREE.Vector2(1.44, 1.55),
      new THREE.Vector2(1.36, 1.2),
      new THREE.Vector2(1.0, 0.35),
      new THREE.Vector2(0.01, 0.25),
    ];
    const cupGeo = new THREE.LatheGeometry(cupPts, 40);
    const cupMat = new THREE.MeshPhysicalMaterial({
      map: TextureLibrary.getPorcelainTexture(),
      roughness: 0.16,
      metalness: 0.05,
      clearcoat: 0.65,
      clearcoatRoughness: 0.12,
    });
    const cup = new THREE.Mesh(cupGeo, cupMat);
    cup.position.set(3.3, 0.16, 0);
    cup.castShadow = true;
    cup.receiveShadow = true;
    group.add(cup);

    // Teacup handle
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.11, 12, 24, Math.PI * 1.18), saucerMat);
    handle.position.set(4.62, 0.92, 0);
    handle.rotation.z = -Math.PI * 0.56;
    handle.castShadow = true;
    group.add(handle);

    // Cute resting wooden coaster & bamboo chopstick props
    const stickMat = new THREE.MeshStandardMaterial({ color: '#d7a86e', roughness: 0.5 });
    const stick1 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 3.6, 10), stickMat);
    stick1.rotation.z = Math.PI / 2;
    stick1.rotation.y = 0.24;
    stick1.position.set(-2.5, 0.08, 2.7);
    stick1.castShadow = true;
    const stick2 = stick1.clone();
    stick2.position.z = 3.0;
    stick2.rotation.y = 0.19;
    group.add(stick1, stick2);

    // Bamboo rice mat under source pile
    const matTex = TextureLibrary.getWoodPbr('bamboo');
    const matMesh = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.09, 4.4),
      new THREE.MeshStandardMaterial({ map: matTex.map, roughness: 0.72 }),
    );
    matMesh.position.set(-3.3, 0.045, 0);
    matMesh.receiveShadow = true;
    group.add(matMesh);

    targetPos = new THREE.Vector3(3.3, 0.52, 0);
    targetRadius = 0.95;
    targetHeight = 1.45;
  } else if (stageIndex === 1) {
    // STAGE 2: WARM KITCHEN COUNTER + GIANT HAMMERED COPPER RICE POT
    lighting = {
      bgHex: '#332419',
      fogHex: '#332419',
      fogNear: 24,
      fogFar: 56,
      hemiSky: '#ffe9c6',
      hemiGround: '#6e4526',
      hemiIntensity: 1.05,
      keyColor: '#ffdca8',
      keyIntensity: 2.5,
      keyPos: [7, 13, 10],
      rimColor: '#9be7ff',
      rimIntensity: 0.65,
      rimPos: [-8, 8, -8],
    };

    const tiles = TextureLibrary.getTilePbr(4, 2.5);
    const tileMat = new THREE.MeshStandardMaterial({
      map: tiles.map,
      bumpMap: tiles.bumpMap,
      bumpScale: 0.05,
      roughnessMap: tiles.roughnessMap,
      roughness: 0.3,
      metalness: 0.05,
    });
    group.add(makePlinth(14, 8.6, 1.0, '#7e5c43', tileMat));

    // Back wall tile backsplash
    const wall = new THREE.Mesh(new THREE.BoxGeometry(14, 5.2, 0.45), tileMat);
    wall.position.set(0, 2.5, -4.2);
    wall.receiveShadow = true;
    group.add(wall);

    // Burner plate under pot
    const burner = new THREE.Mesh(
      new THREE.CylinderGeometry(2.05, 2.15, 0.14, 32),
      new THREE.MeshStandardMaterial({ color: '#26292e', roughness: 0.5, metalness: 0.72 }),
    );
    burner.position.set(3.3, 0.07, 0);
    group.add(burner);

    // Giant Hammered Copper Pot matching Asset Sheet
    const copperMat = new THREE.MeshStandardMaterial({
      color: '#c96f3b',
      metalness: 0.86,
      roughness: 0.24,
    });
    const potPts = [
      new THREE.Vector2(0.01, 0),
      new THREE.Vector2(1.45, 0),
      new THREE.Vector2(1.85, 0.55),
      new THREE.Vector2(1.88, 1.75),
      new THREE.Vector2(2.02, 1.92),
      new THREE.Vector2(1.82, 1.92),
      new THREE.Vector2(1.72, 1.7),
      new THREE.Vector2(1.66, 0.55),
      new THREE.Vector2(0.01, 0.3),
    ];
    const pot = new THREE.Mesh(new THREE.LatheGeometry(potPts, 40), copperMat);
    pot.position.set(3.3, 0.14, 0);
    pot.castShadow = true;
    pot.receiveShadow = true;
    group.add(pot);

    // Brass pot side handles
    const handleMat = new THREE.MeshStandardMaterial({ color: '#5c3c28', roughness: 0.65 });
    for (const side of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.085, 10, 20, Math.PI), handleMat);
      h.position.set(3.3 + side * 1.92, 1.32, 0);
      h.rotation.z = side === 1 ? -Math.PI / 2 : Math.PI / 2;
      h.castShadow = true;
      group.add(h);
    }

    // Wooden cutting board under source pile
    const boardTex = TextureLibrary.getWoodPbr('oak');
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.18, 4.3),
      new THREE.MeshStandardMaterial({ map: boardTex.map, roughness: 0.58 }),
    );
    board.position.set(-3.3, 0.09, 0);
    board.receiveShadow = true;
    group.add(board);

    // Decorative spice jars along backsplash
    const spiceColors = ['#e05a47', '#eab308', '#4ade80'];
    for (let i = 0; i < 3; i++) {
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.85, 16),
        new THREE.MeshStandardMaterial({ color: spiceColors[i], roughness: 0.28, metalness: 0.05 }),
      );
      jar.position.set(-4.6 + i * 0.9, 0.43, -3.2);
      jar.castShadow = true;
      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.18, 16),
        new THREE.MeshStandardMaterial({ color: '#a87c52', roughness: 0.65 }),
      );
      lid.position.set(-4.6 + i * 0.9, 0.92, -3.2);
      group.add(jar, lid);
    }

    // Rising kitchen steam
    const steam = createSteamPool(new THREE.Vector3(3.3, 1.65, 0));
    group.add(steam.group);
    updaters.push((dt) => steam.update(dt));

    targetPos = new THREE.Vector3(3.3, 0.95, 0);
    targetRadius = 1.64;
    targetHeight = 1.65;
    sourceRadius = 1.9;
  } else if (stageIndex === 2) {
    // STAGE 3: SUNNY COBBLESTONE MARKET + WOODEN CART & BURLAP SACKS
    lighting = {
      bgHex: '#8bc6ec',
      fogHex: '#b4ddf5',
      fogNear: 26,
      fogFar: 62,
      hemiSky: '#ffffff',
      hemiGround: '#b59469',
      hemiIntensity: 1.15,
      keyColor: '#fff5d9',
      keyIntensity: 2.55,
      keyPos: [10, 16, 10],
      rimColor: '#c8f0ff',
      rimIntensity: 0.8,
      rimPos: [-10, 9, -8],
    };

    const cobble = TextureLibrary.getCobblestonePbr(3.5, 2.5);
    const groundMat = new THREE.MeshStandardMaterial({
      map: cobble.map,
      bumpMap: cobble.bumpMap,
      bumpScale: 0.08,
      roughnessMap: cobble.roughnessMap,
      roughness: 0.78,
    });
    group.add(makePlinth(14.6, 9.2, 1.2, '#695c4e', groundMat));

    const woodTex = TextureLibrary.getWoodPbr('dark');
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex.map, roughness: 0.68 });
    const burlap = TextureLibrary.getBurlapPbr();
    const sackMat = new THREE.MeshStandardMaterial({
      map: burlap.map,
      bumpMap: burlap.bumpMap,
      bumpScale: 0.07,
      roughness: 0.9,
    });

    // Wooden Market Cart on Target side
    const cart = new THREE.Group();
    cart.position.set(3.2, 0, 0);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.35, 2.8), woodMat);
    bed.position.y = 0.95;
    bed.castShadow = true;
    bed.receiveShadow = true;
    cart.add(bed);
    // Wooden rail sides
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.65, 0.16), woodMat);
      rail.position.set(0, 1.38, side * 1.32);
      rail.castShadow = true;
      cart.add(rail);
    }
    // Spoked wheels
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.7 });
    for (const side of [-1, 1]) {
      for (const end of [-1.25, 1.25]) {
        const w = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.1, 10, 20), wheelMat);
        w.position.set(end, 0.68, side * 1.48);
        w.castShadow = true;
        cart.add(w);
      }
    }
    // Giant open Burlap Sack inside cart
    const sack = new THREE.Mesh(new THREE.CylinderGeometry(1.48, 1.28, 1.55, 24), sackMat);
    sack.position.set(0, 1.48, 0);
    sack.castShadow = true;
    cart.add(sack);
    const rope = new THREE.Mesh(
      new THREE.TorusGeometry(1.46, 0.09, 8, 24),
      new THREE.MeshStandardMaterial({ color: '#8f6b3e', roughness: 0.9 }),
    );
    rope.rotation.x = Math.PI / 2;
    rope.position.set(0, 2.15, 0);
    cart.add(rope);
    group.add(cart);

    // Extra side burlap sacks & fruit crate
    const sideSack = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), sackMat);
    sideSack.scale.set(1, 1.2, 1);
    sideSack.position.set(-1.3, 0.7, -2.5);
    sideSack.castShadow = true;
    group.add(sideSack);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.56, 1.35, 16), woodMat);
    barrel.position.set(0.1, 0.68, -2.9);
    barrel.castShadow = true;
    group.add(barrel);

    // Awning stripes over stall edge
    for (let i = 0; i < 6; i++) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.12, 1.8),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#d9534f' : '#fdf5e6', roughness: 0.7 }),
      );
      stripe.position.set(-2.75 + i * 1.1, 3.85, -3.5);
      stripe.rotation.x = 0.25;
      stripe.castShadow = true;
      group.add(stripe);
    }

    targetPos = new THREE.Vector3(3.2, 1.5, 0);
    targetRadius = 1.38;
    targetHeight = 1.5;
    cameraPos = [0, 9.2, 13.6];
  } else if (stageIndex === 3) {
    // STAGE 4: HIGH DRONE GREEN FARM + CORRUGATED STEEL SILOS
    lighting = {
      bgHex: '#93d4f5',
      fogHex: '#b8e4fa',
      fogNear: 28,
      fogFar: 66,
      hemiSky: '#ffffff',
      hemiGround: '#4a7c38',
      hemiIntensity: 1.2,
      keyColor: '#fff6de',
      keyIntensity: 2.5,
      keyPos: [12, 17, 10],
      rimColor: '#c3f2cb',
      rimIntensity: 0.75,
      rimPos: [-10, 9, -10],
    };

    const farmMat = new THREE.MeshStandardMaterial({ color: '#78b048', roughness: 0.9 });
    group.add(makePlinth(15.2, 9.8, 1.3, '#6e4f32', farmMat));

    // Patchwork field stripes
    const cropColors = ['#93c456', '#c9a949', '#669e40'];
    for (let i = 0; i < 3; i++) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 0.06, 2.2),
        new THREE.MeshStandardMaterial({ color: cropColors[i], roughness: 0.9 }),
      );
      strip.position.set(-4.8 + i * 4.4, 0.03, -3.1);
      strip.receiveShadow = true;
      group.add(strip);
    }

    // Red Barn
    const barn = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.45, 1.8),
      new THREE.MeshStandardMaterial({ color: '#c0392b', roughness: 0.72 }),
    );
    barn.position.set(0.2, 0.73, -2.5);
    barn.castShadow = true;
    const barnRoof = new THREE.Mesh(
      new THREE.ConeGeometry(1.72, 0.95, 4),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.65 }),
    );
    barnRoof.rotation.y = Math.PI / 4;
    barnRoof.position.set(0.2, 1.9, -2.5);
    barnRoof.castShadow = true;
    group.add(barn, barnRoof);

    // Twin Corrugated Steel Silos
    const steelPbr = TextureLibrary.getCorrugatedSteelPbr();
    const steelMat = new THREE.MeshStandardMaterial({
      map: steelPbr.map,
      bumpMap: steelPbr.bumpMap,
      bumpScale: 0.09,
      roughnessMap: steelPbr.roughnessMap,
      metalness: 0.84,
      roughness: 0.34,
    });
    const silo1 = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 3.2, 28), steelMat);
    silo1.position.set(3.2, 1.6, 0.1);
    silo1.castShadow = true;
    const siloDome = new THREE.Mesh(
      new THREE.SphereGeometry(1.42, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.45),
      steelMat,
    );
    siloDome.position.set(3.2, 3.15, 0.1);
    const silo2 = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.7, 24), steelMat);
    silo2.position.set(5.1, 1.35, -1.1);
    silo2.castShadow = true;
    const siloDome2 = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
      steelMat,
    );
    siloDome2.position.set(5.1, 2.65, -1.1);
    group.add(silo1, siloDome, silo2, siloDome2);

    // Animated diagonal conveyor tube
    const conveyor = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 6.2, 12), steelMat);
    conveyor.position.set(0.2, 2.5, 0.05);
    conveyor.rotation.z = -1.25;
    group.add(conveyor);

    // Tiny animated yellow farm dump truck circling front edge
    const truck = new THREE.Group();
    const tBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.52, 0.68),
      new THREE.MeshStandardMaterial({ color: '#f5b82e', roughness: 0.4 }),
    );
    tBody.position.y = 0.36;
    const tBed = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.32, 0.62),
      new THREE.MeshStandardMaterial({ color: '#faf8f0', roughness: 0.6 }),
    );
    tBed.position.set(-0.2, 0.65, 0);
    truck.add(tBody, tBed);
    truck.position.set(0, 0, 2.8);
    group.add(truck);
    updaters.push((_dt, t) => {
      truck.position.x = Math.sin(t * 0.7) * 4.5;
      truck.rotation.y = Math.cos(t * 0.7) >= 0 ? 0 : Math.PI;
    });

    targetPos = new THREE.Vector3(3.2, 0.15, 1.45);
    targetRadius = 1.55;
    targetHeight = 1.75;
    cameraPos = [0, 9.8, 14.2];
  } else if (stageIndex === 4) {
    // STAGE 5: MEGAPORT HARBOR + ANIMATED OCEAN + CARGO SHIPS & CRANES
    lighting = {
      bgHex: '#4ea8de',
      fogHex: '#7cc4eb',
      fogNear: 28,
      fogFar: 68,
      hemiSky: '#e8f7ff',
      hemiGround: '#1a5276',
      hemiIntensity: 1.18,
      keyColor: '#fff8e1',
      keyIntensity: 2.55,
      keyPos: [12, 18, 11],
      rimColor: '#80e5ff',
      rimIntensity: 0.9,
      rimPos: [-11, 9, -8],
    };

    // Animated Ocean Plane
    const oceanMat = createOceanWaterMaterial();
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(36, 26, 36, 26), oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -0.35;
    group.add(ocean);

    // Concrete Pier on left
    const pier = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.7, 9.2),
      new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.85 }),
    );
    pier.position.set(-3.6, 0, 0);
    pier.receiveShadow = true;
    group.add(pier);

    // Towering Orange Gantry Cranes
    const craneMat = new THREE.MeshStandardMaterial({ color: '#e66b2c', roughness: 0.48, metalness: 0.4 });
    const cranes: THREE.Group[] = [];
    for (const z of [-2.4, 2.2]) {
      const crane = new THREE.Group();
      crane.position.set(-0.7, 0.35, z);
      const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.8, 0.32), craneMat);
      leg1.position.set(-0.4, 1.9, -0.5);
      const leg2 = leg1.clone();
      leg2.position.z = 0.5;
      const boom = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.32, 0.42), craneMat);
      boom.position.set(1.6, 3.65, 0);
      crane.add(leg1, leg2, boom);
      group.add(crane);
      cranes.push(crane);
    }

    // Massive Cargo Ship floating in harbor
    const ship = new THREE.Group();
    ship.position.set(3.6, -0.1, 0);
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.15, 6.4),
      new THREE.MeshStandardMaterial({ color: '#1f3a5f', roughness: 0.45, metalness: 0.3 }),
    );
    hull.position.y = 0.35;
    hull.castShadow = true;
    const redStripe = new THREE.Mesh(
      new THREE.BoxGeometry(3.26, 0.32, 6.45),
      new THREE.MeshStandardMaterial({ color: '#c0392b', roughness: 0.55 }),
    );
    redStripe.position.y = 0.08;
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 1.75, 1.25),
      new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.35 }),
    );
    bridge.position.set(0, 1.65, -2.35);
    bridge.castShadow = true;

    // Colorful shipping containers near stern
    const contColors = ['#2ecc71', '#f39c12', '#3498db'];
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.55, 1.25),
        new THREE.MeshStandardMaterial({ color: contColors[i], roughness: 0.5 }),
      );
      c.position.set(-0.85 + i * 0.85, 1.18, -1.1);
      c.castShadow = true;
      ship.add(c);
    }
    ship.add(hull, redStripe, bridge);
    group.add(ship);

    updaters.push((_dt, t) => {
      oceanMat.uniforms.uTime.value = t;
      ship.position.y = -0.12 + Math.sin(t * 1.4) * 0.08;
      ship.rotation.z = Math.sin(t * 1.1) * 0.025;
      cranes.forEach((c, idx) => {
        c.rotation.y = Math.sin(t * 0.6 + idx * 1.6) * 0.08;
      });
    });

    sourcePos = new THREE.Vector3(-3.6, 0.35, 0);
    targetPos = new THREE.Vector3(3.6, 0.85, 0.9);
    targetRadius = 1.45;
    targetHeight = 1.8;
    cameraPos = [0, 10.2, 14.8];
  } else if (stageIndex === 5) {
    // STAGE 6: CONTINENTAL SATELLITE VIEW + MOUNTAINS & TECTONIC BASIN
    lighting = {
      bgHex: '#284a66',
      fogHex: '#427091',
      fogNear: 28,
      fogFar: 68,
      hemiSky: '#d9f2ff',
      hemiGround: '#2f4f38',
      hemiIntensity: 1.2,
      keyColor: '#fff7e0',
      keyIntensity: 2.6,
      keyPos: [14, 18, 12],
      rimColor: '#80f5ff',
      rimIntensity: 0.95,
      rimPos: [-12, 10, -8],
    };

    const landMat = new THREE.MeshStandardMaterial({ color: '#619956', roughness: 0.88 });
    group.add(makePlinth(16, 10.5, 1.4, '#5e4b3c', landMat));

    // Snow-capped mountain peaks framing the tectonic basin
    const rockMat = new THREE.MeshStandardMaterial({ color: '#6c757d', roughness: 0.92, flatShading: true });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6, flatShading: true });
    const peaks: Array<[number, number, number, number]> = [
      [-5.8, -3.5, 2.2, 3.8],
      [-2.5, -4.1, 2.5, 4.4],
      [1.8, -4.0, 2.0, 3.2],
      [5.5, -3.4, 2.6, 4.1],
      [6.4, 0.8, 1.9, 2.7],
      [-6.3, 1.6, 1.8, 2.5],
    ];
    for (const [px, pz, r, h] of peaks) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), rockMat);
      m.position.set(px, h * 0.45, pz);
      m.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.44, h * 0.44, 7), snowMat);
      cap.position.set(px, h * 0.72, pz);
      group.add(m, cap);
    }

    // Winding glowing river channel & Tectonic Basin rim
    const basin = new THREE.Mesh(
      new THREE.TorusGeometry(2.6, 0.36, 10, 32),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85, flatShading: true }),
    );
    basin.rotation.x = Math.PI / 2;
    basin.position.set(3.2, 0.12, 0.2);
    group.add(basin);

    // Arched suspension bridge spanning valley
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.22, 0.48),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.55, roughness: 0.35 }),
    );
    bridge.position.set(0, 1.2, 2.4);
    group.add(bridge);

    sourcePos = new THREE.Vector3(-3.3, 0, 0.3);
    targetPos = new THREE.Vector3(3.2, 0.08, 0.2);
    sourceRadius = 2.1;
    sourceHeight = 2.2;
    targetRadius = 2.35;
    targetHeight = 2.2;
    cameraPos = [0, 10.6, 15.2];
  } else if (stageIndex === 6) {
    // STAGE 7: ORBITAL EARTH CURVATURE + FRESNEL ATMOSPHERE + SPACE ELEVATOR
    lighting = {
      bgHex: '#05091a',
      fogHex: '#05091a',
      fogNear: 36,
      fogFar: 90,
      hemiSky: '#63b3ed',
      hemiGround: '#0a1628',
      hemiIntensity: 0.75,
      keyColor: '#ffffff',
      keyIntensity: 2.9,
      keyPos: [14, 14, 12],
      rimColor: '#00e5ff',
      rimIntensity: 1.8,
      rimPos: [-12, 8, -10],
    };

    // Curved Earth below stage
    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(13.5, 48, 36),
      new THREE.MeshStandardMaterial({
        map: TextureLibrary.getEarthTexture(),
        roughness: 0.65,
        metalness: 0.1,
      }),
    );
    earth.position.set(0, -14.2, 0);
    group.add(earth);

    // Blue Fresnel Atmosphere Shell
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(14.15, 48, 36),
      createAtmosphereFresnelMaterial(),
    );
    atmo.position.copy(earth.position);
    group.add(atmo);

    // Deep Starfield sky sphere
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(56, 32, 24),
      new THREE.MeshBasicMaterial({ map: TextureLibrary.getNebulaSkyTexture(), side: THREE.BackSide }),
    );
    group.add(sky);

    // Colossal Space Elevator Tripod & Flowing Beam
    const metalMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.88, roughness: 0.25 });
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#00e5ff',
      emissive: '#00e5ff',
      emissiveIntensity: 1.15,
    });
    const baseHub = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.35, 0.75, 24), metalMat);
    baseHub.position.set(3.2, -0.35, 0);
    group.add(baseHub);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.6, 0.32), metalMat);
      strut.position.set(3.2 + Math.cos(a) * 1.45, 1.4, Math.sin(a) * 1.45);
      strut.rotation.z = Math.cos(a) * 0.26;
      strut.rotation.x = -Math.sin(a) * 0.26;
      group.add(strut);
    }

    const beamMat = createSpaceElevatorBeamMaterial();
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.35, 12, 24, 1, true), beamMat);
    beam.position.set(3.2, 5.2, 0);
    group.add(beam);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.14, 10, 32), ringMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(3.2, 2.2, 0);
    group.add(collar);

    // Orbiting twin satellites
    const sats: THREE.Group[] = [];
    for (let sIdx = 0; sIdx < 2; sIdx++) {
      const sat = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 0.85), metalMat);
      const panelL = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 0.06, 0.75),
        new THREE.MeshStandardMaterial({ color: '#1d4ed8', metalness: 0.7, roughness: 0.22 }),
      );
      panelL.position.x = -1.25;
      const panelR = panelL.clone();
      panelR.position.x = 1.25;
      sat.add(body, panelL, panelR);
      sat.position.set((sIdx === 0 ? -1 : 1) * 6.8, 3.2, 0);
      group.add(sat);
      sats.push(sat);
    }

    updaters.push((dt, t) => {
      earth.rotation.y += dt * 0.025;
      beamMat.uniforms.uTime.value = t;
      collar.position.y = 2.1 + Math.sin(t * 2.2) * 0.35;
      sats.forEach((s, idx) => {
        const ang = t * 0.55 + idx * Math.PI;
        s.position.set(Math.cos(ang) * 6.8, 3.2 + Math.sin(ang * 2) * 0.7, Math.sin(ang) * 3.8);
        s.rotation.y = -ang;
      });
    });

    sourcePos = new THREE.Vector3(-3.3, -0.3, 0);
    targetPos = new THREE.Vector3(3.2, 0.0, 0);
    targetRadius = 1.5;
    targetHeight = 1.85;
    cameraPos = [0, 8.6, 14.8];
  } else {
    // STAGE 8: DEEP SPACE — THE COSMIC RICE MOON (10²²)
    lighting = {
      bgHex: '#080417',
      fogHex: '#080417',
      fogNear: 40,
      fogFar: 95,
      hemiSky: '#a78bfa',
      hemiGround: '#1a0c38',
      hemiIntensity: 0.9,
      keyColor: '#ffe4a3',
      keyIntensity: 3.1,
      keyPos: [14, 10, 12],
      rimColor: '#00e5ff',
      rimIntensity: 2.1,
      rimPos: [-14, 9, -8],
    };

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(58, 32, 24),
      new THREE.MeshBasicMaterial({ map: TextureLibrary.getNebulaSkyTexture(), side: THREE.BackSide }),
    );
    group.add(sky);

    // Radiant golden sun orb in distant background
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 24, 24),
      new THREE.MeshBasicMaterial({ color: '#ffdf80' }),
    );
    sun.position.set(16, 8, -26);
    group.add(sun);

    // Planetary Rice Moon glowing rings
    const moonRings = new THREE.Mesh(
      new THREE.RingGeometry(2.95, 4.45, 64),
      new THREE.MeshBasicMaterial({
        color: '#b8e8ff',
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    moonRings.position.set(2.8, 1.5, 0);
    moonRings.rotation.x = Math.PI * 0.42;
    moonRings.rotation.y = 0.28;
    group.add(moonRings);

    const outerRings = new THREE.Mesh(
      new THREE.RingGeometry(4.6, 5.15, 64),
      new THREE.MeshBasicMaterial({
        color: '#ffd700',
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    outerRings.position.copy(moonRings.position);
    outerRings.rotation.copy(moonRings.rotation);
    group.add(outerRings);

    // Fleet of orbiting harvester ships
    const shipMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.22 });
    const glowMat = new THREE.MeshBasicMaterial({ color: '#00e5ff' });
    const fleet: THREE.Group[] = [];
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Group();
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.9, 8), shipMat);
      nose.rotation.z = -Math.PI / 2;
      const engine = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), glowMat);
      engine.position.x = -0.45;
      f.add(nose, engine);
      group.add(f);
      fleet.push(f);
    }

    updaters.push((dt, t) => {
      moonRings.rotation.z += dt * 0.14;
      outerRings.rotation.z -= dt * 0.08;
      fleet.forEach((f, idx) => {
        const ang = t * 0.65 + (idx / fleet.length) * Math.PI * 2;
        f.position.set(2.8 + Math.cos(ang) * 4.3, 1.5 + Math.sin(ang * 2) * 1.1, Math.sin(ang) * 3.8);
        f.rotation.y = -ang + Math.PI / 2;
      });
    });

    sourcePos = new THREE.Vector3(-4.4, 0.35, 0);
    targetPos = new THREE.Vector3(2.8, 1.5, 0);
    sourceRadius = 1.95;
    sourceHeight = 1.75;
    targetRadius = 2.6;
    targetHeight = 2.6;
    targetIsSphere = true;
    cameraPos = [0, 7.6, 15.6];
  }

  return {
    group,
    sourcePos,
    targetPos,
    sourceRadius,
    sourceHeight,
    targetRadius,
    targetHeight,
    targetIsSphere,
    cameraPos,
    cameraTarget,
    lighting,
    update(dt: number, elapsed: number, fillRatio: number) {
      for (const fn of updaters) fn(dt, elapsed, fillRatio);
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
