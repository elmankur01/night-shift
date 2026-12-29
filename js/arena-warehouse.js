// Арена: ночной склад. Пол, стены, ящики, стеллажи, свет и границы для столкновений.
// Единица длины — метр. Все препятствия стоят ровно по осям, поэтому их границы — Box3.
import * as THREE from 'three';
import {
  corrugatedTexture, crateTexture, createBuilder, createRandom, drawTexture, repeated,
} from './arena-kit.js';

const WIDTH = 40;  // вдоль X
const DEPTH = 30;  // вдоль Z
const HEIGHT = 8;
const WALL = 0.5;

// ---------- Текстуры, нарисованные кодом ----------

function concreteTexture(random) {
  return drawTexture(512, (g, s) => {
    g.fillStyle = '#6d7073';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 9000; i++) {
      const v = random() < 0.5 ? 0 : 255;
      g.fillStyle = `rgba(${v}, ${v}, ${v}, ${random() * 0.09})`;
      const d = 1 + random() * 3;
      g.fillRect(random() * s, random() * s, d, d);
    }
    g.strokeStyle = 'rgba(20, 22, 25, 0.7)'; // швы плит
    g.lineWidth = 4;
    g.strokeRect(0, 0, s, s);
  });
}

function hazardTexture() {
  return drawTexture(128, (g, s) => {
    g.fillStyle = '#c9940f';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#17191b';
    for (const x of [-s, 0, s]) {
      g.beginPath();
      g.moveTo(x, s);
      g.lineTo(x + s, 0);
      g.lineTo(x + s * 1.5, 0);
      g.lineTo(x + s * 0.5, s);
      g.fill();
    }
  });
}

// ---------- Сборка арены ----------

