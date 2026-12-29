// Игрок: обзор мышью, ходьба, бег, прыжок, гравитация, столкновения и здоровье.
// Для столкновений игрок — вертикальная коробка, как и все препятствия арены.
import * as THREE from 'three';

const RADIUS = 0.35;      // половина ширины игрока, метры
const BODY_HEIGHT = 1.75;
const EYE_HEIGHT = 1.62;

const WALK_SPEED = 4.5;   // метры в секунду
const RUN_SPEED = 7.5;
const GROUND_RESPONSE = 14; // как быстро скорость догоняет нажатые клавиши
const AIR_RESPONSE = 5;

const GRAVITY = 20;
const JUMP_HEIGHT = 1.8;  // чуть выше самого большого ящика (1,6 м)
const JUMP_SPEED = Math.sqrt(2 * GRAVITY * JUMP_HEIGHT);

const MAX_HEALTH = 100;

const MOUSE_SENSITIVITY = 0.0022; // радиан на пиксель
const MAX_PITCH = Math.PI / 2 - 0.02;

// Кадр делится на короткие отрезки: за один отрезок игрок проходит не больше
// нескольких сантиметров и не может проскочить сквозь препятствие.
const MAX_STEP = 1 / 120;
const SKIN = 0.001; // крошечный зазор, чтобы не цепляться за соседние грани

const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'Space']);

export function createPlayer({ camera, canvas }) {
  let colliders = [];
  let spawn = new THREE.Vector3();
  const position = new THREE.Vector3(); // точка между ступнями
  const velocity = new THREE.Vector3();
  const keys = new Set();
  const stick = { x: 0, y: 0, running: false }; // джойстик на телефоне: вправо и вниз
  let jumpHeld = false;
  let yaw = 0;
  let pitch = 0;
  let lookScale = 1; // в прицеле винтовки мышь медленнее
  let grounded = true;
  let health = MAX_HEALTH;
  const body = new THREE.Box3();

  const isControlled = () => document.pointerLockElement === canvas;

  // event.code — физическая клавиша, поэтому русская раскладка не мешает.
  window.addEventListener('keydown', (event) => {
    if (!isControlled()) return;
    if (event.metaKey) { // macOS не сообщает об отпускании клавиш, зажатых вместе с Cmd
      keys.clear();
      return;
    }
    if (!GAME_KEYS.has(event.code)) return;
    event.preventDefault();
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));

  // Смещение мыши уже накоплено за кадр, на время кадра его не умножаем.
  document.addEventListener('mousemove', (event) => {
    if (isControlled()) turn(event.movementX * MOUSE_SENSITIVITY, event.movementY * MOUSE_SENSITIVITY);
  });

  // Поворот взгляда в радианах: вправо и вниз
  function turn(right, down) {
    yaw -= right * lookScale;
    pitch = THREE.MathUtils.clamp(pitch - down * lookScale, -MAX_PITCH, MAX_PITCH);
  }

  function releaseKeys() {
    keys.clear();
    stick.x = stick.y = 0;
    stick.running = jumpHeld = false;
  }

  // skin не даёт полу под ногами и потолку мешать движению вбок.
  function overlaps(box, skin) {
    return position.x + RADIUS > box.min.x && position.x - RADIUS < box.max.x
      && position.z + RADIUS > box.min.z && position.z - RADIUS < box.max.z
      && position.y + BODY_HEIGHT > box.min.y + skin && position.y < box.max.y - skin;
  }

  // Сдвиг по одной горизонтальной оси. При касании гасится только эта ось,
  // по второй игрок продолжает двигаться — так получается скольжение вдоль стены.
  function moveSideways(axis, distance) {
    if (distance === 0) return;
    position[axis] += distance;
    for (const box of colliders) {
      if (!overlaps(box, SKIN)) continue;
      position[axis] = distance > 0
        ? box.min[axis] - RADIUS - SKIN
        : box.max[axis] + RADIUS + SKIN;
      velocity[axis] = 0;
    }
  }

  function moveVertically(distance) {
    position.y += distance;
    grounded = false;
    for (const box of colliders) {
      if (!overlaps(box, 0)) continue;
      if (distance > 0) {
        position.y = box.min.y - BODY_HEIGHT;
      } else {
        position.y = box.max.y;
        grounded = true;
      }
      velocity.y = 0;
    }
    if (position.y <= 0) {
      position.y = 0;
      velocity.y = 0;
      grounded = true;
    }
  }

  function step(dt) {
    let forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS')) - stick.y;
    let right = Number(keys.has('KeyD')) - Number(keys.has('KeyA')) + stick.x;
    const length = Math.max(Math.hypot(forward, right), 1); // по диагонали не быстрее, чем прямо
    const running = keys.has('ShiftLeft') || keys.has('ShiftRight') || stick.running;
    const speed = (running ? RUN_SPEED : WALK_SPEED) / length;
    forward *= speed;
    right *= speed;

    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const targetX = right * cos - forward * sin;
    const targetZ = -right * sin - forward * cos;
    const blend = 1 - Math.exp(-(grounded ? GROUND_RESPONSE : AIR_RESPONSE) * dt);
    velocity.x += (targetX - velocity.x) * blend;
    velocity.z += (targetZ - velocity.z) * blend;

    if (grounded && (jumpHeld || keys.has('Space'))) velocity.y = JUMP_SPEED;

    moveSideways('x', velocity.x * dt);
    moveSideways('z', velocity.z * dt);

    const rise = velocity.y * dt - 0.5 * GRAVITY * dt * dt;
    velocity.y -= GRAVITY * dt;
    moveVertically(rise);
  }

  function update(dt) {
    const steps = Math.ceil(dt / MAX_STEP);
    for (let i = 0; i < steps; i++) step(dt / steps);

    camera.position.set(position.x, position.y + EYE_HEIGHT, position.z);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
  }

  function reset() {
    position.copy(spawn);
    velocity.set(0, 0, 0);
    releaseKeys();
    yaw = pitch = 0;
    grounded = true;
    health = MAX_HEALTH;
  }

  // Коробка тела: по ней роботы определяют попадание.
  function bounds() {
    body.min.set(position.x - RADIUS, position.y, position.z - RADIUS);
    body.max.set(position.x + RADIUS, position.y + BODY_HEIGHT, position.z + RADIUS);
    return body;
  }

  return {
    position,
    update,
    reset,
    setArena(arena) {
      colliders = arena.colliders;
      spawn = arena.spawn;
      reset();
    },
    bounds,
    get health() { return health; },
    get yaw() { return yaw; },
    takeDamage(amount) { health = Math.max(health - amount, 0); },
    releaseKeys,
    turn,
    setStick(x, y, running) { Object.assign(stick, { x, y, running }); },
    setJump(held) { jumpHeld = held; },
    setLookScale(scale) { lookScale = scale; },
  };
}
