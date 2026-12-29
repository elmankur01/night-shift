// Главный цикл: создаёт сцену, считает время кадра, хранит состояние игры.
import * as THREE from 'three';
import { createFavela } from './arena-favela.js';
import { createWarehouse } from './arena-warehouse.js';
import { createPlayer } from './player.js';
import { createScreen } from './screen.js';
import { createSounds } from './sounds.js';
import { createGame } from './game.js';
import { createRobots } from './robots.js';
import { createRadar } from './radar.js';
import { createQuality } from './quality.js';
import { createTouchControls } from './touch.js';
import { createWeapon } from './weapon.js';

const MAX_FRAME_TIME = 0.1; // секунды: более долгий кадр считаем за 0,1

const canvas = document.getElementById('scene');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (error) {
  window.showLoadError('Браузер не смог включить 3D-графику (WebGL). Включите аппаратное ускорение или откройте игру в другом браузере.');
  throw error;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 250);
scene.add(camera); // оружие прикреплено к камере

const sounds = createSounds({ camera });
const player = createPlayer({ camera, canvas });

let state = 'menu'; // 'menu' | 'playing' | 'paused' | 'over'

const screen = createScreen({
  onPlay: requestControl,
  onResume: requestControl,
  onRestart: requestControl,
  onMenu: openMenu,
  onArena: selectArena,
});

const robots = createRobots({
  scene, player, sounds,
  onKill: () => game.robotDestroyed(),
  onPlayerHit: (damage, direction) => game.playerHit(damage, direction),
});

const weapon = createWeapon({
  scene, camera, canvas, player, robots, sounds,
  onChange: screen.setAmmo,
  onZoom: screen.setZoom,
});

const game = createGame({
  player, weapon, robots, screen, sounds,
  onGameOver() {
    state = 'over';
    releaseControls();
    weapon.silence();
    if (document.pointerLockElement) document.exitPointerLock();
  },
});

const radar = createRadar({ player, robots });

// ---------- Арены ----------

const ARENAS = {
  warehouse: { create: createWarehouse, recordKey: 'night-shift-record' },
  favela: { create: createFavela, recordKey: 'night-shift-record-favela' },
};
let arena = null;
let recordKey = '';

function selectArena(id) {
  const choice = ARENAS[id];
  // Арена строится при первом выборе, потом только показывается и прячется.
  if (!choice.arena) {
    choice.arena = choice.create();
    scene.add(choice.arena.group);
  }
  if (arena) arena.group.visible = false;
  arena = choice.arena;
  arena.group.visible = true;
  scene.background = arena.background;
  scene.fog = arena.fog;
  recordKey = choice.recordKey;
  prepareArena();
}

function prepareArena() {
  player.setArena(arena);
  robots.setArena(arena);
  weapon.setArena(arena);
  sounds.setArena(arena);
}

function openMenu() {
  if (state === 'paused') game.updateRecord(); // вышли посреди игры: набранное не пропадает
  screen.setLockError(false);
  state = 'menu';
  prepareArena(); // убирает роботов, следы и оружие
  screen.showMenu();
  resize();
}

// ---------- Касания ----------
// Чем нажали «Играть», тем и управляем: пальцем — касания, мышью — захват мыши.

const canLock = 'requestPointerLock' in canvas;
const hasTouch = navigator.maxTouchPoints > 0;
const quality = createQuality(renderer);
const touchControls = createTouchControls({ player, weapon, onPause: pause });
let touchMode = false;
let lastPointer = '';
window.addEventListener('pointerdown', (event) => { lastPointer = event.pointerType; }, true);
window.addEventListener('keydown', () => { lastPointer = ''; }, true);

function setTouchMode(on) {
  touchMode = on;
  screen.setTouch(on);
  quality.setTouch(on);
}

// Во весь экран и боком, если браузер умеет. iPhone не умеет — играем так.
async function enterFullscreen() {
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await window.screen.orientation.lock('landscape');
  } catch { /* не страшно */ }
}

document.addEventListener('fullscreenchange', () => {
  if (touchMode && !document.fullscreenElement && state === 'playing') pause(); // нажали «назад»
});

function releaseControls() {
  player.releaseKeys();
  weapon.releaseTrigger();
  touchControls.setActive(false);
}

function requestControl() {
  screen.setLockError(false);
  setTouchMode(!canLock || lastPointer === 'touch' || lastPointer === 'pen');
  if (!touchMode) {
    requestMouse();
    return;
  }
  sounds.unlock();
  enterFullscreen();
  play();
  touchControls.setActive(true);
}

