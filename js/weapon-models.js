// Модели оружия игрока. Ствол смотрит вдоль −Z, размеры общие для всех.
import * as THREE from 'three';
import { createMetal, createShape } from './model-kit.js';

const BLACK = '#2c3034';
const GUNMETAL = '#5c646b';
const STEEL = '#b4babd';
const OLIVE = '#6b7050';
const WOOD = '#8a5a33';
const RED = '#c4531f';

// Каждая модель: форма, срез ствола и поза в руках
export function createWeaponModels() {
  const material = createMetal({ metalness: 0.45, envMapIntensity: 1.2, emissive: '#14181c' });
  const make = (shape, muzzle, rest = {}) => ({
    mesh: new THREE.Mesh(shape.build(), material),
    muzzle: new THREE.Vector3(...muzzle),
    rest: { position: rest.position ?? [0, 0, 0], rotation: rest.rotation ?? [0, 0, 0] },
  });
  return {
    rifle: make(rifle(), [0, 0.012, -0.56]),
    shotgun: make(shotgun(), [0, 0.03, -0.62]),
    sniper: make(sniper(), [0, 0.015, -0.86], { position: [0, -0.02, 0] }),
    knife: make(knife(), [0, 0, 0], { position: [-0.02, 0, 0.02], rotation: [0.42, 0.42, -0.25] }),
  };
}

function rifle() {
  const shape = createShape()
    .block(0, 0, 0, 0.066, 0.1, 0.32, GUNMETAL)
    .block(0, -0.045, -0.02, 0.058, 0.05, 0.2, BLACK)
    .block(0, 0.008, -0.27, 0.07, 0.076, 0.24, BLACK)
    .block(0, 0.06, -0.12, 0.034, 0.018, 0.5, BLACK)
    .tube([0, 0.012, -0.36], [0, 0.012, -0.5], 0.015, STEEL)
    .tube([0, 0.012, -0.48], [0, 0.012, -0.56], 0.024, BLACK)
    .profile([[-0.12, -0.06], [-0.03, -0.06], [-0.045, -0.15], [-0.075, -0.23], [-0.155, -0.21], [-0.13, -0.13]], 0.036, BLACK)
    .block(0, -0.12, 0.1, 0.044, 0.14, 0.055, BLACK, { rx: 0.28 })
    .profile([[0.15, 0.035], [0.34, 0.03], [0.34, -0.11], [0.29, -0.11], [0.15, -0.035]], 0.044, BLACK)
    // Коллиматор: открытая рамка на планке
    .block(0, 0.08, -0.04, 0.04, 0.022, 0.08, BLACK)
    .block(-0.024, 0.115, -0.05, 0.008, 0.06, 0.03, BLACK)
    .block(0.024, 0.115, -0.05, 0.008, 0.06, 0.03, BLACK)
    .block(0, 0.147, -0.05, 0.056, 0.008, 0.03, BLACK)
    .block(0.036, 0.015, 0.03, 0.008, 0.03, 0.09, STEEL)
    .block(0, -0.03, -0.135, 0.062, 0.018, 0.014, RED);
  for (const z of [-0.2, -0.26, -0.32]) {
    for (const side of [-1, 1]) shape.block(side * 0.035, 0.01, z, 0.008, 0.03, 0.035, GUNMETAL);
  }
  return shape;
}

function shotgun() {
  const shape = createShape()
    .block(0, 0, 0, 0.064, 0.1, 0.27, GUNMETAL)
    .tube([0, 0.03, -0.1], [0, 0.03, -0.62], 0.024, BLACK)
    .tube([0, -0.022, -0.1], [0, -0.022, -0.54], 0.02, STEEL)
    .block(0, -0.024, -0.33, 0.066, 0.06, 0.18, WOOD)
    .block(0, 0.005, -0.53, 0.03, 0.07, 0.025, BLACK)
    .block(0, 0.062, -0.6, 0.008, 0.02, 0.012, RED)
    .profile([[0.12, 0.035], [0.19, 0.015], [0.4, 0.0], [0.4, -0.14], [0.34, -0.14], [0.2, -0.07], [0.13, -0.045]], 0.046, WOOD)
    .block(0, -0.075, 0.05, 0.012, 0.045, 0.08, BLACK)
    .block(0.034, 0.015, -0.01, 0.008, 0.035, 0.09, BLACK);
  for (let i = 0; i < 4; i++) { // рёбра на цевье и патроны сбоку
    shape.block(0, -0.024, -0.265 - i * 0.043, 0.07, 0.064, 0.012, BLACK);
    shape.tube([-0.042, -0.03, 0.06 - i * 0.032], [-0.042, 0.035, 0.06 - i * 0.032], 0.012, RED);
  }
  return shape;
}

function sniper() {
  return createShape()
    .block(0, 0, 0.0, 0.06, 0.075, 0.34, GUNMETAL)
    .profile([[-0.36, -0.01], [-0.36, -0.055], [-0.05, -0.07], [0.12, -0.065], [0.16, -0.16], [0.21, -0.16], [0.21, -0.075],
      [0.42, -0.13], [0.42, 0.02], [0.24, 0.025], [0.16, -0.005]], 0.056, OLIVE)
    .tube([0, 0.015, -0.16], [0, 0.015, -0.76], 0.018, BLACK, 0.014)
    .block(0, 0.015, -0.81, 0.044, 0.036, 0.1, BLACK)
    .block(0, -0.09, -0.06, 0.04, 0.07, 0.09, BLACK)
    .tube([0, 0.095, -0.17], [0, 0.095, 0.13], 0.021, BLACK)
    .tube([0, 0.095, -0.15], [0, 0.095, -0.25], 0.022, BLACK, 0.034)
    .tube([0, 0.095, 0.1], [0, 0.095, 0.17], 0.022, BLACK, 0.028)
    .tube([0, 0.095, -0.03], [0, 0.135, -0.03], 0.014, GUNMETAL)
    .block(0, 0.055, -0.1, 0.03, 0.05, 0.03, GUNMETAL)
    .block(0, 0.055, 0.06, 0.03, 0.05, 0.03, GUNMETAL)
    .tube([0.03, 0.01, 0.09], [0.085, -0.03, 0.1], 0.008, STEEL)
    .tube([0.078, -0.025, 0.1], [0.1, -0.04, 0.102], 0.015, BLACK)
    .tube([-0.02, -0.055, -0.33], [-0.03, -0.075, -0.56], 0.008, STEEL)
    .tube([0.02, -0.055, -0.33], [0.03, -0.075, -0.56], 0.008, STEEL);
}

function knife() {
  const shape = createShape()
    .profile([[-0.03, 0.03], [-0.29, 0.03], [-0.4, -0.012], [-0.31, -0.034], [-0.03, -0.034]], 0.012, STEEL, { bevel: 0.004 })
    .profile([[-0.06, 0.012], [-0.26, 0.012], [-0.26, 0.002], [-0.06, 0.002]], 0.016, GUNMETAL)
    .block(0, 0, -0.015, 0.034, 0.12, 0.025, BLACK)
    .block(0, -0.002, 0.095, 0.036, 0.056, 0.2, BLACK)
    .block(0, -0.002, 0.2, 0.04, 0.062, 0.025, GUNMETAL);
  for (let i = 0; i < 5; i++) shape.block(0, -0.002, 0.03 + i * 0.034, 0.041, 0.061, 0.012, GUNMETAL);
  for (let i = 0; i < 4; i++) shape.block(0, 0.031, -0.06 - i * 0.026, 0.01, 0.012, 0.012, BLACK); // зубцы на обухе
  return shape;
}
