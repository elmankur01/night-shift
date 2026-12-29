// Модель боевого робота: броня, сочленённые ноги и автомат в руках. Смотрит вдоль +Z.
import * as THREE from 'three';
import { createMetal, createShape, drawCanvas } from './model-kit.js';

const ARMOR = '#8a8d80';
const ARMOR_DARK = '#55594f';
const FRAME = '#3a3e42';
const STEEL = '#a3a8ab';
const RUBBER = '#1b1d1f';
const MARKING = '#c4531f';
const TINTS = ['#ffffff', '#d8dfe8', '#e6d3b4']; // броня разных роботов чуть отличается

const HIP_HEIGHT = 0.915;
const HIP_WIDTH = 0.17;
const THIGH = 0.42;
const BODY_HEIGHT = 0.92;
const STANCE = { thigh: 0.25, knee: 0.45 }; // полуприсед

export const GUN_HEIGHT = 1.32;   // линия ствола
export const MUZZLE_DISTANCE = 0.8;
const GUN_SIDE = -0.06;

export function createRobotModelFactory() {
  const geometries = createGeometries();
  const haloTexture = createHaloTexture();
  let count = 0;

  return function createModel() {
    const group = new THREE.Group();
    const shell = createMetal({ color: TINTS[count++ % TINTS.length], envMapIntensity: 1.1 });
    const glow = new THREE.MeshStandardMaterial({ color: '#0a0d10' });
    const parts = [];

    function bone(parent, x, y, z) {
      const node = new THREE.Group();
      node.position.set(x, y, z);
      parent.add(node);
      return node;
    }

    function add(parent, { geometry, center }, material) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = material === shell;
      mesh.position.copy(center);
      mesh.userData = { parent, center, isHead: parent === head };
      parent.add(mesh);
      parts.push(mesh);
    }

    const body = bone(group, 0, BODY_HEIGHT, 0);
    const head = bone(body, 0, 0.64, 0.02);
    const arms = bone(body, 0, GUN_HEIGHT - BODY_HEIGHT, 0);
    add(body, geometries.pelvis, shell);
    add(body, geometries.torso, shell);
    add(body, geometries.chestLight, glow);
    add(head, geometries.head, shell);
    add(head, geometries.visor, glow);
    add(arms, geometries.rightArm, shell);
    add(arms, geometries.leftArm, shell);
    add(arms, geometries.gun, shell);
    add(arms, geometries.gunLight, glow);
    const legs = [-1, 1].map((side) => {
      const thigh = bone(group, side * HIP_WIDTH, HIP_HEIGHT, 0);
      const knee = bone(thigh, 0, -THIGH, 0);
      add(thigh, geometries.thigh, shell);
      add(knee, geometries.shin, shell);
      return { thigh, knee };
    });

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: haloTexture, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    }));
    halo.position.set(GUN_SIDE, 0.01, MUZZLE_DISTANCE + 0.06);
    arms.add(halo);

    return {
      group, parts, halo, glow, shell,
      // walk: 0…1 — насколько идёт; aim: 0 — ствол опущен, 1 — целится; pitch — наклон к цели
      pose({ phase, walk, aim, pitch, kick }) {
        legs.forEach(({ thigh, knee }, i) => {
          const p = phase + i * Math.PI;
          thigh.rotation.x = -STANCE.thigh - Math.sin(p) * 0.5 * walk;
          knee.rotation.x = STANCE.knee + Math.max(Math.cos(p), 0) * 0.7 * walk;
        });
        body.position.y = BODY_HEIGHT - Math.abs(Math.sin(phase)) * 0.035 * walk;
        body.rotation.y = Math.sin(phase) * 0.07 * walk * (1 - aim);
        arms.rotation.x = 0.62 * (1 - aim) - pitch * aim;
        arms.position.z = -kick * 0.07;
        head.rotation.x = -pitch * aim * 0.7;
      },
      // Робот сломан: детали отцепляются от суставов и дальше летят сами.
      detach() {
        group.updateMatrixWorld(true);
        for (const mesh of parts) group.attach(mesh);
      },
      restore() {
        for (const mesh of parts) {
          mesh.userData.parent.add(mesh);
          mesh.position.copy(mesh.userData.center);
          mesh.rotation.set(0, 0, 0);
          mesh.scale.setScalar(1);
        }
      },
    };
  };
}

