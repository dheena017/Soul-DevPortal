import * as THREE from 'three';

export function createPadVisual(
  color: number,
  radius = 1.05,
): THREE.Group {
  const group = new THREE.Group();

  const fillGeo = new THREE.CircleGeometry(radius * 0.9, 28);
  const fillMat = new THREE.MeshStandardMaterial({
    color,
    transparent: true,
    opacity: 0.22,
    roughness: 0.9,
  });
  const fill = new THREE.Mesh(fillGeo, fillMat);
  fill.rotation.x = -Math.PI / 2;
  fill.position.y = 0.015;
  group.add(fill);

  const ringGeo = new THREE.RingGeometry(radius * 0.86, radius, 32);
  const ringMat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  group.add(ring);

  return group;
}
