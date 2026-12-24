import * as THREE from 'three';
import './style.css';
import { PlushPress } from './economy/PlushPress';
import { ShopperManager } from './economy/ShopperManager';
import { StuffingBlower } from './economy/StuffingBlower';
import { ToyShelf } from './economy/ToyShelf';
import { PlayerController } from './player/PlayerController';
import { FloatingJoystick } from './ui/FloatingJoystick';
import { Hud } from './ui/Hud';
import { SoundEffects } from './ui/SoundEffects';
import { WorkshopWorld } from './world/WorkshopWorld';

const appEl = document.getElementById('app');
if (!appEl) {
  throw new Error('Missing #app container');
}

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
appEl.appendChild(renderer.domElement);

const world = new WorkshopWorld(window.innerWidth / window.innerHeight);
const sfx = new SoundEffects();
const unlockAudio = (): void => {
  sfx.unlock();
};
window.addEventListener('pointerdown', unlockAudio, { once: true });
window.addEventListener('keydown', unlockAudio, { once: true });

const joystick = new FloatingJoystick(appEl);
const hud = new Hud(appEl, sfx);
const player = new PlayerController(world.scene, joystick, world.bounds);
player.setItemChangeCallback((kind) => {
  sfx.playPop(kind === 'pickup' ? 540 : 410);
});

const plushPress = new PlushPress(world.scene);
const stuffingBlower = new StuffingBlower(world.scene);
const toyShelf = new ToyShelf(world.scene);
const shopperManager = new ShopperManager(world.scene);

let coins = 0;
const goldenButtons = 0;
const projVec = new THREE.Vector3();

const getObjectiveHint = (): string => {
  if (shopperManager.hasFloorCoins()) {
    return 'Collect gold coins near the Checkout Counter!';
  }
  if (player.hasItem('fluffy_bear')) {
    return 'Drop fluffy brown bears onto the Toy Shelf';
  }
  if (player.hasItem('flat_bear')) {
    return 'Feed flat pink bears into the Stuffing Blower';
  }
  if (stuffingBlower.hasOutputItems()) {
    return 'Pick up fluffy bears from the Stuffing Blower output';
  }
  return 'Pick up flat pink bears at the Plush Press';
};

hud.update(coins, goldenButtons, player.getStackCount(), player.maxStack, getObjectiveHint(), false);

const onResize = (): void => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  world.resize(window.innerWidth / window.innerHeight);
};
window.addEventListener('resize', onResize);

let lastTime = performance.now();
const animate = (now: number): void => {
  requestAnimationFrame(animate);

  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  player.update(dt);
  world.updateCamera(player.getPosition(), dt);

  plushPress.update(dt, world.scene, player);
  stuffingBlower.update(dt, world.scene, player);
  toyShelf.update(dt, world.scene, player);
  shopperManager.update(dt, world.scene, toyShelf, player, (amount, worldPos) => {
    coins += amount;
    sfx.playCoin();

    projVec.copy(worldPos);
    projVec.y += 0.6;
    projVec.project(world.camera);
    const sx = (projVec.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
    hud.spawnCoinPopup(sx, sy, amount);
  });

  hud.update(
    coins,
    goldenButtons,
    player.getStackCount(),
    player.maxStack,
    getObjectiveHint(),
    player.hasMoved(),
  );
  renderer.render(world.scene, world.camera);
};

requestAnimationFrame(animate);
