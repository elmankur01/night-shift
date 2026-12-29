// Оружие игрока: автомат, дробовик, снайперская винтовка и нож.
// Выстрелы и удары — лучи из центра экрана, у каждого оружия свой магазин.
import * as THREE from 'three';
import { drawCanvas } from './model-kit.js';
import { createWeaponModels } from './weapon-models.js';

// Урон: у робота 3 единицы здоровья. interval и reload — в секундах, spread — в радианах.
export const WEAPONS = [
  { id: 'rifle', name: 'Автомат', damage: 1, interval: 1 / 8, magazine: 30, reload: 1.5, kick: 1, flash: 1, sound: 'shot', reloadSound: 'reloadRifle' },
  { id: 'shotgun', name: 'Дробовик', damage: 0.6, pellets: 9, spread: 0.045, interval: 0.85, magazine: 6, reload: 2.2, kick: 3, flash: 1.6, sound: 'shotgunShot', afterSound: 'pump', reloadSound: 'reloadShotgun' },
  { id: 'sniper', name: 'Винтовка', damage: 3, interval: 1.2, magazine: 5, reload: 2.4, kick: 3.5, flash: 1.4, zoom: 4, sound: 'sniperShot', afterSound: 'bolt', reloadSound: 'reloadSniper' },
  { id: 'knife', name: 'Нож', damage: 3, interval: 0.55, reach: 2.2, sound: 'knifeSwing' },
];

const RANGE = 100;            // метры
const DRAW_TIME = 0.35;       // достать другое оружие
const SWING_TIME = 0.28;
const CLICK_MEMORY = 0.2;     // щелчок чуть раньше срока тоже засчитывается
const WHEEL_PAUSE_MS = 180;   // одно движение колеса — одно переключение
// Удар ножа — веер лучей (вправо, вверх): точно попадать в центр не нужно
const KNIFE_FAN = [[0, 0], [0, -0.2], [0.15, 0], [-0.15, 0], [0, -0.42], [0.3, -0.1], [-0.3, -0.1]];

const BASE_FOV = 70;
const FLASH_TIME = 0.05;
const RECOIL_ANGLE = 0.012;   // радиан: насколько выстрел подбрасывает взгляд
const RECOIL_SHIFT = 0.06;    // насколько оружие отходит назад
const RECOIL_RETURN = 12;     // как быстро всё возвращается

const MAX_MARKS = 50;
const MARK_SIZE = 0.13;

// Модель уменьшена и придвинута к камере: на экране размер тот же,
// зато она не протыкает стену, когда игрок стоит к ней вплотную.
const MODEL_SCALE = 0.4;
const MODEL_POSITION = new THREE.Vector3(0.25, -0.25, -0.5);

