import * as THREE from 'three';

export interface WorldBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export class WorkshopWorld {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly bounds: WorldBounds = {
    minX: -7.1,
    maxX: 7.1,
    minZ: -6.1,
    maxZ: 6.1,
  };

  private readonly cameraOffset = new THREE.Vector3(18, 22, 18);
  private readonly cameraTarget = new THREE.Vector3(0, 0, 0);
  private readonly lookAtPoint = new THREE.Vector3(0, 0.6, 0);

  constructor(aspect: number) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc8e2f5);
    this.scene.fog = new THREE.FogExp2(0xc8e2f5, 0.012);

    this.camera = new THREE.PerspectiveCamera(34, aspect, 0.1, 120);
    this.camera.position.copy(this.cameraOffset);
    this.camera.lookAt(this.lookAtPoint);

    this.setupLighting();
    this.buildEnvironment();
  }

  public resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public updateCamera(playerPos: THREE.Vector3, dt: number): void {
    const smooth = 1 - Math.exp(-6.5 * dt);
    this.cameraTarget.lerp(playerPos, smooth);

    this.camera.position.set(
      this.cameraTarget.x + this.cameraOffset.x,
      this.cameraOffset.y,
      this.cameraTarget.z + this.cameraOffset.z,
    );
    this.lookAtPoint.set(this.cameraTarget.x, 0.6, this.cameraTarget.z);
    this.camera.lookAt(this.lookAtPoint);
  }

  private setupLighting(): void {
    // 1. Cozy snow HemisphereLight
    const hemi = new THREE.HemisphereLight(0xcce8ff, 0x6b4c35, 0.9);
    this.scene.add(hemi);

    // 2. Warm key DirectionalLight with 2048x2048 soft shadows
    const dirLight = new THREE.DirectionalLight(0xfff1d6, 1.8);
    dirLight.position.set(14, 22, 12);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 65;
    const d = 17;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.bias = -0.0005;
    this.scene.add(dirLight);

    // 3. Subtle cool Rim Light from back-left
    const rimLight = new THREE.DirectionalLight(0xa3d5ff, 0.5);
    rimLight.position.set(-14, 11, -12);
    this.scene.add(rimLight);
  }

  private buildEnvironment(): void {
    // Snowy ground plane outside the workshop
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xf4f9ff,
      roughness: 0.88,
      metalness: 0.0,
    });
    const snowGround = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), snowMat);
    snowGround.rotation.x = -Math.PI / 2;
    snowGround.position.y = -0.08;
    snowGround.receiveShadow = true;
    this.scene.add(snowGround);

    // Warm wooden workshop floor with procedural plank texture
    const woodTexture = this.createWoodPlankTexture();
    const woodMat = new THREE.MeshStandardMaterial({
      map: woodTexture,
      roughness: 0.72,
      metalness: 0.04,
    });
    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(16, 0.24, 14), woodMat);
    floorMesh.position.set(0, -0.12, 0);
    floorMesh.receiveShadow = true;
    this.scene.add(floorMesh);

    // Entrance welcome mat (flush with floor top y=0)
    const welcomeMat = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.04, 1.15),
      new THREE.MeshStandardMaterial({ color: 0xd96b6b, roughness: 0.85 }),
    );
    welcomeMat.position.set(5.5, 0.02, 6.95);
    welcomeMat.receiveShadow = true;
    this.scene.add(welcomeMat);

    // Cutaway cream & brick workshop walls + fairy lights
    this.buildCutawayWalls();

    // Snow border mounds outside the walls (sitting flush on snowGround)
    this.buildSnowBorder(snowMat);

    // Decorative snow-dusted pine trees outside the walls
    const treePositions: Array<[number, number, number]> = [
      [-10.8, -8.2, 1.2],
      [-11.2, -1.8, 0.95],
      [-10.4, 5.4, 1.25],
      [-4.6, -10.2, 1.1],
      [2.8, -10.4, 1.3],
      [10.2, -7.8, 1.15],
      [11.0, 0.5, 0.92],
      [10.4, 6.6, 1.18],
      [-6.8, 9.8, 1.02],
      [0.6, 10.2, 0.92],
    ];
    for (const [x, z, scale] of treePositions) {
      this.addPineTree(x, z, scale, snowMat);
    }
  }

  private buildCutawayWalls(): void {
    const creamMat = new THREE.MeshStandardMaterial({
      color: 0xfbf3e4,
      roughness: 0.78,
    });
    const brickMat = new THREE.MeshStandardMaterial({
      color: 0xc97b63,
      roughness: 0.82,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x7c4f2b,
      roughness: 0.75,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a24c,
      metalness: 0.7,
      roughness: 0.3,
    });

    const wallThick = 0.36;
    const backZ = -7.18;
    const leftX = -8.18;

    // Back wall (brick lower + cream upper + wooden top cap)
    this.addBox(0, 0.45, backZ, 16.72, 0.9, wallThick, brickMat);
    this.addBox(0, 1.65, backZ, 16.72, 1.5, wallThick, creamMat);
    this.addBox(0, 2.45, backZ, 16.86, 0.14, wallThick + 0.08, trimMat);

    // Left wall (brick lower + cream upper + wooden top cap)
    this.addBox(leftX, 0.45, 0, wallThick, 0.9, 14.36, brickMat);
    this.addBox(leftX, 1.65, 0, wallThick, 1.5, 14.36, creamMat);
    this.addBox(leftX, 2.45, 0, wallThick + 0.08, 0.14, 14.5, trimMat);

    // Low cutaway right & front curb walls so isometric view stays open
    const rightX = 8.18;
    this.addBox(rightX, 0.25, 0, wallThick, 0.5, 14.36, brickMat);
    this.addBox(rightX, 0.54, 0, wallThick + 0.06, 0.1, 14.46, trimMat);

    const frontZ = 7.18;
    // Front-left curb up to entrance (entrance at x = 5.5, width ~2.8)
    this.addBox(-2.05, 0.25, frontZ, 12.26, 0.5, wallThick, brickMat);
    this.addBox(-2.05, 0.54, frontZ, 12.32, 0.1, wallThick + 0.06, trimMat);
    // Front-right curb
    this.addBox(7.6, 0.25, frontZ, 1.16, 0.5, wallThick, brickMat);
    this.addBox(7.6, 0.54, frontZ, 1.22, 0.1, wallThick + 0.06, trimMat);

    // Entrance pillars with brass finials
    const pillarGeo = new THREE.CylinderGeometry(0.22, 0.25, 1.45, 14);
    const finialGeo = new THREE.SphereGeometry(0.18, 12, 10);
    for (const px of [4.1, 6.9]) {
      const pillar = new THREE.Mesh(pillarGeo, trimMat);
      pillar.position.set(px, 0.725, frontZ);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      this.scene.add(pillar);

      const finial = new THREE.Mesh(finialGeo, brassMat);
      finial.position.set(px, 1.54, frontZ);
      finial.castShadow = true;
      this.scene.add(finial);
    }

    // Glowing warm yellow fairy light spheres along back & left cutaway walls
    const bulbGeo = new THREE.SphereGeometry(0.11, 12, 10);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffe89e,
      emissive: 0xffcc4d,
      emissiveIntensity: 1.35,
      roughness: 0.25,
    });
    const socketGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8);

    // Back wall fairy lights
    for (let x = -7.2; x <= 7.2; x += 1.2) {
      const sag = Math.sin(((x + 7.2) / 1.2) * Math.PI * 0.5) * 0.1;
      const y = 2.28 - sag;
      const z = backZ + 0.23;

      const socket = new THREE.Mesh(socketGeo, brassMat);
      socket.position.set(x, y + 0.09, z);
      this.scene.add(socket);

      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(x, y, z);
      this.scene.add(bulb);
    }

    // Left wall fairy lights
    for (let z = -6.0; z <= 6.0; z += 1.2) {
      const sag = Math.sin(((z + 6.0) / 1.2) * Math.PI * 0.5) * 0.1;
      const y = 2.28 - sag;
      const x = leftX + 0.23;

      const socket = new THREE.Mesh(socketGeo, brassMat);
      socket.position.set(x, y + 0.09, z);
      this.scene.add(socket);

      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(x, y, z);
      this.scene.add(bulb);
    }
  }

  private addBox(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
  ): void {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  private buildSnowBorder(snowMat: THREE.Material): void {
    const moundGeo = new THREE.SphereGeometry(1, 14, 10);
    const mounds: Array<[number, number, number, number]> = [];

    for (let x = -9.0; x <= 9.0; x += 1.8) {
      mounds.push([x, -8.3, 1.25, 0.45]);
    }
    for (let z = -7.0; z <= 7.0; z += 1.8) {
      mounds.push([-9.3, z, 1.25, 0.45]);
      mounds.push([9.3, z, 1.25, 0.45]);
    }
    for (let x = -9.0; x <= 9.0; x += 1.8) {
      if (x > 3.6 && x < 7.3) continue;
      mounds.push([x, 8.3, 1.25, 0.45]);
    }

    for (const [x, z, rx, ry] of mounds) {
      const mound = new THREE.Mesh(moundGeo, snowMat);
      mound.position.set(x, -0.08, z);
      mound.scale.set(rx, ry, rx * 0.85);
      mound.receiveShadow = true;
      mound.castShadow = true;
      this.scene.add(mound);
    }
  }

  private addPineTree(
    x: number,
    z: number,
    scale: number,
    snowMat: THREE.Material,
  ): void {
    const group = new THREE.Group();

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.25, 0.85, 10),
      new THREE.MeshStandardMaterial({ color: 0x6b4528, roughness: 0.85 }),
    );
    trunk.position.y = 0.425;
    trunk.castShadow = true;
    group.add(trunk);

    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0x3b7a57,
      roughness: 0.82,
    });

    const tiers = [
      { y: 1.15, r: 1.0, h: 1.25 },
      { y: 1.9, r: 0.76, h: 1.08 },
      { y: 2.55, r: 0.5, h: 0.9 },
    ];

    for (const tier of tiers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 10), foliageMat);
      cone.position.y = tier.y;
      cone.castShadow = true;
      cone.receiveShadow = true;
      group.add(cone);

      const snowCap = new THREE.Mesh(
        new THREE.ConeGeometry(tier.r * 0.76, tier.h * 0.42, 10),
        snowMat,
      );
      snowCap.position.y = tier.y + tier.h * 0.3;
      group.add(snowCap);
    }

    group.position.set(x, -0.08, z);
    group.scale.setScalar(scale);
    this.scene.add(group);
  }

  private createWoodPlankTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#cf945c';
      ctx.fillRect(0, 0, 512, 512);

      const plankRows = 8;
      const rowH = 512 / plankRows;
      const tones = ['#cf945c', '#c68950', '#d79d65', '#cb8e55'];

      for (let r = 0; r < plankRows; r++) {
        const y = r * rowH;
        const offset = (r % 2) * 128;
        const plankW = 256;
        for (let c = -1; c < 3; c++) {
          const x = c * plankW + offset;
          ctx.fillStyle = tones[(r + c + 4) % tones.length];
          ctx.fillRect(x, y, plankW, rowH);

          ctx.strokeStyle = 'rgba(110, 62, 24, 0.14)';
          ctx.lineWidth = 2;
          for (let g = 1; g <= 3; g++) {
            const gy = y + (rowH / 4) * g;
            ctx.beginPath();
            ctx.moveTo(x, gy);
            ctx.lineTo(x + plankW, gy);
            ctx.stroke();
          }

          ctx.strokeStyle = 'rgba(74, 42, 18, 0.38)';
          ctx.lineWidth = 3;
          ctx.strokeRect(x, y, plankW, rowH);
        }
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(3, 3);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }
}
