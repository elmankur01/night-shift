// Роботы: движение к игроку, прицеливание, выстрелы и поломка.
import * as THREE from 'three';
import { createNavigation, segmentHitsBox } from './navigation.js';
import { createRobotModelFactory, GUN_HEIGHT, MUZZLE_DISTANCE } from './robot-model.js';
import { createSparks } from './sparks.js';

const HEALTH = 3;
const RADIUS = 0.4;
const HEIGHT = 1.75;
const SPEED = 2.6;           // метры в секунду
const TURN_SPEED = 8;
const KEEP_DISTANCE = 7;     // ближе не подходит, если уже видит игрока
const PERSONAL_SPACE = 1.1;  // расстояние между роботами

const SIGHT_RANGE = 30;
const CHARGE_TIME = 0.5;     // светится перед выстрелом
const FIRST_SHOT_DELAY = 0.8;
const SHOT_PAUSE_MIN = 2;
const SHOT_PAUSE_MAX = 3.5;
const BOLT_SPEED = 18;
const BOLT_DAMAGE = 10;
const BOLT_RADIUS = 0.08;

const SPAWN_MIN_DISTANCE = 10; // от игрока
const DEBRIS_TIME = 1.3;
const CRUMBLE_TIME = 0.4;    // за столько до конца обломки рассыпаются
const HIT_FLASH_TIME = 0.1;
const HEAD_HEIGHT = 1.66;
const BODY_CENTER = 1.15;
const AIM_SPEED = 9;         // как быстро поднимает и опускает автомат
const KICK_RETURN = 10;
const MAX_AIM_PITCH = 1;     // радиан вверх и вниз

const CALM = new THREE.Color('#9fdcff');
const BODY_LIGHT = new THREE.Color('#59636c'); // слабая подсветка: робот не теряется в темноте
const ANGRY = new THREE.Color('#ff3a1e');
const WHITE = new THREE.Color('#ffffff');