export function createWarehouse() {
  const random = createRandom(7);
  const { group, colliders, surfaces, addBox, addCollider } = createBuilder();

  const steel = new THREE.MeshStandardMaterial({ color: '#39424a', roughness: 0.55, metalness: 0.5 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: '#2b333b', roughness: 0.7, metalness: 0.4 });
  const orangeSteel = new THREE.MeshStandardMaterial({ color: '#b4501c', roughness: 0.6, metalness: 0.25 });
  const hazard = hazardTexture();

  buildShell();
  buildRacks();
  buildContainers();
  buildCrates();
  const lamps = buildLights();

  function buildShell() {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(WIDTH, DEPTH),
      new THREE.MeshStandardMaterial({
        map: repeated(concreteTexture(random), WIDTH / 5, DEPTH / 5),
        roughness: 0.72,
        metalness: 0.05,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);
    surfaces.push(floor);

    // Жёлтая разметка проездов
    const paint = new THREE.MeshStandardMaterial({ color: '#b98a1a', roughness: 0.85 });
    for (const z of [-10.4, 10.4]) addBox(0, 0, z, 32, 0.012, 0.14, paint, { cast: false });
    for (const x of [-16, 16]) addBox(x, 0, 0, 0.14, 0.012, 20.8, paint, { cast: false });

    // Стены
    const metal = corrugatedTexture('#59656f', '#35404a');
    const wallMaterial = (length) => new THREE.MeshStandardMaterial({
      map: repeated(metal, length * 1.6, 1), roughness: 0.75, metalness: 0.2,
    });
    const long = wallMaterial(WIDTH);
    const short = wallMaterial(DEPTH);
    for (const side of [-1, 1]) {
      addBox(0, 0, side * (DEPTH + WALL) / 2, WIDTH + WALL * 2, HEIGHT, WALL, long, { solid: true, cast: false });
      addBox(side * (WIDTH + WALL) / 2, 0, 0, WALL, HEIGHT, DEPTH, short, { solid: true, cast: false });
      // Бетонный цоколь
      addBox(0, 0, side * (DEPTH / 2 - 0.04), WIDTH, 0.9, 0.08, darkSteel, { cast: false });
      addBox(side * (WIDTH / 2 - 0.04), 0, 0, 0.08, 0.9, DEPTH, darkSteel, { cast: false });
    }

    // Потолок и фермы
    addBox(0, HEIGHT, 0, WIDTH, 0.3, DEPTH, darkSteel, { solid: true, cast: false });
    for (let x = -16; x <= 16; x += 8) {
      addBox(x, HEIGHT - 0.5, 0, 0.25, 0.5, DEPTH, steel, { solid: true, cast: false });
      for (const side of [-1, 1]) {
        addBox(x, 0, side * (DEPTH / 2 - 0.2), 0.35, HEIGHT, 0.4, steel, { solid: true, cast: false });
      }
    }

    // Окна под потолком, за ними лунная ночь
    const moonGlass = new THREE.MeshBasicMaterial({ color: '#3c5f8f' });
    for (let x = -12; x <= 12; x += 8) {
      addBox(x, 5.3, -DEPTH / 2 + 0.03, 4.6, 1.3, 0.06, moonGlass, { cast: false });
      for (const dx of [-2.3, -1.15, 0, 1.15, 2.3]) {
        addBox(x + dx, 5.25, -DEPTH / 2 + 0.07, 0.08, 1.4, 0.1, darkSteel, { cast: false });
      }
    }

    // Ворота в торцах
    const gateMetal = corrugatedTexture('#7b8076', '#4c5149');
    gateMetal.rotation = Math.PI / 2;
    const gate = new THREE.MeshStandardMaterial({
      map: repeated(gateMetal, 1, 14), roughness: 0.65, metalness: 0.3,
    });
    const frameSide = new THREE.MeshStandardMaterial({ map: repeated(hazard, 1, 9), roughness: 0.8 });
    const frameTop = new THREE.MeshStandardMaterial({ map: repeated(hazard, 12, 1), roughness: 0.8 });
    for (const side of [-1, 1]) {
      const x = side * (WIDTH / 2 - 0.08);
      addBox(x, 0, 0, 0.1, 4.4, 5.4, gate, { cast: false });
      addBox(x, 0, -2.9, 0.18, 4.4, 0.4, frameSide, { cast: false });
      addBox(x, 0, 2.9, 0.18, 4.4, 0.4, frameSide, { cast: false });
      addBox(x, 4.4, 0, 0.18, 0.4, 6.2, frameTop, { cast: false });
    }
  }

  function crateMaterials() {
    return [
      [{ h: 31, s: 38, l: 42 }, 'СКЛАД 7'],
      [{ h: 27, s: 34, l: 34 }, 'ВЕРХ ↑'],
      [{ h: 38, s: 30, l: 47 }, 'А-113'],
    ].map(([wood, label]) => new THREE.MeshStandardMaterial({
      map: crateTexture(random, wood, label), roughness: 0.85,
    }));
  }

  function buildCrates() {
    const materials = crateMaterials();
    const crate = (x, y, z, size) => addBox(
      x, y, z, size, size, size,
      materials[Math.floor(random() * materials.length)], { solid: true },
    );

    // [x, z, размер, сколько ящиков в стопке]
    const stacks = [
      [-3.2, -2.4, 1.6, 2], [-1.5, -2.4, 1.6, 1], [-3.2, -0.7, 1.6, 1],
      [3.4, 2.8, 1.6, 2], [3.4, 1.1, 1.6, 1], [5.1, 2.8, 1.6, 1],
      [-7.5, 5.6, 1.4, 2], [-6.0, 5.6, 1.4, 1],
      [8.6, -1.2, 1.4, 1], [8.6, -2.7, 1.4, 2],
      [-13.4, 1.0, 1.6, 2], [-13.4, 2.7, 1.6, 1],
      [13.2, 5.6, 1.6, 1], [14.9, 5.6, 1.6, 2],
      [0.2, 7.4, 1.2, 1], [1.5, 7.4, 1.2, 1],
      [-0.4, -7.6, 1.4, 2], [1.1, -7.6, 1.4, 1],
      [17.6, -6.5, 1.6, 2], [-17.8, 9.4, 1.6, 2], [-17.8, 7.7, 1.6, 1],
    ];
    for (const [x, z, size, count] of stacks) {
      for (let i = 0; i < count; i++) crate(x, i * size, z, size);
    }

    // Низкие поддоны с бочками
    const barrel = new THREE.CylinderGeometry(0.32, 0.32, 0.95, 20);
    const barrelPaint = new THREE.MeshStandardMaterial({ color: '#28606b', roughness: 0.5, metalness: 0.35 });
    const pallet = new THREE.MeshStandardMaterial({ color: '#7a5b38', roughness: 0.9 });
    for (const [px, pz] of [[6.5, 8.4], [-10.8, -4.8]]) {
      addBox(px, 0, pz, 1.5, 0.15, 1.5, pallet);
      addCollider(px, 0, pz, 1.5, 1.1, 1.5);
      for (const dx of [-0.36, 0.36]) {
        for (const dz of [-0.36, 0.36]) {
          const mesh = new THREE.Mesh(barrel, barrelPaint);
          mesh.position.set(px + dx, 0.15 + 0.475, pz + dz);
          mesh.castShadow = mesh.receiveShadow = true;
          group.add(mesh);
          surfaces.push(mesh);
        }
      }
    }
  }

  function buildRacks() {
    const cardboard = ['#8f6b43', '#a37d50', '#77583a'].map(
      (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95 }),
    );
    const LENGTH = 6;
    for (const side of [-1, 1]) {
      const z = side * 13.4;
      for (const x of [-12, -4, 4, 12]) {
        if (side === 1 && x === 4) continue; // просвет у места появления игрока
        for (const dx of [-LENGTH / 2, 0, LENGTH / 2]) {
          for (const dz of [-0.55, 0.55]) addBox(x + dx, 0, z + dz, 0.12, 4, 0.12, steel);
        }
        for (const y of [0.2, 1.6, 3.0]) {
          addBox(x, y, z, LENGTH + 0.1, 0.12, 1.25, orangeSteel);
          for (let dx = -2.4; dx <= 2.5; dx += 1.2) {
            if (random() < 0.25) continue;
            const h = 0.5 + random() * 0.5;
            addBox(x + dx, y + 0.12, z, 0.7 + random() * 0.35, h, 0.75 + random() * 0.3,
              cardboard[Math.floor(random() * cardboard.length)]);
          }
        }
        addCollider(x, 0, z, LENGTH + 0.12, 4.1, 1.25);
      }
    }
  }

  function buildContainers() {
    const add = (x, z, light, dark) => {
      const map = corrugatedTexture(light, dark);
      const material = (repeat) => new THREE.MeshStandardMaterial({
        map: repeated(map, repeat, 1), roughness: 0.6, metalness: 0.3,
      });
      const side = material(18);
      const end = material(7);
      addBox(x, 0, z, 6, 2.6, 2.4, [end, end, darkSteel, darkSteel, side, side], { solid: true });
      for (const dx of [-3, 3]) { // угловые стойки
        for (const dz of [-1.2, 1.2]) addBox(x + dx, 0, z + dz, 0.16, 2.66, 0.16, darkSteel);
      }
    };
    add(-9.5, -8.2, '#2f6d8c', '#1c4a63');
    add(10.5, -7.8, '#a34a2b', '#6d2d18');
  }

  function buildLights() {
    // Слабый холодный свет ночи, чтобы тени не были чёрными
    group.add(new THREE.HemisphereLight('#7f9cc9', '#5a5148', 2.4));

    const shade = new THREE.ConeGeometry(0.55, 0.4, 24, 1, true);
    const shadeMaterial = new THREE.MeshStandardMaterial({
      color: '#2d3a33', roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide,
    });
    const bulb = new THREE.SphereGeometry(0.17, 16, 12);
    const list = [];

    for (const [x, z] of [[-10, -4.5], [10, -4.5], [-10, 5.5], [10, 5.5], [0, 0.5]]) {
      const light = new THREE.SpotLight('#ffc88a', 230, 28, 1.2, 0.7, 1.7);
      light.position.set(x, 6.3, z);
      light.target.position.set(x, 0, z);
      light.castShadow = true;
      light.shadow.mapSize.set(1024, 1024);
      light.shadow.camera.near = 0.5;
      light.shadow.bias = -0.0004;
      light.shadow.normalBias = 0.03;
      group.add(light, light.target);

      const cone = new THREE.Mesh(shade, shadeMaterial);
      cone.position.set(x, 6.65, z);
      const glow = new THREE.Mesh(bulb, new THREE.MeshBasicMaterial({ color: '#ffe2b0' }));
      glow.position.set(x, 6.5, z);
      group.add(cone, glow);
      surfaces.push(cone);
      addBox(x, 6.8, z, 0.04, HEIGHT - 6.8, 0.04, darkSteel, { cast: false });
      list.push({ light, glow, base: light.intensity });
    }

    // Аварийные лампы над воротами
    for (const side of [-1, 1]) {
      const x = side * (WIDTH / 2 - 0.3);
      const red = new THREE.PointLight('#ff3b22', 14, 10, 1.8);
      red.position.set(x - side * 0.4, 5.2, 0);
      group.add(red);
      addBox(x, 5.05, 0, 0.2, 0.25, 0.5, new THREE.MeshBasicMaterial({ color: '#ff5136' }), { cast: false });
    }
    return list;
  }

  // Одна из ламп изредка слегка притухает: плавно, без резких вспышек.
  const tiredLamp = lamps[1];
  const bulbColor = new THREE.Color('#ffe2b0');
  let time = 0;

  function update(dt) {
    time += dt;
    const dip = Math.max(0, Math.sin(time * 0.9) * Math.sin(time * 2.3) - 0.45);
    const level = 1 - dip * 0.8;
    tiredLamp.light.intensity = tiredLamp.base * level;
    tiredLamp.glow.material.color.copy(bulbColor).multiplyScalar(level);
  }

  return {
    group,
    background: new THREE.Color('#05080d'),
    fog: new THREE.Fog('#070b12', 18, 60),
    orbit: { x: 15, y: 4.9, z: 10.5, lookY: 1.2 }, // облёт на стартовом экране
    colliders,
    surfaces,
    update,
    spawn: new THREE.Vector3(4, 0, 12.5), // место появления игрока
    echo: { time: 1.3, dull: 0.75, level: 0.5, slaps: [] }, // эхо выстрелов: гулкий зал
    size: { width: WIDTH, depth: DEPTH, height: HEIGHT },
  };
}