// ---------- Захват мыши и пауза ----------
// Игра идёт только пока мышь захвачена. Esc снимает захват сам браузер,
// поэтому паузу включает событие pointerlockchange, а не клавиша.

const LOCK_RETRY_MS = 250;
const LOCK_TIMEOUT_MS = 3000;
let lockDeadline = 0; // 0 — захват сейчас не запрашиваем
let retryTimer = 0;

function requestMouse() {
  sounds.unlock(); // звук браузер разрешает включить только по щелчку
  screen.setWaiting(true);
  lockDeadline = performance.now() + LOCK_TIMEOUT_MS;
  tryLock();
}

function tryLock() {
  // Старые браузеры не возвращают Promise, для них есть событие pointerlockerror.
  try {
    canvas.requestPointerLock()?.catch(retryLock);
  } catch {
    retryLock();
  }
}

// Около секунды после Esc браузер отказывает в захвате, поэтому пробуем ещё.
function retryLock() {
  if (!lockDeadline) return;
  clearTimeout(retryTimer);
  if (performance.now() > lockDeadline) {
    cancelRequest();
    screen.setLockError(true);
    return;
  }
  retryTimer = setTimeout(tryLock, LOCK_RETRY_MS);
}

function cancelRequest() {
  if (!lockDeadline) return;
  lockDeadline = 0;
  clearTimeout(retryTimer);
  screen.setWaiting(false);
}

function pause() {
  cancelRequest();
  releaseControls();
  sounds.suspend(); // звуки замирают вместе с игрой
  if (state === 'playing') {
    state = 'paused';
    screen.showPause();
  }
  if (document.pointerLockElement) document.exitPointerLock();
}

document.addEventListener('pointerlockerror', retryLock);
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== canvas) {
    if (state === 'playing') pause();
    return;
  }
  if (!lockDeadline || !document.hasFocus()) { // запрос уже отменён
    pause();
    return;
  }
  cancelRequest();
  play();
});

function play() {
  sounds.resume();
  if (state !== 'paused') { // из меню и после поражения — всё с нуля
    game.setup({ record: recordKey, robotCount: screen.robotCount() });
    game.start();
  }
  state = 'playing';
  screen.showGame();
  resize();
}

// Пока ждём захвата мыши, Esc приходит как обычная клавиша и отменяет ожидание.
window.addEventListener('keydown', (event) => {
  if (event.code === 'Escape' && lockDeadline) cancelRequest();
});
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  // В меню слева панель: сдвигаем кадр, чтобы центр склада был в свободной части.
  if (state === 'menu' && width > 900) {
    camera.setViewOffset(width, height, -240, 0, width, height);
  } else {
    camera.clearViewOffset();
  }
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// Облёт арены на стартовом экране.
const calmMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const ORBIT_SPEED = 0.06; // радиан в секунду
let orbitAngle = 0.75;

function updateOrbit(dt) {
  if (!calmMotion.matches) orbitAngle += ORBIT_SPEED * dt;
  const { x, y, z, lookY } = arena.orbit;
  camera.position.set(Math.cos(orbitAngle) * x, y, Math.sin(orbitAngle) * z);
  camera.lookAt(0, lookY, 0);
}

let previousTime = null;

function frame(now) {
  const elapsed = previousTime === null ? 0 : (now - previousTime) / 1000;
  previousTime = now;
  const dt = Math.min(Math.max(elapsed, 0), MAX_FRAME_TIME);

  if (state === 'menu') {
    updateOrbit(dt);
    arena.update(dt);
  } else if (state === 'playing') {
    player.update(dt);
    arena.update(dt);
    robots.update(dt);
    // После игрока: стреляем туда, куда камера смотрит в этом кадре. Погибший не стреляет.
    if (state === 'playing') weapon.update(dt);
    game.update(dt);
    radar.update();
  } // на паузе ничего не обновляем, только рисуем кадр
  quality.update(elapsed);
  renderer.render(scene, camera);
}

selectArena(screen.selectedArena());
renderer.setAnimationLoop(frame);
screen.ready();
if (!canLock && !hasTouch) screen.needComputer();
// Подсказки по управлению показываем сразу подходящие.
else if (hasTouch && (!canLock || !window.matchMedia('(any-pointer: fine)').matches)) setTouchMode(true);
