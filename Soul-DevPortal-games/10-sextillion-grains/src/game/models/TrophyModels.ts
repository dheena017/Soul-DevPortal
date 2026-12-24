import * as THREE from 'three';
import { MonumentId } from '../engine/config.ts';
import { TextureLibrary } from '../three/ProceduralTextures.ts';

export function buildMonumentModel(id: MonumentId): THREE.Group {
  const g = new THREE.Group();
  const ricePbr = TextureLibrary.getRicePbr(2, 2);
  const riceMat = new THREE.MeshStandardMaterial({
    map: ricePbr.map,
    bumpMap: ricePbr.bumpMap,
    bumpScale: 0.08,
    roughness: 0.5,
  });

  // Pedestal base
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(1.65, 1.85, 0.36, 32),
    new THREE.MeshStandardMaterial({ color: '#5d4037', roughness: 0.65, metalness: 0.15 }),
  );
  plinth.position.y = 0.18;
  plinth.receiveShadow = true;
  g.add(plinth);

  if (id === 'onigiri_shrine') {
    // Steaming Onigiri Shrine with Torii Gate
    const tri = new THREE.Shape();
    tri.moveTo(-1.05, 0);
    tri.lineTo(1.05, 0);
    tri.quadraticCurveTo(0.25, 1.95, 0, 2.02);
    tri.quadraticCurveTo(-0.25, 1.95, -1.05, 0);
    const onigiriGeo = new THREE.ExtrudeGeometry(tri, {
      depth: 0.68,
      bevelEnabled: true,
      bevelThickness: 0.24,
      bevelSize: 0.2,
      bevelSegments: 5,
    });
    onigiriGeo.center();
    const onigiri = new THREE.Mesh(onigiriGeo, riceMat);
    onigiri.position.y = 1.48;
    onigiri.castShadow = true;
    g.add(onigiri);

    // Nori seaweed wrap
    const nori = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.85, 1.24),
      new THREE.MeshStandardMaterial({ color: '#172e21', roughness: 0.72 }),
    );
    nori.position.y = 0.88;
    g.add(nori);

    // Miniature red torii arch framing behind
    const redMat = new THREE.MeshStandardMaterial({ color: '#c0392b', roughness: 0.5 });
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 2.4, 10), redMat);
    postL.position.set(-1.15, 1.45, -0.78);
    const postR = postL.clone();
    postR.position.x = 1.15;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.2, 0.2), redMat);
    beam.position.set(0, 2.65, -0.78);
    g.add(postL, postR, beam);
  } else if (id === 'biryani_cauldron') {
    // Giant Golden Biryani Cauldron
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#ffd700',
      metalness: 0.9,
      roughness: 0.2,
      emissive: '#8f5200',
      emissiveIntensity: 0.2,
    });
    const pot = new THREE.Mesh(new THREE.SphereGeometry(1.32, 28, 18, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58), goldMat);
    pot.position.y = 1.25;
    pot.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.12, 12, 32), goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.56;
    const mound = new THREE.Mesh(
      new THREE.SphereGeometry(1.18, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({
        map: ricePbr.map,
        bumpMap: ricePbr.bumpMap,
        bumpScale: 0.09,
        color: '#f7b731',
        emissive: '#804d00',
        emissiveIntensity: 0.25,
      }),
    );
    mound.position.y = 1.5;
    g.add(pot, rim, mound);
  } else if (id === 'rice_cake_wall') {
    // Great Wall of Rice Cakes
    const cakeMat = new THREE.MeshStandardMaterial({
      color: '#f2dcb4',
      map: ricePbr.map,
      bumpMap: ricePbr.bumpMap,
      bumpScale: 0.08,
      roughness: 0.65,
    });
    const baseWall = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.82, 0.72), cakeMat);
    baseWall.position.y = 0.76;
    baseWall.castShadow = true;
    g.add(baseWall);
    for (let i = -2; i <= 2; i++) {
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.68), cakeMat);
      merlon.position.set(i * 0.5, 1.32, 0);
      g.add(merlon);
    }
    for (const side of [-1.25, 1.25]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 1.85, 8), cakeMat);
      tower.position.set(side, 1.26, 0);
      tower.castShadow = true;
      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(0.62, 0.55, 8),
        new THREE.MeshStandardMaterial({ color: '#c08446', roughness: 0.6 }),
      );
      cap.position.set(side, 2.42, 0);
      g.add(tower, cap);
    }
  } else {
    // Glowing Planetary Rice Moon
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(1.12, 32, 24),
      new THREE.MeshStandardMaterial({
        map: ricePbr.map,
        bumpMap: ricePbr.bumpMap,
        bumpScale: 0.12,
        color: '#faf8f0',
        emissive: '#00e5ff',
        emissiveIntensity: 0.32,
        roughness: 0.38,
      }),
    );
    moon.position.y = 1.72;
    const ring1 = new THREE.Mesh(
      new THREE.RingGeometry(1.42, 1.88, 48),
      new THREE.MeshBasicMaterial({
        color: '#00e5ff',
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      }),
    );
    ring1.position.y = 1.72;
    ring1.rotation.x = Math.PI * 0.38;
    ring1.rotation.y = 0.25;

    const ring2 = new THREE.Mesh(
      new THREE.RingGeometry(1.94, 2.15, 48),
      new THREE.MeshBasicMaterial({
        color: '#ffd700',
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
      }),
    );
    ring2.position.copy(ring1.position);
    ring2.rotation.copy(ring1.rotation);
    g.add(moon, ring1, ring2);
  }

  return g;
}
