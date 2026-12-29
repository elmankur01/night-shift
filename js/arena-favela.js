// Арена: фавела на холме, предвечернее солнце. Цветные дома, узкие переулки,
// площадка для мини-футбола, лестница и холм с сотнями домов вокруг.
import * as THREE from 'three';
import { corrugatedTexture, crateTexture, createBuilder, createRandom, drawTexture, repeated } from './arena-kit.js';

const WIDTH = 44;  // вдоль X
const DEPTH = 32;  // вдоль Z
const SKY_WALL = 30; // невидимая высота внешних границ: с крыши за карту не выпрыгнуть
const FLOOR_HEIGHT = 3; // вместе с плитой; с ящика 1,6 м на крышу можно запрыгнуть

const PAINTS = ['#3a8fc0', '#e8ad36', '#d2604f', '#58a873', '#dd8fa8', '#eadfc4', '#2a9d98', '#8f79b8'];
const STAIRS = { x: 1, width: 4 };

// ---------- Текстуры ----------

function plasterTexture(random) {
  return drawTexture(256, (g, s) => {
    g.fillStyle = '#f4f1ec';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(${random() < 0.6 ? '60, 50, 40' : '255, 255, 255'}, ${random() * 0.1})`;
      g.fillRect(random() * s, random() * s, 1 + random() * 4, 1 + random() * 3);
    }
    for (let i = 0; i < 9; i++) { // потёки
      g.fillStyle = `rgba(70, 55, 40, ${0.03 + random() * 0.06})`;
      g.fillRect(random() * s, random() * s * 0.4, 3 + random() * 9, s);
    }
  });
}

function brickTexture(random) {
  return drawTexture(256, (g, s) => {
    g.fillStyle = '#a79a8b';
    g.fillRect(0, 0, s, s);
    const rows = 8;
    const h = s / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = -1; c < 4; c++) {
        g.fillStyle = `hsl(${15 + random() * 7} ${50 + random() * 10}% ${46 + random() * 10}%)`;
        const x = (c + (r % 2) / 2) * (s / 4);
        g.fillRect(x + 3, r * h + 3, s / 4 - 6, h - 6);
        g.fillStyle = 'rgba(60, 20, 8, 0.22)'; // рёбра пустотелого кирпича
        for (let k = 1; k < 4; k++) g.fillRect(x + 3, r * h + (h * k) / 4, s / 4 - 6, 2);
      }
    }
  });
}

function groundTexture(random) {
  return drawTexture(512, (g, s) => {
    g.fillStyle = '#a3947f';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 8000; i++) {
      g.fillStyle = `rgba(${random() < 0.5 ? '50, 40, 30' : '235, 220, 195'}, ${random() * 0.13})`;
      const d = 1 + random() * 4;
      g.fillRect(random() * s, random() * s, d, d);
    }
    g.strokeStyle = 'rgba(60, 48, 36, 0.45)'; // трещины и швы бетона
    g.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      let x = random() * s;
      let y = random() * s;
      g.moveTo(x, y);
      for (let k = 0; k < 6; k++) g.lineTo(x += (random() - 0.5) * 90, y += (random() - 0.5) * 90);
      g.stroke();
    }
    g.strokeRect(0, 0, s, s);
  });
}

function windowTexture(frame, glass) {
  return drawTexture(128, (g, s) => {
    g.fillStyle = frame;
    g.fillRect(0, 0, s, s);
    g.fillStyle = glass;
    g.fillRect(14, 14, s - 28, s - 28);
    g.fillStyle = 'rgba(255, 255, 255, 0.16)';
    g.beginPath();
    g.moveTo(14, s * 0.6);
    g.lineTo(s * 0.6, 14);
    g.lineTo(s * 0.8, 14);
    g.lineTo(14, s * 0.8);
    g.fill();
    g.fillStyle = frame;
    g.fillRect(s / 2 - 4, 14, 8, s - 28);
    g.fillRect(14, s / 2 - 4, s - 28, 8);
  });
}

function doorTexture(color) {
  return drawTexture(128, (g, s) => {
    g.fillStyle = color;
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    g.lineWidth = 5;
    g.strokeRect(3, 3, s - 6, s - 6);
    g.strokeRect(24, 14, s - 48, s * 0.36);
    g.strokeRect(24, s * 0.52, s - 48, s * 0.38);
    g.fillStyle = '#e9d9a8';
    g.fillRect(s - 20, s * 0.47, 9, 7);
  });
}

// Роспись: солнце над холмами и волны
function muralTexture() {
  return drawTexture(512, (g, s) => {
    g.fillStyle = '#f3b63f';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#e2563f';
    g.beginPath();
    g.arc(s * 0.5, s * 0.44, s * 0.2, 0, Math.PI * 2);
    g.fill();
    const hills = [['#2c8f6a', 0.5, 0.17, 0], ['#1f6f63', 0.6, 0.13, 2.1]];
    for (const [color, base, amplitude, phase] of hills) {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, s);
      for (let x = 0; x <= s; x += 8) g.lineTo(x, s * (base - amplitude * Math.sin(x / s * 7 + phase)));
      g.lineTo(s, s);
      g.fill();
    }
    ['#f7f2e6', '#22303c', '#f7f2e6', '#22303c'].forEach((color, i) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(0, s);
      for (let x = 0; x <= s; x += 8) {
        g.lineTo(x, s * (0.74 + i * 0.065) + Math.sin(x / s * Math.PI * 6) * 16);
      }
      g.lineTo(s, s);
      g.fill();
    });
  });
}

function pitchTexture() {
  return drawTexture(1024, (g, s) => {
    g.fillStyle = '#3f8a68';
    g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(255, 255, 255, 0.05)';
    for (let i = 0; i < 8; i += 2) g.fillRect((i * s) / 8, 0, s / 8, s);
    g.strokeStyle = 'rgba(244, 240, 225, 0.85)';
    g.lineWidth = 9;
    g.strokeRect(22, 30, s - 44, s - 60);
    g.beginPath();
    g.moveTo(s / 2, 30);
    g.lineTo(s / 2, s - 30);
    g.stroke();
    g.beginPath(); // текстура растянута вдвое сильнее по длине площадки
    g.ellipse(s / 2, s / 2, 110, 165, 0, 0, Math.PI * 2);
    g.stroke();
    for (const x of [22, s - 142]) g.strokeRect(x, s * 0.28, 120, s * 0.44);
  });
}

function skyTexture() {
  return drawTexture(256, (g, s) => {
    const gradient = g.createLinearGradient(0, 0, 0, s);
    gradient.addColorStop(0, '#2f74b8');
    gradient.addColorStop(0.3, '#7fb4dc');
    gradient.addColorStop(0.46, '#f0d3a4');
    gradient.addColorStop(0.55, '#f3b981');
    gradient.addColorStop(1, '#c99a72');
    g.fillStyle = gradient;
    g.fillRect(0, 0, s, s);
  });
}

// ---------- Сборка арены ----------

export function createFavela() {
  const random = createRandom(21);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const { group, colliders, surfaces, addBox, addCollider } = createBuilder();
  const swaying = []; // бельё и воздушные змеи
  const wireMaterial = new THREE.MeshBasicMaterial({ color: '#1f2226' });

  const standard = (options) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...options });
  const plaster = plasterTexture(random);
  const painted = PAINTS.map((color) => standard({ map: plaster, color }));
  const brick = standard({ map: brickTexture(random) });
  const concrete = standard({ map: plaster, color: '#a8a39b' });
  const wood = standard({ color: '#7a5636' });
  const metal = standard({ color: '#5d666c', roughness: 0.6, metalness: 0.3 });
  const tankPlastic = standard({ color: '#2f6fc4', roughness: 0.5 });
  const windows = [
    windowTexture('#f1ece0', '#26343f'), windowTexture('#3f6f8c', '#1f2a33'), windowTexture('#7b4a2b', '#ffcf7a'),
  ].map((map, i) => standard({ map, ...(i === 2 && { emissive: '#ffb347', emissiveIntensity: 0.25 }) }));
  const doors = ['#8a3b2a', '#2f6d62', '#4a5d8c'].map((color) => standard({ map: doorTexture(color) }));
  const unitCylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);

  // Коробка настоящего размера: кирпич и штукатурка не растягиваются.
  function addBlock(x, y, z, w, h, d, material, options) {
    const mesh = addBox(x, y, z, w, h, d, material, options);
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const uv = geometry.attributes.uv;
    const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = sizes[Math.floor(i / 4)];
      uv.setXY(i, (uv.getX(i) * u) / 2, (uv.getY(i) * v) / 2);
    }
    mesh.geometry = geometry;
    return mesh;
  }

  function addCylinder(x, y, z, diameter, h, material, solid = false) {
    const mesh = new THREE.Mesh(unitCylinder, material);
    mesh.scale.set(diameter, h, diameter);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    surfaces.push(mesh);
    if (solid) addCollider(x, y, z, diameter, h, diameter);
  }

  function addTank(x, y, z, solid) {
    addCylinder(x, y, z, 1.2, 1.05, tankPlastic, solid);
    addCylinder(x, y + 1.05, z, 0.8, 0.14, tankPlastic);
  }

  buildGround();
  buildBorder();
  buildStairs();
  buildHouses();
  buildSquare();
  buildCover();
  buildStreetDetails();
  buildHillside();
  buildLight();

  function buildGround() {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(WIDTH, DEPTH),
      standard({ map: repeated(groundTexture(random), WIDTH / 6, DEPTH / 6) }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    group.add(ground);
    surfaces.push(ground);
  }

  // Двери и окна вдоль одной стены. Стена задана серединой, направлением наружу и длиной.
  function addOpenings(x, y, z, nx, nz, length, withDoor) {
    const count = Math.max(1, Math.floor(length / 2));
    const doorAt = withDoor ? Math.floor(random() * count) : -1;
    for (let i = 0; i < count; i++) {
      const along = ((i + 0.5) / count - 0.5) * length;
      const isDoor = i === doorAt;
      if (!isDoor && random() < 0.18) continue;
      const w = isDoor ? 0.95 : 1;
      const h = isDoor ? 2.05 : 1;
      const px = x + nx * 0.03 + Math.abs(nz) * along;
      const pz = z + nz * 0.03 + Math.abs(nx) * along;
      addBox(px, y + (isDoor ? 0 : 1.15), pz, nx ? 0.1 : w, h, nz ? 0.1 : w,
        pick(isDoor ? doors : windows), { cast: false });
    }
  }

  // Дома по краям образуют сплошную границу арены.
  function buildBorder() {
    const depth = 4;
    const row = (from, to, place) => {
      let at = from;
      while (at < to - 0.01) {
        let w = Math.min(3.6 + random() * 2.2, to - at);
        if (to - at - w < 2.5) w = to - at;
        place(at + w / 2, w);
        at += w;
      }
    };
    const tower = (x, z, w, d, nx, nz) => {
      const floors = random() < 0.45 ? 3 : 2;
      let y = 0;
      for (let i = 0; i < floors; i++) {
        const material = i > 0 && random() < 0.45 ? brick : pick(painted);
        const back = i * random() * 0.7; // верхние этажи чуть отступают назад
        const bx = x - nx * back;
        const bz = z - nz * back;
        addBlock(bx, y, bz, w, FLOOR_HEIGHT - 0.15, d, material);
        addBox(bx, y + FLOOR_HEIGHT - 0.15, bz, w, 0.15, d, concrete);
        addOpenings(bx + nx * w / 2, y, bz + nz * d / 2,
          nx, nz, nx ? d : w, i === 0);
        y += FLOOR_HEIGHT;
      }
      if (random() < 0.6) addTank(x - nx, y, z - nz, false);
    };
    const northZ = -(DEPTH + depth) / 2;
    const gapFrom = STAIRS.x - STAIRS.width / 2;
    const gapTo = STAIRS.x + STAIRS.width / 2;
    row(-WIDTH / 2, gapFrom, (x, w) => tower(x, northZ, w, depth, 0, 1));
    row(gapTo, WIDTH / 2, (x, w) => tower(x, northZ, w, depth, 0, 1));
    row(-WIDTH / 2, WIDTH / 2, (x, w) => tower(x, -northZ, w, depth, 0, -1));
    for (const side of [-1, 1]) {
      row(-DEPTH / 2 - depth, DEPTH / 2 + depth, (z, d) => {
        tower(side * (WIDTH + depth) / 2, z, depth, d, -side, 0);
      });
      addCollider(side * (WIDTH / 2 + 0.5), 0, 0, 1, SKY_WALL, DEPTH + 2);
      addCollider(0, 0, side * (DEPTH / 2 + 0.5), WIDTH + 2, SKY_WALL, 1);
    }
  }

  // Цветная лестница уходит на холм. Проход закрыт решёткой: дальше арены хода нет.
  function buildStairs() {
    const colors = ['#d2503f', '#e8ad36', '#2f8f83', '#f0e6cf', '#3a7fb8'].map((color) => standard({ color, roughness: 0.6 }));
    for (let i = 0; i < 18; i++) {
      addBox(STAIRS.x, 0, -DEPTH / 2 - 1 - i * 0.55, STAIRS.width, 0.32 * (i + 1), 0.55, colors[i % colors.length]);
    }
    const z = -DEPTH / 2 - 0.1;
    for (let dx = -STAIRS.width / 2 + 0.1; dx < STAIRS.width / 2; dx += 0.38) {
      addBox(STAIRS.x + dx, 0, z, 0.05, 1.5, 0.05, metal);
    }
    for (const y of [0.25, 1.4]) addBox(STAIRS.x, y, z, STAIRS.width, 0.07, 0.07, metal);
  }

  function addHouse({ x, z, w, d, color, upper }) {
    addBlock(x, 0, z, w, FLOOR_HEIGHT - 0.15, d, painted[color], { solid: true });
    addBox(x, FLOOR_HEIGHT - 0.15, z, w, 0.15, d, concrete, { solid: true });
    const sides = [[0, 1, w, d], [0, -1, w, d], [1, 0, d, w], [-1, 0, d, w]];
    for (const [nx, nz, length, across] of sides) {
      addOpenings(x + nx * across / 2, 0, z + nz * across / 2, nx, nz, length, random() < 0.7);
    }
    if (!upper) return;
    const { dx, dz, w: uw, d: ud } = upper;
    const ux = x + dx;
    const uz = z + dz;
    addBlock(ux, FLOOR_HEIGHT, uz, uw, 2.6, ud, brick, { solid: true });
    // Навес из волнистого железа
    addBox(ux, FLOOR_HEIGHT + 2.6, uz, uw, 0.12, ud, tinRoof(uw), { solid: true });
    for (const [nx, nz, length, across] of [[0, 1, uw, ud], [0, -1, uw, ud], [1, 0, ud, uw], [-1, 0, ud, uw]]) {
      addOpenings(ux + nx * across / 2, FLOOR_HEIGHT, uz + nz * across / 2, nx, nz, length, false);
    }
  }

  function tinRoof(width) {
    return standard({ map: repeated(corrugatedTexture('#b9b4aa', '#7d7a74'), width * 3, 1), roughness: 0.6, metalness: 0.2 });
  }

  function buildHouses() {
    const houses = [
      { x: -13, z: -7, w: 7, d: 5, color: 0, upper: { dx: -1, dz: 0, w: 5, d: 5 } },
      { x: -12.5, z: 5.5, w: 6, d: 6, color: 1 },
      { x: -3.5, z: -7.5, w: 5, d: 6, color: 4, upper: { dx: 0, dz: -1, w: 5, d: 4 } },
      { x: 6, z: -8, w: 6, d: 4.5, color: 3 },
      { x: 14.5, z: -5.5, w: 5, d: 8, color: 2, upper: { dx: 0, dz: -1.5, w: 5, d: 5 } },
      { x: 13.5, z: 7, w: 7, d: 5, color: 6 },
    ];
    houses.forEach(addHouse);

    // Баки на крышах
    addTank(-14.3, FLOOR_HEIGHT, 7.4, true);
    addTank(7.8, FLOOR_HEIGHT, -9, true);
    addTank(15.8, FLOOR_HEIGHT, 8.3, true);

    // Росписи на стенах, выходящих на площадку
    const mural = standard({ map: muralTexture() });
    addBox(-9.44, 0.2, 5.5, 0.08, 2.4, 4.6, mural, { cast: false });
    addBox(9.94, 0.2, 7, 0.08, 2.4, 4, mural, { cast: false });
  }

  function buildSquare() {
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(15, 8.4), standard({ map: pitchTexture() }));
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.set(0.3, 0.012, 5);
    pitch.receiveShadow = true;
    group.add(pitch);

    const white = standard({ color: '#eeeae0', roughness: 0.6 });
    const net = drawTexture(64, (g, s) => {
      g.clearRect(0, 0, s, s);
      g.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      g.lineWidth = 4;
      g.strokeRect(0, 0, s, s);
    });
    for (const side of [-1, 1]) {
      const x = 0.3 + side * 7;
      for (const dz of [-1.5, 1.5]) addBox(x, 0, 5 + dz, 0.12, 2.1, 0.12, white, { solid: true });
      addBox(x, 2.1, 5, 0.12, 0.12, 3.12, white, { solid: true });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3, 2.1), new THREE.MeshBasicMaterial({
        map: repeated(net, 14, 10), transparent: true, side: THREE.DoubleSide, depthWrite: false,
      }));
      mesh.rotation.y = Math.PI / 2;
      mesh.position.set(x + side * 0.05, 1.05, 5);
      group.add(mesh); // сквозь сетку можно стрелять
    }
  }

  function buildCover() {
    const crates = [
      [{ h: 34, s: 42, l: 50 }, 'МАНГО'],
      [{ h: 28, s: 36, l: 42 }, 'КОФЕ'],
      [{ h: 42, s: 36, l: 52 }, 'БАНАНЫ'],
    ].map(([tone, label]) => standard({ map: crateTexture(random, tone, label) }));
    // [x, z, размер, сколько в стопке]
    const stacks = [
      [-6.5, -1.6, 1.6, 2], [-4.8, -1.6, 1.6, 1], [1.6, 4.4, 1.4, 1],
      [9.1, 8.2, 1.6, 1], [-12.5, 9.4, 1.6, 1], [-13, -1.2, 1.6, 1],
      [14.5, 1.6, 1.4, 1], [15.9, 1.6, 1.4, 2], [20, -3, 1.6, 1], [-20, 4, 1.6, 2],
      [-8.5, -13, 1.6, 2], [-6.8, -13, 1.6, 1], [10.5, -13.4, 1.6, 1], [-19.6, -9, 1.6, 1],
      [6.2, -4.9, 1.6, 1], [19.6, 12.6, 1.6, 2],
    ];
    for (const [x, z, size, count] of stacks) {
      for (let i = 0; i < count; i++) addBox(x, i * size, z, size, size, size, pick(crates), { solid: true });
    }

    // Низкие кирпичные стенки
    for (const [x, z, w, d] of [[-2.2, 1.6, 3, 0.4], [4.8, 6.6, 0.4, 2.8], [-6.2, 7.6, 0.4, 2], [17.2, -13, 0.4, 3]]) {
      addBlock(x, 0, z, w, 1.15, d, brick, { solid: true });
      addBox(x, 1.15, z, w, 0.1, d, concrete, { solid: true });
    }

    addTank(-17.8, 0, 0.6, true);
    addTank(-17.8, 0, 2, true);
    addTank(19.8, 0, 6.5, true);
    addTank(2.2, 0, -13.6, true);

    buildCar(6, -1.8);
    buildStall(-7.6, 12.4);
  }

  function buildCar(x, z) {
    const paint = standard({ color: '#3fa7a0', roughness: 0.35, metalness: 0.2 });
    const glass = standard({ color: '#1d2a33', roughness: 0.2 });
    const chrome = standard({ color: '#d5d8d6', roughness: 0.3, metalness: 0.4 });
    addBox(x, 0.3, z, 3.8, 0.55, 1.6, paint);
    addBox(x + 0.1, 0.85, z, 1.9, 0.5, 1.45, glass);
    addBox(x + 0.1, 1.33, z, 1.95, 0.08, 1.5, paint);
    for (const side of [-1, 1]) {
      addBox(x + side * 1.93, 0.3, z, 0.1, 0.16, 1.62, chrome);
      for (const dx of [-1.2, 1.2]) {
        const wheel = new THREE.Mesh(unitCylinder, metal);
        wheel.scale.set(0.64, 0.24, 0.64);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(x + dx, 0.32, z + side * 0.72);
        wheel.castShadow = true;
        group.add(wheel);
        surfaces.push(wheel);
      }
    }
    addCollider(x, 0, z, 3.96, 0.85, 1.7);
    addCollider(x + 0.1, 0.85, z, 1.95, 0.56, 1.5);
  }

  function buildStall(x, z) {
    addBox(x, 0, z, 3, 1, 1.1, wood, { solid: true });
    for (const dx of [-1.4, 1.4]) addBox(x + dx, 1, z, 0.08, 1.4, 0.08, metal);
    const stripes = drawTexture(128, (g, s) => {
      ['#d2503f', '#f3ead6'].forEach((color, i) => {
        g.fillStyle = color;
        g.fillRect((i * s) / 2, 0, s / 2, s);
      });
    });
    addBox(x, 2.4, z, 3.4, 0.08, 1.9, standard({ map: repeated(stripes, 6, 1) }), { solid: true });
    const fruit = new THREE.SphereGeometry(0.13, 10, 8);
    ['#e8862e', '#d9402f', '#7fae3a', '#f0c23c'].forEach((color, i) => {
      const material = standard({ color, roughness: 0.6 });
      for (let k = 0; k < 6; k++) {
        const mesh = new THREE.Mesh(fruit, material);
        mesh.position.set(x - 1.1 + i * 0.72 + (k % 3) * 0.2 - 0.15, 1.1, z - 0.2 + Math.floor(k / 3) * 0.3);
        mesh.castShadow = true;
        group.add(mesh);
        surfaces.push(mesh);
      }
    });
  }

  function addWire(from, to, sag, radius = 0.012) {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const middle = a.clone().add(b).multiplyScalar(0.5);
    middle.y -= sag * 2;
    const curve = new THREE.QuadraticBezierCurve3(a, middle, b);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, radius, 4), wireMaterial));
    return curve;
  }

  function buildStreetDetails() {
    // Столбы с проводами. Провода и бельё пули не останавливают.
    const poles = [[-8.6, 1.4], [8.9, 2.6], [18.4, -11], [-17.6, -11.6], [0.2, -11.8], [-18.4, 12.6], [9, 13.4]];
    for (const [x, z] of poles) {
      addBox(x, 0, z, 0.24, 7, 0.24, concrete, { solid: true });
      addBox(x, 6.5, z, 1.6, 0.12, 0.12, wood);
    }
    for (const [i, j] of [[0, 1], [0, 3], [1, 2], [3, 4], [4, 2], [0, 5], [1, 6]]) {
      for (const dx of [-0.7, 0, 0.7]) {
        addWire([poles[i][0] + dx, 6.65, poles[i][1]], [poles[j][0] + dx, 6.65, poles[j][1]], 0.35 + random() * 0.4);
      }
    }

    const cloth = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0); // висит от верхнего края
    const fabrics = ['#e9e4d6', '#d2503f', '#3a7fb8', '#e8ad36', '#58a873', '#dd8fa8'].map(
      (color) => standard({ color, side: THREE.DoubleSide }),
    );
    for (const [from, to] of [
      [[-14.8, 2.75, -4.5], [-14.8, 2.75, 2.5]],
      [[-1, 2.7, -8.6], [3, 2.7, -8.6]],
      [[12.8, 2.75, -1.5], [12.8, 2.75, 4.5]],
    ]) {
      const curve = addWire(from, to, 0.08);
      const turn = Math.abs(to[2] - from[2]) > 1 ? Math.PI / 2 : 0;
      for (let t = 0.12; t < 0.92; t += 0.15) {
        const mesh = new THREE.Mesh(cloth, pick(fabrics));
        mesh.position.copy(curve.getPoint(t));
        mesh.scale.set(0.5 + random() * 0.3, 0.55 + random() * 0.35, 1);
        mesh.rotation.y = turn;
        mesh.castShadow = true;
        group.add(mesh);
        swaying.push({ mesh, phase: random() * 6, size: 0.16 });
      }
    }

    // Флажки над площадкой
    const flagShape = new THREE.BufferGeometry();
    flagShape.setAttribute('position', new THREE.Float32BufferAttribute([-0.15, 0, 0, 0.15, 0, 0, 0, -0.36, 0], 3));
    flagShape.computeVertexNormals();
    const flags = new THREE.InstancedMesh(flagShape, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 84);
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    let index = 0;
    for (const z of [3.4, 5.4, 7.4]) {
      const curve = addWire([-9.5, 4.4, z], [10, 4.4, z], 0.5);
      addBox(-9.6, FLOOR_HEIGHT, z, 0.08, 1.45, 0.08, metal);
      if (z > 4.5) addBox(10.1, FLOOR_HEIGHT, z, 0.08, 1.45, 0.08, metal);
      else addBox(10.1, 0, z, 0.08, 4.45, 0.08, metal, { solid: true });
      for (let i = 0; i < 28; i++) {
        matrix.setPosition(curve.getPoint((i + 0.5) / 28));
        flags.setMatrixAt(index, matrix);
        flags.setColorAt(index++, color.set(PAINTS[i % 5]));
      }
    }
    group.add(flags);

    // Воздушные змеи
    const kiteShape = new THREE.BufferGeometry();
    kiteShape.setAttribute('position', new THREE.Float32BufferAttribute(
      [0, 0.9, 0, -0.6, 0, 0, 0.6, 0, 0, 0.6, 0, 0, -0.6, 0, 0, 0, -0.9, 0], 3));
    for (const [x, y, z, tone] of [[-14, 19, -30, '#d2402f'], [9, 23, -34, '#f0c23c'], [27, 18, -22, '#2f8f5b']]) {
      const mesh = new THREE.Mesh(kiteShape, new THREE.MeshBasicMaterial({ color: tone, side: THREE.DoubleSide }));
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(1.3);
      group.add(mesh);
      swaying.push({ mesh, phase: random() * 6, size: 0.5, fly: mesh.position.clone() });
    }
  }

  // Высота холма за пределами арены: на север круче, вниз к югу положе.
  function hillHeight(x, z) {
    const north = Math.max(0, -z - 21);
    const south = Math.max(0, z - 21);
    const side = Math.max(0, Math.abs(x) - 27);
    return Math.min(north * 0.55 + south * 0.2 + side * 0.32, 32);
  }

  function buildHillside() {
    const slope = new THREE.PlaneGeometry(170, 170, 56, 56).rotateX(-Math.PI / 2);
    const points = slope.attributes.position;
    for (let i = 0; i < points.count; i++) {
      points.setY(i, hillHeight(points.getX(i), points.getZ(i)) - 0.6);
    }
    slope.computeVertexNormals();
    group.add(new THREE.Mesh(slope, new THREE.MeshLambertMaterial({ color: '#5d7a45' })));

    const spots = [];
    for (let x = -66; x <= 66; x += 4.4) {
      for (let z = -66; z <= 52; z += 4.4) {
        if (Math.abs(x) < 28 && Math.abs(z) < 22) continue;
        if (Math.abs(x - STAIRS.x) < 3 && z > -34 && z < 0) continue; // лестница
        spots.push([x + (random() - 0.5) * 1.6, z + (random() - 0.5) * 1.6]);
      }
    }
    const facade = drawTexture(128, (g, s) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, s, s);
      g.fillStyle = '#2b3a45';
      for (const [x, y] of [[16, 14], [76, 14], [16, 76]]) g.fillRect(x, y, 32, 30);
      g.fillStyle = '#6b4632';
      g.fillRect(80, 74, 28, 54);
    });
    const side = new THREE.MeshLambertMaterial({ map: facade });
    const top = new THREE.MeshLambertMaterial({ color: '#b5aca0' });
    const houses = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1), [side, side, top, top, side, side], spots.length,
    );
    const crowns = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: '#3f7a3c' }), spots.length,
    );
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const rotation = new THREE.Quaternion();
    const color = new THREE.Color();
    let houseCount = 0;
    let treeCount = 0;
    for (const [x, z] of spots) {
      const y = hillHeight(x, z);
      if (random() < 0.14) {
        const r = 1.4 + random() * 1.3;
        crowns.setMatrixAt(treeCount++, matrix.compose(position.set(x, y + r, z), rotation, scale.set(r, r * 1.2, r)));
        continue;
      }
      const h = 5 + random() * 3.5;
      houses.setMatrixAt(houseCount, matrix.compose(
        position.set(x, y + h / 2 - 2, z), rotation, scale.set(3 + random() * 1.6, h, 3 + random() * 1.6),
      ));
      houses.setColorAt(houseCount++, color.set(random() < 0.4 ? '#c07a55' : pick(PAINTS)));
    }
    houses.count = houseCount;
    crowns.count = treeCount;
    group.add(houses, crowns);

    // Далёкие горы и небо
    const rock = new THREE.MeshLambertMaterial({ color: '#4c6b62' });
    for (const [x, z, w, h] of [[-46, -84, 15, 58], [-22, -92, 24, 40], [40, -88, 30, 46], [74, -62, 18, 40]]) {
      const mountain = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), rock);
      mountain.scale.set(w, h, w);
      mountain.position.set(x, 0, z);
      group.add(mountain);
    }
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(115, 32, 24),
      new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false, depthWrite: false }),
    );
    sky.renderOrder = -1;
    group.add(sky);
  }

  function buildLight() {
    group.add(new THREE.HemisphereLight('#b9d6f2', '#a07f5c', 1.5));
    const sun = new THREE.DirectionalLight('#ffd7a0', 3.4);
    sun.position.set(24, 27, 20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -31, right: 31, top: 27, bottom: -27, near: 1, far: 90 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.05;
    group.add(sun, sun.target);
  }

  let time = 0;

  function update(dt) {
    time += dt;
    for (const { mesh, phase, size, fly } of swaying) {
      const wave = Math.sin(time * 1.6 + phase) + Math.sin(time * 0.7 + phase * 2) * 0.6;
      if (fly) {
        mesh.position.set(fly.x + wave * 1.4, fly.y + Math.sin(time * 0.9 + phase) * 0.9, fly.z);
        mesh.rotation.z = wave * 0.25;
      } else {
        mesh.rotation.x = wave * size;
      }
    }
  }

  return {
    group,
    background: new THREE.Color('#f0d3a4'),
    fog: new THREE.Fog('#e9c79c', 45, 190),
    orbit: { x: 17, y: 11, z: 12.5, lookY: 1.5 },
    colliders,
    surfaces,
    update,
    spawn: new THREE.Vector3(2.5, 0, 13.5),
    echo: { time: 0.5, dull: 0.6, level: 0.4, slaps: [0.07, 0.13, 0.22] }, // эхо выстрелов: отскоки от домов
    size: { width: WIDTH, depth: DEPTH, height: SKY_WALL },
  };
}