export function createRobots({ scene, player, sounds, onKill, onPlayerHit }) {
  let arena = null;
  let navigation = null;
  const navigations = new Map(); // карта проходов каждой арены считается один раз

  function setArena(next) {
    clear();
    arena = next;
    if (!navigations.has(arena)) {
      navigations.set(arena, createNavigation({
        colliders: arena.colliders, size: arena.size, radius: RADIUS, height: HEIGHT,
      }));
    }
    navigation = navigations.get(arena);
  }

  const createModel = createRobotModelFactory();
  const sparks = createSparks(scene);

  const robots = [];   // живые
  const wrecks = [];   // рассыпающиеся на детали
  const idle = [];     // готовые модели для повторного использования
  const bolts = [];
  const meshes = [];   // меши живых роботов: в них попадает луч оружия
  const owners = new Map();

  // Роботы заряжаются по очереди: между началом двух зарядов проходит attackGap секунд.
  let attackGap = 1;
  let attackIn = 0;
  let pauseScale = 1; // с каждой волной паузы между выстрелами робота короче

  const boltGeometry = new THREE.SphereGeometry(BOLT_RADIUS, 12, 8);
  boltGeometry.scale(1, 1, 4);
  const boltMaterial = new THREE.MeshBasicMaterial({ color: '#ff6a3c' });

  const eye = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const nextPosition = new THREE.Vector3();
  const burstPoint = new THREE.Vector3();

  function refreshMeshes() {
    meshes.length = 0;
    for (const robot of robots) meshes.push(...robot.parts);
  }

  // ---------- Появление ----------

  function spawn() {
    navigation.setGoal(player.position.x, player.position.z);
    let fallback = null;
    let place = null;
    for (let i = 0; i < 40 && !place; i++) {
      const point = navigation.randomPoint();
      if (!point) continue;
      if (Math.hypot(point.x - player.position.x, point.z - player.position.z) < SPAWN_MIN_DISTANCE) continue;
      if (robots.some((r) => Math.hypot(point.x - r.position.x, point.z - r.position.z) < PERSONAL_SPACE)) continue;
      // Лучше появиться там, где игрок не видит
      if (findAim(point)) fallback ??= point;
      else place = point;
    }
    place ??= fallback;
    if (!place) return false; // места нет, правила попробуют ещё раз в следующем кадре

    const robot = idle.pop() ?? createRobot();
    robot.position.set(place.x, 0, place.z);
    robot.heading = Math.atan2(player.position.x - place.x, player.position.z - place.z);
    robot.health = HEALTH;
    robot.charge = 0;
    robot.shotDelay = FIRST_SHOT_DELAY + Math.random();
    robot.hitFlash = robot.walk = robot.aim = robot.pitch = robot.kick = 0;
    robot.walkPhase = Math.random() * 6;
    robot.restore();
    show(robot);
    scene.add(robot.group);
    robots.push(robot);
    refreshMeshes();
    return true;
  }

  function createRobot() {
    const robot = createModel();
    robot.position = robot.group.position;
    for (const mesh of robot.parts) owners.set(mesh, robot);
    return robot;
  }

  // ---------- Зрение ----------

  function firstWall(from, to) {
    let nearest = Infinity;
    for (const box of arena.colliders) nearest = Math.min(nearest, segmentHitsBox(from, to, box));
    return nearest;
  }

  // Точка игрока, которую видно с места робота: грудь или голова. Иначе null.
  function findAim(place) {
    eye.set(place.x, GUN_HEIGHT, place.z);
    for (const height of [1.1, 1.55]) {
      aim.copy(player.position);
      aim.y += height;
      if (eye.distanceTo(aim) <= SIGHT_RANGE && firstWall(eye, aim) === Infinity) return aim;
    }
    return null;
  }

  // ---------- Движение ----------

  function move(robot, dx, dz) {
    for (const [axis, distance] of [['x', dx], ['z', dz]]) {
      if (!distance) continue;
      const p = robot.position;
      p[axis] += distance;
      for (const box of navigation.boxes) {
        if (p.x + RADIUS <= box.min.x || p.x - RADIUS >= box.max.x
          || p.z + RADIUS <= box.min.z || p.z - RADIUS >= box.max.z) continue;
        p[axis] = distance > 0 ? box.min[axis] - RADIUS - 0.001 : box.max[axis] + RADIUS + 0.001;
      }
    }
  }

  // Роботы расходятся друг с другом и не заходят внутрь игрока.
  function separate(robot, dt) {
    let x = 0;
    let z = 0;
    const push = (other, space) => {
      const dx = robot.position.x - other.x;
      const dz = robot.position.z - other.z;
      const d = Math.hypot(dx, dz);
      if (d >= space) return;
      const force = (space - d) / space;
      const angle = d > 0.001 ? Math.atan2(dx, dz) : Math.random() * Math.PI * 2;
      x += Math.sin(angle) * force;
      z += Math.cos(angle) * force;
    };
    for (const other of robots) if (other !== robot) push(other.position, PERSONAL_SPACE);
    if (player.position.y < HEIGHT) push(player.position, 1);
    move(robot, x * 5 * dt, z * 5 * dt);
  }

  function updateRobot(robot, dt) {
    const target = findAim(robot.position);
    const targetPitch = target ? Math.atan2(target.y - GUN_HEIGHT,
      Math.hypot(target.x - robot.position.x, target.z - robot.position.z)) : 0;
    const toPlayerX = player.position.x - robot.position.x;
    const toPlayerZ = player.position.z - robot.position.z;
    let lookX = toPlayerX;
    let lookZ = toPlayerZ;
    let walking = false;

    robot.ready = false;
    if (robot.charge > 0) {
      robot.charge -= dt;
      if (robot.charge <= 0) {
        robot.charge = 0;
        // Игрок успел спрятаться — выстрела нет
        if (target) shoot(robot, target);
        robot.shotDelay = pauseScale * (SHOT_PAUSE_MIN + Math.random() * (SHOT_PAUSE_MAX - SHOT_PAUSE_MIN));
      }
    } else {
      if (target) {
        robot.shotDelay -= dt;
        robot.ready = robot.shotDelay <= 0;
      }
      if (!target || Math.hypot(toPlayerX, toPlayerZ) > KEEP_DISTANCE) {
        const point = navigation.nextPoint(robot.position.x, robot.position.z);
        const dx = point.x - robot.position.x;
        const dz = point.z - robot.position.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.05) {
          const step = Math.min(SPEED * dt, d) / d;
          move(robot, dx * step, dz * step);
          walking = true;
          if (!target) {
            lookX = dx;
            lookZ = dz;
          }
        }
      }
    }
    separate(robot, dt);

    const turn = Math.atan2(lookX, lookZ) - robot.heading;
    const shortest = Math.atan2(Math.sin(turn), Math.cos(turn));
    robot.heading += shortest * (1 - Math.exp(-TURN_SPEED * dt));
    robot.hitFlash = Math.max(robot.hitFlash - dt, 0);
    robot.walkPhase += dt * 9 * robot.walk;
    // Видит игрока — поднимает автомат и наклоняет ствол к нему
    const blend = 1 - Math.exp(-AIM_SPEED * dt);
    robot.walk += (Number(walking) - robot.walk) * blend;
    robot.aim += (Number(Boolean(target)) - robot.aim) * blend;
    robot.pitch += (THREE.MathUtils.clamp(targetPitch, -MAX_AIM_PITCH, MAX_AIM_PITCH) - robot.pitch) * blend;
    robot.kick *= Math.exp(-KICK_RETURN * dt);
    show(robot);
  }

  // Следующим стреляет тот, кто дольше всех ждёт.
  function startNextCharge(dt) {
    attackIn = Math.max(attackIn - dt, 0);
    if (attackIn > 0) return;
    let next = null;
    for (const robot of robots) {
      if (robot.ready && (!next || robot.shotDelay < next.shotDelay)) next = robot;
    }
    if (!next) return;
    next.charge = CHARGE_TIME;
    next.stopChargeSound = sounds.play('robotCharge', next.position);
    attackIn = attackGap;
  }

  function show(robot) {
    robot.group.rotation.y = robot.heading;
    robot.pose({ phase: robot.walkPhase, walk: robot.walk, aim: robot.aim, pitch: robot.pitch, kick: robot.kick });

    const heat = robot.charge > 0 ? 1 - robot.charge / CHARGE_TIME : 0;
    const charging = robot.charge > 0;
    robot.glow.emissive.copy(charging ? ANGRY : CALM);
    robot.glow.emissiveIntensity = charging ? 2 + heat * 3 : 1.2;
    robot.shell.emissive.copy(robot.hitFlash > 0 ? WHITE : charging ? ANGRY : BODY_LIGHT);
    robot.shell.emissiveIntensity = robot.hitFlash > 0 ? 0.6 : charging ? 0.08 + heat * 0.22 : 0.12;
    robot.halo.visible = charging;
    robot.halo.scale.setScalar(0.35 + heat * 0.75);
    robot.group.updateMatrixWorld(true); // луч оружия должен видеть позу этого кадра
  }

  // ---------- Выстрелы роботов ----------

  function shoot(robot, target) {
    const mesh = new THREE.Mesh(boltGeometry, boltMaterial);
    mesh.position.set(robot.position.x, GUN_HEIGHT, robot.position.z);
    const path = target.clone().sub(mesh.position);
    const velocity = path.clone().setLength(BOLT_SPEED);
    // Снаряд вылетает из ствола. До цели преград нет, но сквозь игрока вплотную не перескакиваем.
    mesh.position.addScaledVector(path.normalize(), Math.min(MUZZLE_DISTANCE, target.distanceTo(mesh.position) / 2));
    mesh.lookAt(target);
    robot.kick = 1;
    scene.add(mesh);
    bolts.push({ mesh, velocity });
    sounds.play('robotShot', robot.position);
  }

  function updateBolts(dt) {
    const body = player.bounds();
    for (let i = bolts.length - 1; i >= 0; i--) {
      const { mesh, velocity } = bolts[i];
      nextPosition.copy(mesh.position).addScaledVector(velocity, dt);
      const wall = firstWall(mesh.position, nextPosition);
      const hit = segmentHitsBox(mesh.position, nextPosition, body, BOLT_RADIUS);
      const floor = nextPosition.y <= 0;
      if (wall === Infinity && hit === Infinity && !floor) {
        mesh.position.copy(nextPosition);
        continue;
      }
      scene.remove(mesh);
      bolts.splice(i, 1);
      if (hit < wall) onPlayerHit(BOLT_DAMAGE, { x: -velocity.x, z: -velocity.z }); // куда смотреть, чтобы увидеть стрелка
    }
  }

  // ---------- Попадания и обломки ----------

  function hit(robot, damage, headshot = false) {
    if (robot.health <= 0) return;
    robot.health = Math.max(robot.health - damage, 0);
    if (robot.health < 0.01) robot.health = 0; // дробь складывается из десятых долей
    robot.hitFlash = HIT_FLASH_TIME;
    if (robot.health > 0) {
      sounds.play('robotHit', robot.position);
      return;
    }
    sounds.play('robotBreak', robot.position);
    robots.splice(robots.indexOf(robot), 1);
    refreshMeshes();
    breakApart(robot);
    burstPoint.copy(robot.position);
    burstPoint.y = headshot ? HEAD_HEIGHT : BODY_CENTER;
    sparks.explode(burstPoint, headshot);
    onKill();
  }

  function breakApart(robot) {
    robot.stopChargeSound?.();
    robot.charge = 0;
    robot.hitFlash = 0;
    show(robot);
    robot.detach();
    robot.wreckTime = 0;
    robot.crumbled = false;
    robot.pieces = robot.parts.map((mesh) => ({
      mesh,
      velocity: new THREE.Vector3((Math.random() - 0.5) * 4, 1.5 + Math.random() * 3, (Math.random() - 0.5) * 4),
      spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(12),
    }));
    wrecks.push(robot);
  }

  function updateWrecks(dt) {
    for (let i = wrecks.length - 1; i >= 0; i--) {
      const robot = wrecks[i];
      robot.wreckTime += dt;
      if (robot.wreckTime >= DEBRIS_TIME) {
        retire(robot);
        wrecks.splice(i, 1);
        continue;
      }
      const fade = Math.min((DEBRIS_TIME - robot.wreckTime) / CRUMBLE_TIME, 1);
      if (fade < 1 && !robot.crumbled) {
        robot.crumbled = true;
        for (const { mesh } of robot.pieces) sparks.crumble(mesh.getWorldPosition(burstPoint));
      }
      for (const { mesh, velocity, spin } of robot.pieces) {
        velocity.y -= 14 * dt;
        mesh.position.addScaledVector(velocity, dt);
        if (mesh.position.y < 0.08) { // деталь легла на пол
          mesh.position.y = 0.08;
          velocity.set(velocity.x * 0.5, Math.abs(velocity.y) * 0.25, velocity.z * 0.5);
          spin.multiplyScalar(0.5);
        }
        mesh.rotation.x += spin.x * dt;
        mesh.rotation.y += spin.y * dt;
        mesh.rotation.z += spin.z * dt;
        mesh.scale.setScalar(Math.max(fade, 0.001));
      }
    }
  }

  function retire(robot) {
    scene.remove(robot.group);
    idle.push(robot);
  }

  function clear() {
    for (const robot of [...robots, ...wrecks]) retire(robot);
    for (const { mesh } of bolts) scene.remove(mesh);
    robots.length = wrecks.length = bolts.length = 0;
    sparks.clear();
    attackIn = 0;
    refreshMeshes();
  }

  function update(dt) {
    navigation.setGoal(player.position.x, player.position.z);
    for (const robot of robots) updateRobot(robot, dt);
    startNextCharge(dt);
    updateBolts(dt);
    updateWrecks(dt);
    sparks.update(dt);
  }

  return {
    meshes,
    ownerOf: (mesh) => owners.get(mesh),
    isHead: (mesh) => mesh.userData.isHead,
    hit,
    spawn,
    update,
    clear,
    setArena,
    setPace({ gap, pause }) {
      attackGap = gap;
      pauseScale = pause;
    },
    list: robots,
    get count() { return robots.length; },
  };
}
