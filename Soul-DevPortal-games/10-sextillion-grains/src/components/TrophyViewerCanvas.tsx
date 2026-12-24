import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { MonumentId } from '../game/engine/config.ts';
import { buildMonumentModel } from '../game/models/TrophyModels.ts';

interface TrophyViewerCanvasProps {
  monumentId: MonumentId;
  unlocked: boolean;
}

export function TrophyViewerCanvas({ monumentId, unlocked }: TrophyViewerCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(120, container.clientWidth);
    const height = Math.max(120, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 40);
    camera.position.set(0, 2.5, 5.4);
    camera.lookAt(0, 1.35, 0);

    const hemi = new THREE.HemisphereLight('#fff6e5', '#42281a', 1.15);
    const key = new THREE.DirectionalLight('#fff2d1', 2.4);
    key.position.set(4, 7, 6);
    const rim = new THREE.DirectionalLight('#00e5ff', 1.1);
    rim.position.set(-5, 3, -4);
    scene.add(hemi, key, rim);

    const model = buildMonumentModel(monumentId);
    if (!unlocked) {
      model.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.material = new THREE.MeshStandardMaterial({
            color: '#3f352e',
            roughness: 0.9,
            metalness: 0.1,
          });
        }
      });
    }
    scene.add(model);

    let dragRot = 0;
    let isDragging = false;
    let lastX = 0;

    const onDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (!isDragging) return;
      dragRot += (e.clientX - lastX) * 0.015;
      lastX = e.clientX;
    };
    const onUp = () => {
      isDragging = false;
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!isDragging) dragRot += 0.01;
      model.rotation.y = dragRot;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      renderer.dispose();
      model.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else m.dispose();
        }
      });
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, [monumentId, unlocked]);

  return (
    <div
      ref={containerRef}
      className="h-36 w-full cursor-grab overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_50%_40%,rgba(255,215,120,0.22),rgba(32,19,14,0.85))] active:cursor-grabbing"
    />
  );
}
