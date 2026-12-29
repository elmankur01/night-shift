// Детали для моделей роботов и оружия: гранёные блоки, трубы, пластины и потёртый металл.
// Много мелких деталей сливаются в один меш: вид богаче, а кадр рисуется так же быстро.
import * as THREE from 'three';

const TEXTURE_SIZE = 0.6; // один повтор текстуры на столько метров
const UP = new THREE.Vector3(0, 1, 0);

export function createShape() {
  const pieces = [];

  function add(geometry, color, matrix) {
    pieces.push({ geometry: geometry.index ? geometry.toNonIndexed() : geometry, color: new THREE.Color(color), matrix });
    return shape;
  }

  const shape = {
    // Блок со снятыми фасками. top — во сколько раз верх шире низа.
    block(x, y, z, w, h, d, color, { bevel = Math.min(w, h, d) * 0.16, top = 1, rx = 0, ry = 0, rz = 0 } = {}) {
      const bx = w / 2 - bevel;
      const by = h / 2 - bevel;
      const outline = new THREE.Shape([
        new THREE.Vector2(-bx, -by), new THREE.Vector2(bx, -by),
        new THREE.Vector2(bx * top, by), new THREE.Vector2(-bx * top, by),
      ]);
      const geometry = new THREE.ExtrudeGeometry(outline, {
        depth: d - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1,
      }).translate(0, 0, bevel - d / 2);
      const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
      return add(geometry, color, matrix);
    },
    // Труба между двумя точками
    tube(from, to, radius, color, endRadius = radius) {
      const a = new THREE.Vector3(...from);
      const direction = new THREE.Vector3(...to).sub(a);
      const length = direction.length();
      const turn = new THREE.Quaternion().setFromUnitVectors(UP, direction.clone().normalize());
      const matrix = new THREE.Matrix4().compose(a.addScaledVector(direction, 0.5), turn, new THREE.Vector3(1, 1, 1));
      return add(new THREE.CylinderGeometry(endRadius, radius, length, 12), color, matrix);
    },
    // Пластина по контуру сбоку: точки [z, y], толщина вдоль X
    profile(points, thickness, color, { x = 0, bevel = thickness * 0.2 } = {}) {
      const outline = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
      const geometry = new THREE.ExtrudeGeometry(outline, {
        depth: thickness - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1,
      }).translate(0, 0, bevel - thickness / 2).rotateY(-Math.PI / 2);
      return add(geometry, color, new THREE.Matrix4().makeTranslation(x, 0, 0));
    },
    build: () => merge(pieces),
  };
  return shape;
}

function merge(pieces) {
  const position = [];
  const normal = [];
  const color = [];
  const uv = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (const piece of pieces) {
    const positions = piece.geometry.attributes.position;
    const normals = piece.geometry.attributes.normal;
    for (let i = 0; i < positions.count; i++) {
      p.fromBufferAttribute(positions, i).applyMatrix4(piece.matrix);
      n.fromBufferAttribute(normals, i).transformDirection(piece.matrix);
      position.push(p.x, p.y, p.z);
      normal.push(n.x, n.y, n.z);
      color.push(piece.color.r, piece.color.g, piece.color.b);
      // Текстура накладывается с той стороны, куда смотрит грань, поэтому не растягивается.
      const [ax, ay, az] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
      const [u, v] = ax > ay && ax > az ? [p.z, p.y] : ay > az ? [p.x, p.z] : [p.x, p.y];
      uv.push(u / TEXTURE_SIZE, v / TEXTURE_SIZE);
    }
    piece.geometry.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geometry;
}

// ---------- Потёртый металл ----------

let wear = null;
let reflection = null;

export function createMetal(options = {}) {
  wear ??= createWearTexture();
  reflection ??= createReflection();
  return new THREE.MeshStandardMaterial({
    vertexColors: true, map: wear, roughnessMap: wear, envMap: reflection,
    roughness: 0.62, metalness: 0.55, ...options,
  });
}

export function drawCanvas(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createWearTexture() {
  const texture = drawCanvas(512, 512, (g, s) => {
    g.fillStyle = '#d6d6d6';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 46; i++) { // пятна грязи и копоти
      const x = Math.random() * s;
      const y = Math.random() * s;
      const r = 20 + Math.random() * 70;
      const spot = g.createRadialGradient(x, y, 0, x, y, r);
      spot.addColorStop(0, `rgba(${Math.random() < 0.4 ? '84, 52, 30' : '30, 30, 30'}, ${0.12 + Math.random() * 0.2})`);
      spot.addColorStop(1, 'rgba(30, 30, 30, 0)');
      g.fillStyle = spot;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '0, 0, 0' : '255, 255, 255'}, ${Math.random() * 0.14})`;
      g.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
    for (let i = 0; i < 130; i++) { // царапины до голого металла
      const x = Math.random() * s;
      const y = Math.random() * s;
      const angle = Math.random() * Math.PI;
      const length = 8 + Math.random() * 46;
      g.strokeStyle = Math.random() < 0.6 ? 'rgba(255, 255, 255, 0.6)' : 'rgba(20, 20, 20, 0.6)';
      g.lineWidth = 0.7 + Math.random() * 1.6;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
      g.stroke();
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

// Нарисованное окружение, которое отражается в металле: без него металл выглядит чёрным.
function createReflection() {
  const texture = drawCanvas(256, 128, (g, w, h) => {
    const gradient = g.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, '#8fa0b0');
    gradient.addColorStop(0.45, '#c3bfb4');
    gradient.addColorStop(0.55, '#57504a');
    gradient.addColorStop(1, '#262320');
    g.fillStyle = gradient;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255, 246, 226, 0.95)';
    for (const x of [18, 100, 186]) g.fillRect(x, 20, 34, 16);
  });
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
}
