import * as THREE from 'three';

export type BearType = 'flat_bear' | 'fluffy_bear';

const flatBearMat = new THREE.MeshStandardMaterial({
  color: 0xf9a8d4,
  roughness: 0.75,
});
const flatBellyMat = new THREE.MeshStandardMaterial({
  color: 0xfdf2f8,
  roughness: 0.75,
});

const fluffyBearMat = new THREE.MeshStandardMaterial({
  color: 0xb87a4b,
  roughness: 0.75,
});
const fluffySnoutMat = new THREE.MeshStandardMaterial({
  color: 0xf3d8bc,
  roughness: 0.75,
});
const bearDetailMat = new THREE.MeshStandardMaterial({
  color: 0x3b2820,
  roughness: 0.6,
});

const flatBodyGeo = new THREE.CylinderGeometry(0.32, 0.34, 0.14, 16);
const flatEarGeo = new THREE.SphereGeometry(0.11, 12, 10);
const flatBellyGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.15, 14);

const fluffyTorsoGeo = new THREE.SphereGeometry(0.28, 16, 14);
const fluffyHeadGeo = new THREE.SphereGeometry(0.23, 16, 14);
const fluffyEarGeo = new THREE.SphereGeometry(0.09, 12, 10);
const fluffySnoutGeo = new THREE.SphereGeometry(0.1, 12, 10);
const fluffyNoseGeo = new THREE.SphereGeometry(0.04, 10, 8);

const coinGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.08, 20);
const coinRimGeo = new THREE.TorusGeometry(0.17, 0.03, 8, 20);
const coinMat = new THREE.MeshStandardMaterial({
  color: 0xf4c44e,
  metalness: 0.7,
  roughness: 0.28,
  emissive: 0x5c3c00,
  emissiveIntensity: 0.18,
});

export function createBearMesh(type: BearType): THREE.Group {
  const group = new THREE.Group();

  if (type === 'flat_bear') {
    const body = new THREE.Mesh(flatBodyGeo, flatBearMat);
    body.scale.set(1.05, 1, 0.9);
    body.position.y = 0.07;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const belly = new THREE.Mesh(flatBellyGeo, flatBellyMat);
    belly.position.set(0, 0.075, 0.03);
    group.add(belly);

    const earL = new THREE.Mesh(flatEarGeo, flatBearMat);
    earL.scale.set(1, 0.65, 1);
    earL.position.set(-0.23, 0.08, -0.25);
    earL.castShadow = true;
    group.add(earL);

    const earR = new THREE.Mesh(flatEarGeo, flatBearMat);
    earR.scale.set(1, 0.65, 1);
    earR.position.set(0.23, 0.08, -0.25);
    earR.castShadow = true;
    group.add(earR);
  } else {
    const torso = new THREE.Mesh(fluffyTorsoGeo, fluffyBearMat);
    torso.scale.set(1, 0.95, 0.92);
    torso.position.y = 0.24;
    torso.castShadow = true;
    torso.receiveShadow = true;
    group.add(torso);

    const head = new THREE.Mesh(fluffyHeadGeo, fluffyBearMat);
    head.position.set(0, 0.52, 0.02);
    head.castShadow = true;
    group.add(head);

    const earL = new THREE.Mesh(fluffyEarGeo, fluffyBearMat);
    earL.position.set(-0.18, 0.7, -0.02);
    earL.castShadow = true;
    group.add(earL);

    const earR = new THREE.Mesh(fluffyEarGeo, fluffyBearMat);
    earR.position.set(0.18, 0.7, -0.02);
    earR.castShadow = true;
    group.add(earR);

    const snout = new THREE.Mesh(fluffySnoutGeo, fluffySnoutMat);
    snout.scale.set(1.15, 0.9, 0.85);
    snout.position.set(0, 0.49, 0.21);
    group.add(snout);

    const nose = new THREE.Mesh(fluffyNoseGeo, bearDetailMat);
    nose.position.set(0, 0.52, 0.29);
    group.add(nose);
  }

  return group;
}

export function getBearStackHeight(type: BearType): number {
  return type === 'flat_bear' ? 0.16 : 0.48;
}

export function createCoinMesh(): THREE.Group {
  const coinGroup = new THREE.Group();
  const disc = new THREE.Mesh(coinGeo, coinMat);
  disc.castShadow = true;
  coinGroup.add(disc);

  const rim = new THREE.Mesh(coinRimGeo, coinMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.04;
  coinGroup.add(rim);
  return coinGroup;
}
