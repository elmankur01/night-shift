// Общие детали для всех арен: коробки с границами, случайность и текстуры.
import * as THREE from 'three';

// Случайность с постоянным зерном: склад одинаков при каждом запуске.
export function createRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}


export function drawTexture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}


export function crateTexture(random, wood, label) {
  return drawTexture(512, (g, s) => {
    const plank = s / 6;
    for (let i = 0; i < 6; i++) {
      g.fillStyle = `hsl(${wood.h} ${wood.s}% ${wood.l + random() * 8 - 4}%)`;
      g.fillRect(0, i * plank, s, plank);
      for (let k = 0; k < 14; k++) { // волокна дерева
        g.fillStyle = `rgba(30, 16, 6, ${0.05 + random() * 0.12})`;
        g.fillRect(random() * s * 0.6, i * plank + random() * plank, s * (0.2 + random() * 0.5), 2);
      }
      g.fillStyle = 'rgba(0, 0, 0, 0.55)';
      g.fillRect(0, i * plank, s, 4);
    }
    // Рама из толстых досок
    const f = 58;
    g.fillStyle = `hsl(${wood.h} ${wood.s}% ${wood.l + 6}%)`;
    g.fillRect(0, 0, s, f);
    g.fillRect(0, s - f, s, f);
    g.fillRect(0, 0, f, s);
    g.fillRect(s - f, 0, f, s);
    g.strokeStyle = 'rgba(0, 0, 0, 0.5)';
    g.lineWidth = 5;
    g.strokeRect(f, f, s - f * 2, s - f * 2);
    g.strokeRect(2, 2, s - 4, s - 4);
    g.fillStyle = '#26211c'; // гвозди
    for (const x of [f / 2, s - f / 2]) {
      for (const y of [f / 2, s / 2, s - f / 2]) {
        g.beginPath();
        g.arc(x, y, 6, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.fillStyle = 'rgba(20, 14, 8, 0.72)';
    g.font = '92px Impact, "Arial Narrow", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, s / 2, s / 2);
  });
}


export function corrugatedTexture(light, dark) {
  return drawTexture(128, (g, s) => {
    const gradient = g.createLinearGradient(0, 0, s, 0);
    gradient.addColorStop(0, dark);
    gradient.addColorStop(0.2, light);
    gradient.addColorStop(0.5, light);
    gradient.addColorStop(0.7, dark);
    gradient.addColorStop(1, dark);
    g.fillStyle = gradient;
    g.fillRect(0, 0, s, s);
  });
}


export function repeated(texture, x, y) {
  const copy = texture.clone();
  copy.repeat.set(x, y);
  return copy;
}


// Собирает арену в одну группу: её легко показать и спрятать целиком.
export function createBuilder() {
  const group = new THREE.Group();
  const colliders = []; // Box3 стен и препятствий: понадобятся игроку, пулям и роботам
  const surfaces = [];  // меши, которые останавливают пулю
  const boxGeometry = new THREE.BoxGeometry(1, 1, 1);

  // Коробка по центру основания: y — высота нижней грани.
  function addBox(x, y, z, w, h, d, material, { solid = false, cast = true } = {}) {
    const mesh = new THREE.Mesh(boxGeometry, material);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    surfaces.push(mesh);
    if (solid) addCollider(x, y, z, w, h, d);
    return mesh;
  }

  function addCollider(x, y, z, w, h, d) {
    colliders.push(new THREE.Box3(
      new THREE.Vector3(x - w / 2, y, z - d / 2),
      new THREE.Vector3(x + w / 2, y + h, z + d / 2),
    ));
  }

  return { group, colliders, surfaces, addBox, addCollider };
}