function createGeometries() {
  // Начало координат каждой детали — в её середине, чтобы обломки вращались правдоподобно.
  const centered = (shape) => {
    const geometry = shape.build();
    geometry.computeBoundingBox();
    const center = geometry.boundingBox.getCenter(new THREE.Vector3());
    geometry.translate(-center.x, -center.y, -center.z);
    return { geometry, center };
  };

  const pelvis = createShape()
    .block(0, 0, 0, 0.26, 0.15, 0.22, FRAME)
    .block(0, -0.05, 0.09, 0.14, 0.18, 0.09, ARMOR_DARK, { top: 1.4 })
    .block(0, 0.02, -0.12, 0.2, 0.12, 0.07, ARMOR_DARK)
    .tube([-0.21, -0.02, 0], [0.21, -0.02, 0], 0.06, STEEL)
    .tube([0, 0.05, 0], [0, 0.22, 0], 0.085, RUBBER);

  const torso = createShape()
    .block(0, 0.24, 0.01, 0.3, 0.14, 0.24, FRAME, { top: 1.15 })
    .block(0, 0.44, 0.0, 0.5, 0.32, 0.32, ARMOR_DARK, { top: 1.12, bevel: 0.05 })
    .block(-0.125, 0.47, 0.155, 0.21, 0.25, 0.07, ARMOR, { top: 1.1, rx: -0.14, ry: -0.22 })
    .block(0.125, 0.47, 0.155, 0.21, 0.25, 0.07, ARMOR, { top: 1.1, rx: -0.14, ry: 0.22 })
    .block(0, 0.3, 0.14, 0.2, 0.09, 0.06, FRAME)
    .block(0, 0.6, -0.02, 0.28, 0.06, 0.24, FRAME)
    .block(-0.17, 0.57, 0.12, 0.1, 0.03, 0.09, MARKING, { rx: 0.35 })
    // Ранец питания с рёбрами охлаждения, выхлопом и антенной
    .block(0, 0.43, -0.21, 0.34, 0.32, 0.14, FRAME)
    .block(0, 0.33, -0.285, 0.26, 0.025, 0.03, STEEL)
    .block(0, 0.39, -0.285, 0.26, 0.025, 0.03, STEEL)
    .block(0, 0.45, -0.285, 0.26, 0.025, 0.03, STEEL)
    .tube([-0.12, 0.5, -0.23], [-0.13, 0.7, -0.28], 0.032, RUBBER)
    .tube([-0.04, 0.5, -0.23], [-0.045, 0.68, -0.28], 0.032, RUBBER)
    .tube([0.14, 0.55, -0.22], [0.16, 0.88, -0.26], 0.007, RUBBER, 0.004);
  for (const side of [-1, 1]) {
    torso
      .tube([side * 0.12, 0.08, 0.05], [side * 0.15, 0.27, 0.09], 0.02, STEEL)
      .tube([side * 0.1, 0.08, -0.08], [side * 0.13, 0.27, -0.11], 0.017, RUBBER)
      .tube([side * 0.22, 0.42, 0], [side * 0.34, 0.42, 0], 0.075, STEEL);
  }

  const head = createShape()
    .tube([0, -0.06, -0.01], [0, 0.05, 0], 0.055, RUBBER)
    .block(0, 0.1, 0, 0.2, 0.16, 0.23, ARMOR_DARK, { top: 0.86 })
    .block(0, 0.15, 0.09, 0.21, 0.05, 0.13, ARMOR, { rx: 0.2 })
    .block(0, 0.035, 0.1, 0.13, 0.08, 0.13, FRAME, { top: 1.35, rx: 0.15 })
    .block(0, 0.105, 0.115, 0.17, 0.045, 0.03, RUBBER)
    .tube([0.1, 0.13, -0.03], [0.14, 0.13, -0.03], 0.035, STEEL)
    .tube([0.125, 0.13, -0.05], [0.125, 0.13, 0.09], 0.018, FRAME);
  for (const side of [-1, 1]) {
    head
      .block(side * 0.1, 0.06, 0.06, 0.03, 0.1, 0.16, ARMOR, { ry: side * -0.12 })
      .tube([side * 0.045, 0.02, 0.165], [side * 0.045, -0.01, 0.05], 0.012, STEEL);
  }

  // Рука из двух звеньев: плечо, локоть, кисть
  function arm(side, elbow, hand) {
    const shoulder = [side * 0.33, 0, 0];
    const middle = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);
    return createShape()
      .tube([side * 0.28, 0, 0], [side * 0.4, 0, 0], 0.07, STEEL)
      .block(side * 0.355, 0.05, 0, 0.17, 0.2, 0.27, ARMOR, { top: 0.72, rz: side * -0.2, bevel: 0.03 })
      .block(side * 0.41, 0.05, 0, 0.045, 0.05, 0.2, MARKING, { rz: side * -0.2 })
      .tube(shoulder, elbow, 0.04, FRAME)
      .tube(middle(shoulder, elbow, 0.3), middle(shoulder, elbow, 0.85), 0.058, ARMOR_DARK)
      .tube([elbow[0] - 0.055, elbow[1], elbow[2]], [elbow[0] + 0.055, elbow[1], elbow[2]], 0.05, STEEL)
      .tube(elbow, hand, 0.03, FRAME)
      .tube(middle(elbow, hand, 0.18), middle(elbow, hand, 0.75), 0.056, ARMOR, 0.042)
      .block(...hand, 0.075, 0.085, 0.09, RUBBER)
      .block(hand[0] + side * 0.02, hand[1] + 0.035, hand[2] + 0.01, 0.06, 0.035, 0.1, FRAME);
  }

  const gx = GUN_SIDE;
  const gun = createShape()
    .block(gx, 0, 0.36, 0.065, 0.1, 0.27, FRAME)
    .block(gx, 0.045, 0.4, 0.04, 0.03, 0.34, RUBBER)
    .block(gx, -0.015, 0.19, 0.045, 0.09, 0.14, RUBBER)
    .block(gx, 0.01, 0.56, 0.06, 0.07, 0.17, ARMOR_DARK)
    .tube([gx, 0.01, 0.5], [gx, 0.01, 0.76], 0.016, STEEL)
    .tube([gx, 0.01, 0.73], [gx, 0.01, MUZZLE_DISTANCE], 0.027, RUBBER)
    .block(gx, -0.115, 0.41, 0.036, 0.16, 0.065, RUBBER, { rx: 0.22 })
    .block(gx, -0.085, 0.29, 0.036, 0.1, 0.045, RUBBER, { rx: -0.25 })
    .tube([gx, 0.09, 0.3], [gx, 0.09, 0.45], 0.022, FRAME);

  const thigh = createShape()
    .tube([-0.07, 0, 0], [0.07, 0, 0], 0.075, FRAME)
    .block(0, -0.2, 0, 0.1, 0.34, 0.12, FRAME)
    .block(0, -0.18, 0.055, 0.15, 0.27, 0.07, ARMOR, { top: 1.15 })
    .block(0, -0.2, -0.05, 0.12, 0.22, 0.05, ARMOR_DARK)
    .tube([0.065, -0.07, -0.05], [0.055, -0.36, -0.06], 0.016, STEEL)
    .tube([-0.065, -0.07, -0.05], [-0.055, -0.36, -0.06], 0.016, STEEL);

  const shin = createShape()
    .tube([-0.075, 0, 0], [0.075, 0, 0], 0.06, STEEL)
    .block(0, 0.01, 0.065, 0.12, 0.13, 0.05, ARMOR, { top: 0.8 })
    .block(0, -0.2, -0.01, 0.085, 0.32, 0.1, FRAME)
    .block(0, -0.2, 0.045, 0.12, 0.25, 0.06, ARMOR_DARK, { top: 1.2 })
    .tube([0, -0.05, -0.08], [0, -0.35, -0.07], 0.022, STEEL)
    .tube([0, -0.05, -0.08], [0, -0.2, -0.08], 0.032, RUBBER)
    .tube([-0.06, -0.37, 0], [0.06, -0.37, 0], 0.045, STEEL)
    .block(0, -0.415, 0.05, 0.15, 0.075, 0.27, ARMOR_DARK, { rx: -0.2, bevel: 0.02 })
    .block(0, -0.445, 0.05, 0.16, 0.03, 0.29, RUBBER, { rx: -0.2 });

  return {
    pelvis: centered(pelvis),
    torso: centered(torso),
    head: centered(head),
    rightArm: centered(arm(-1, [-0.39, -0.23, 0.08], [gx, -0.09, 0.3])),
    leftArm: centered(arm(1, [0.35, -0.21, 0.24], [gx + 0.01, -0.045, 0.54])),
    gun: centered(gun),
    thigh: centered(thigh),
    shin: centered(shin),
    visor: centered(createShape().block(0, 0.105, 0.13, 0.145, 0.02, 0.015, ARMOR)),
    chestLight: centered(createShape().block(0, 0.385, 0.185, 0.035, 0.07, 0.03, ARMOR)),
    gunLight: centered(createShape().block(gx, 0.005, 0.38, 0.07, 0.014, 0.12, ARMOR)),
  };
}

function createHaloTexture() {
  return drawCanvas(64, 64, (g) => {
    const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255, 190, 140, 1)');
    gradient.addColorStop(0.3, 'rgba(255, 80, 40, 0.6)');
    gradient.addColorStop(1, 'rgba(255, 40, 10, 0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 64, 64);
  });
}
