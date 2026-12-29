// Искры и пыль от разбитых роботов. Все частицы одного вида рисуются за один раз.
import * as THREE from 'three';
import { drawCanvas } from './model-kit.js';

const MAX_SPARKS = 900;
const MAX_DUST = 200;
const HOT = ['#fff3c4', '#ffd05a', '#ff8a2a', '#ff5a1e'];
const HEAD_HOT = ['#ffffff', '#c9f0ff', '#8fd8ff', '#ffe9a8']; // попадание в голову видно сразу
const SMOKE = ['#6b665f', '#4c4a48', '#8a8074'];

export function createSparks(scene) {
  const sparks = createCloud(scene, {
    max: MAX_SPARKS, size: 0.12, gravity: 9, drag: 1.2, bounce: 0.35, core: 0.45,
  });
  const dust = createCloud(scene, {
    max: MAX_DUST, size: 0.8, gravity: -0.5, drag: 2.6, bounce: 0, core: 0,
  });

  function emit(cloud, { x, y, z }, count, { colors, speed, life, spread, alpha }) {
    for (let i = 0; i < count; i++) {
      // Равномерно во все стороны, чуть чаще вверх
      const angle = Math.random() * Math.PI * 2;
      const rise = Math.random() * 1.7 - 0.7;
      const flat = Math.sqrt(Math.max(1 - rise * rise, 0));
      const v = speed * (0.3 + Math.random() * 0.7);
      cloud.add({
        x: x + (Math.random() - 0.5) * spread,
        y: Math.max(y + (Math.random() - 0.5) * spread, 0.03),
        z: z + (Math.random() - 0.5) * spread,
        vx: Math.cos(angle) * flat * v,
        vy: rise * v,
        vz: Math.sin(angle) * flat * v,
        life: life * (0.5 + Math.random() * 0.5),
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha,
      });
    }
  }

  return {
    // Робот сломан. При попадании в голову искр больше, они белее и летят дальше.
    explode(point, headshot) {
      emit(sparks, point, headshot ? 130 : 60, {
        colors: headshot ? HEAD_HOT : HOT, speed: headshot ? 8.5 : 5.5, life: headshot ? 1.1 : 0.8, spread: 0.25, alpha: 1,
      });
      emit(dust, point, headshot ? 10 : 8, { colors: SMOKE, speed: 1.5, life: 1.2, spread: 0.6, alpha: 0.4 });
    },
    // Обломок на полу рассыпается
    crumble(point) {
      emit(sparks, point, 5, { colors: HOT, speed: 1.8, life: 0.5, spread: 0.2, alpha: 1 });
      emit(dust, point, 1, { colors: SMOKE, speed: 0.5, life: 0.9, spread: 0.2, alpha: 0.35 });
    },
    update(dt) {
      sparks.update(dt);
      dust.update(dt);
    },
    clear() {
      sparks.clear();
      dust.clear();
    },
  };
}

function createCloud(scene, { max, size, gravity, drag, bounce, core }) {
  const position = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const color = new THREE.BufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', color);
  geometry.setDrawRange(0, 0);

  const points = new THREE.Points(geometry, new THREE.PointsMaterial({
    size, map: createDot(core), vertexColors: true, transparent: true, depthWrite: false,
  }));
  points.frustumCulled = false; // частицы разлетаются, границы облака не пересчитываем
  scene.add(points);

  const list = [];
  const tint = new THREE.Color();

  function write() {
    list.forEach((p, i) => {
      position.setXYZ(i, p.x, p.y, p.z);
      color.setXYZW(i, p.r, p.g, p.b, p.alpha * Math.min(p.life / p.fullLife * 2, 1));
    });
    position.needsUpdate = color.needsUpdate = true;
    geometry.setDrawRange(0, list.length);
  }

  return {
    add({ color: name, ...particle }) {
      if (list.length >= max) list.shift(); // самые старые уступают место
      tint.set(name);
      list.push({ ...particle, r: tint.r, g: tint.g, b: tint.b, fullLife: particle.life });
    },
    update(dt) {
      if (!list.length && !geometry.drawRange.count) return;
      const slow = Math.exp(-drag * dt);
      let kept = 0;
      for (const p of list) {
        p.life -= dt;
        if (p.life <= 0) continue;
        p.vy -= gravity * dt;
        p.vx *= slow;
        p.vy *= slow;
        p.vz *= slow;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y < 0.03) {
          p.y = 0.03;
          p.vy = Math.abs(p.vy) * bounce;
        }
        list[kept++] = p;
      }
      list.length = kept;
      write();
    },
    clear() {
      list.length = 0;
      geometry.setDrawRange(0, 0);
    },
  };
}

// Круглая точка с мягким краем; core — какая часть радиуса полностью яркая
function createDot(core) {
  return drawCanvas(32, 32, (g) => {
    const gradient = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(core, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 32, 32);
  });
}