export function createWeapon({ scene, camera, canvas, player, robots, sounds, onChange, onZoom }) {
  const models = createWeaponModels();
  const holder = new THREE.Group();
  holder.scale.setScalar(MODEL_SCALE);
  holder.visible = false; // на стартовом экране оружия не видно
  for (const { mesh } of Object.values(models)) holder.add(mesh);
  const flash = createFlash();
  holder.add(flash);
  camera.add(holder);

  const flashLight = new THREE.PointLight('#ffc27a', 0, 9, 1.8);
  scene.add(flashLight);

  let surfaces = []; // то, что останавливает пулю на текущей арене
  const raycaster = new THREE.Raycaster();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const forward = new THREE.Vector3();

  const markGeometry = new THREE.PlaneGeometry(MARK_SIZE, MARK_SIZE);
  const markMaterial = new THREE.MeshBasicMaterial({
    map: createMarkTexture(),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const marks = []; // от старых к новым
  const FORWARD = new THREE.Vector3(0, 0, 1);

  // Патроны и пауза между выстрелами свои у каждого оружия
  const states = WEAPONS.map((type) => ({ type, ammo: type.magazine ?? 0, cooldown: 0 }));
  let current = states[0];
  let reloadLeft = 0;
  let stopHandling = () => {}; // обрывает звук перезарядки, цевья или затвора
  let drawLeft = 0;
  let swingLeft = 0;
  let triggerHeld = false;
  let clickLeft = 0;      // короткий щелчок между двумя кадрами тоже должен выстрелить
  let zoomHeld = false;
  let zoomed = false;
  let flashLeft = 0;
  let recoil = 0;         // 0…1 и выше при стрельбе очередью
  let lastWheel = -Infinity;

  const isControlled = () => document.pointerLockElement === canvas;

  document.addEventListener('mousedown', (event) => {
    if (!isControlled()) return;
    if (event.button === 0) {
      setTrigger(true);
    } else if (event.button === 2) {
      zoomHeld = true;
    }
  });
  document.addEventListener('mouseup', (event) => {
    if (event.button === 0) setTrigger(false);
    if (event.button === 2) zoomHeld = false;
  });
  document.addEventListener('contextmenu', (event) => {
    if (isControlled()) event.preventDefault();
  });
  window.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.repeat || !isControlled()) return;
    if (event.code === 'KeyR') startReload();
    const slot = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
    if (slot && states[slot[1] - 1]) select(states[slot[1] - 1]);
  });
  window.addEventListener('wheel', (event) => {
    if (!isControlled() || !event.deltaY || event.timeStamp - lastWheel < WHEEL_PAUSE_MS) return;
    lastWheel = event.timeStamp;
    const next = states.indexOf(current) + Math.sign(event.deltaY);
    select(states[(next + states.length) % states.length]);
  }, { passive: true });

  function setTrigger(held) {
    triggerHeld = held;
    if (held) clickLeft = CLICK_MEMORY;
  }

  function report() {
    onChange({
      index: states.indexOf(current),
      ammo: current.ammo,
      size: current.type.magazine ?? null, // у ножа патронов нет
      reloading: reloadLeft > 0,
    });
  }

  function select(state) {
    if (state === current) return;
    current = state;
    reloadLeft = 0; // незаконченная перезарядка пропадает, вместе со звуком
    stopHandling();
    drawLeft = DRAW_TIME;
    swingLeft = flashLeft = recoil = clickLeft = 0;
    setZoom(false);
    sounds.play('weaponSwitch');
    report();
  }

  function startReload() {
    const { magazine, reload } = current.type;
    if (!magazine || reloadLeft > 0 || drawLeft > 0 || current.ammo === magazine) return;
    reloadLeft = reload;
    stopHandling();
    stopHandling = sounds.play(current.type.reloadSound);
    report();
  }

  // В прицеле обзор уже, а мышь во столько же раз медленнее.
  function setZoom(on) {
    if (zoomed === on) return;
    zoomed = on;
    const zoom = on ? current.type.zoom : 1;
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(BASE_FOV / 2)) / zoom));
    camera.updateProjectionMatrix();
    player.setLookScale(1 / zoom);
    onZoom(on);
  }

  function update(dt) {
    holder.visible = true;
    // Камеру каждый кадр ставит игрок, отдача добавляется поверх.
    recoil *= Math.exp(-RECOIL_RETURN * dt);
    camera.rotation.x = Math.min(camera.rotation.x + recoil * RECOIL_ANGLE, Math.PI / 2);
    camera.updateMatrixWorld();

    flashLeft -= dt;
    swingLeft = Math.max(swingLeft - dt, 0);
    drawLeft = Math.max(drawLeft - dt, 0);
    for (const state of states) state.cooldown -= dt;
    if (reloadLeft > 0) {
      reloadLeft -= dt;
      if (reloadLeft <= 0) {
        reloadLeft = 0;
        current.ammo = current.type.magazine;
        report();
      }
    }

    const { type } = current;
    const wantsToShoot = triggerHeld || clickLeft > 0;
    const isEmpty = type.magazine && current.ammo === 0;
    if (reloadLeft > 0 || drawLeft > 0 || isEmpty) {
      if (clickLeft > 0 && isEmpty && reloadLeft === 0 && drawLeft === 0) {
        sounds.play('empty');
        clickLeft = 0;
      }
    } else if (current.cooldown <= 0 && wantsToShoot) {
      clickLeft = 0;
      if (type.reach) stab();
      else shoot();
      // Опоздание кадра вычитается, поэтому очередь идёт ровно 8 раз в секунду.
      current.cooldown = Math.max(current.cooldown, -dt) + type.interval;
    }
    clickLeft = Math.max(clickLeft - dt, 0);

    setZoom(Boolean(type.zoom) && zoomHeld && reloadLeft === 0 && drawLeft === 0);
    animate();
  }

  // Луч из центра экрана, отклонённый вправо и вверх на заданные углы.
  function cast(sideways, upwards, range) {
    camera.matrixWorld.extractBasis(right, up, forward);
    raycaster.ray.origin.setFromMatrixPosition(camera.matrixWorld);
    raycaster.ray.direction.copy(forward).negate()
      .addScaledVector(right, Math.tan(sideways))
      .addScaledVector(up, Math.tan(upwards))
      .normalize();
    raycaster.far = range;
    // Ближайшее препятствие останавливает пулю: дальше первого попадания не смотрим.
    const [hit] = raycaster.intersectObjects([...surfaces, ...robots.meshes], false);
    return hit;
  }

  function shoot() {
    const { type } = current;
    current.ammo -= 1;
    flashLeft = FLASH_TIME;
    recoil += type.kick;
    sounds.play(type.sound);
    if (type.afterSound) stopHandling = sounds.play(type.afterSound);
    flash.rotation.z = Math.random() * Math.PI;

    // Урон всей дроби складывается, чтобы робот получил его один раз.
    const damage = new Map();
    for (let i = 0; i < (type.pellets ?? 1); i++) {
      const radius = Math.sqrt(Math.random()) * (type.spread ?? 0);
      const angle = Math.random() * Math.PI * 2;
      const hit = cast(Math.cos(angle) * radius, Math.sin(angle) * radius, RANGE);
      if (!hit) continue;
      const robot = robots.ownerOf(hit.object);
      // Пуля в голову уничтожает робота сразу, из любого оружия
      const power = robots.isHead(hit.object) ? Infinity : type.damage;
      if (robot) damage.set(robot, (damage.get(robot) ?? 0) + power);
      else addMark(hit);
    }
    for (const [robot, amount] of damage) robots.hit(robot, amount, amount === Infinity);
    report();
  }

  function stab() {
    const { type } = current;
    swingLeft = SWING_TIME;
    sounds.play(type.sound);
    let wall = false;
    for (const [sideways, upwards] of KNIFE_FAN) {
      const hit = cast(sideways, upwards, type.reach);
      if (!hit) continue;
      const robot = robots.ownerOf(hit.object);
      if (robot) {
        robots.hit(robot, type.damage);
        return;
      }
      wall = true;
    }
    if (wall) sounds.play('knifeWall');
  }

  function addMark(hit) {
    const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
    if (normal.dot(raycaster.ray.direction) > 0) normal.negate();
    const mark = new THREE.Mesh(markGeometry, markMaterial);
    mark.name = 'mark';
    mark.position.copy(hit.point).addScaledVector(normal, 0.004);
    mark.quaternion.setFromUnitVectors(FORWARD, normal);
    mark.rotateZ(Math.random() * Math.PI * 2);
    scene.add(mark);
    marks.push(mark);
    if (marks.length > MAX_MARKS) scene.remove(marks.shift());
  }

  function animate() {
    const { type } = current;
    const { muzzle, rest } = models[type.id];
    for (const [id, { mesh }] of Object.entries(models)) mesh.visible = id === type.id && !zoomed;
    const { mesh } = models[type.id];
    mesh.position.set(...rest.position);
    mesh.rotation.set(...rest.rotation);

    const reloadPart = reloadLeft > 0 ? 1 - reloadLeft / type.reload : 0;
    // При перезарядке и смене оружие опускается
    const dip = Math.max(Math.sin(reloadPart * Math.PI), drawLeft / DRAW_TIME);
    const swing = Math.sin((swingLeft / SWING_TIME) * Math.PI);
    holder.position.copy(MODEL_POSITION);
    holder.position.x -= swing * 0.26;
    holder.position.y += swing * 0.1 - dip * 0.24;
    holder.position.z += Math.min(recoil, 3) * RECOIL_SHIFT - swing * 0.3;
    holder.position.multiplyScalar(MODEL_SCALE);
    holder.rotation.set(Math.min(recoil, 3) * 0.07 - dip * 0.6 - swing * 0.5, swing * 0.7, dip * 0.25 + swing * 0.5);

    flash.visible = flashLeft > 0 && !zoomed;
    flash.position.copy(muzzle);
    flash.scale.setScalar(type.flash ?? 1);
    flashLight.intensity = flashLeft > 0 ? 14 * type.flash : 0;
    if (flashLeft > 0) flash.getWorldPosition(flashLight.position);
  }

  function releaseTrigger() {
    triggerHeld = zoomHeld = false;
    clickLeft = 0;
    setZoom(false);
  }

  function reset() {
    for (const state of states) {
      state.ammo = state.type.magazine ?? 0;
      state.cooldown = 0;
    }
    current = states[0];
    reloadLeft = drawLeft = swingLeft = flashLeft = recoil = 0;
    stopHandling();
    releaseTrigger();
    for (const mark of marks) scene.remove(mark);
    marks.length = 0;
    animate();
    report();
  }

  return {
    update,
    reset,
    releaseTrigger,
    silence: () => stopHandling(),
    // Для кнопок на экране телефона
    setTrigger,
    reload: startReload,
    toggleScope() { zoomHeld = !zoomHeld; },
    selectSlot(index) {
      if (states[index] !== current) zoomHeld = false;
      select(states[index]);
    },
    setArena(arena) {
      surfaces = arena.surfaces;
      reset();
      holder.visible = false; // в меню оружия не видно
    },
  };
}

// Вспышка: плоская звезда у среза ствола
function createFlash() {
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({
    map: createFlashTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  }));
  flash.renderOrder = 10;
  flash.visible = false;
  return flash;
}

function createFlashTexture() {
  return drawCanvas(128, 128, (g, s) => {
    const c = s / 2;
    const gradient = g.createRadialGradient(c, c, 0, c, c, c);
    gradient.addColorStop(0, '#ffffff');
    gradient.addColorStop(0.3, '#ffd27a');
    gradient.addColorStop(1, 'rgba(255, 110, 20, 0)');
    g.fillStyle = gradient;
    g.beginPath();
    for (let i = 0; i < 12; i++) {
      const radius = i % 2 ? c * 0.3 : c * (i % 4 ? 0.7 : 1);
      const angle = i / 12 * Math.PI * 2;
      g.lineTo(c + Math.cos(angle) * radius, c + Math.sin(angle) * radius);
    }
    g.fill();
  });
}

function createMarkTexture() {
  return drawCanvas(64, 64, (g, s) => {
    const c = s / 2;
    const gradient = g.createRadialGradient(c, c, 0, c, c, c);
    gradient.addColorStop(0, 'rgba(4, 5, 6, 1)');
    gradient.addColorStop(0.32, 'rgba(8, 9, 10, 0.95)');
    gradient.addColorStop(0.42, 'rgba(60, 50, 42, 0.7)');
    gradient.addColorStop(1, 'rgba(20, 16, 12, 0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, s, s);
  });
}
