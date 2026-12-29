// Экран: стартовое меню, пауза, итог игры и показатели поверх арены.

import { WEAPONS } from './weapon.js';

export function createScreen({ onPlay, onResume, onRestart, onMenu, onArena }) {
  const start = document.getElementById('start-screen');
  const pause = document.getElementById('pause-screen');
  const hud = document.getElementById('hud');
  const ammoCount = document.getElementById('ammo-count');
  const ammoSize = document.getElementById('ammo-size');
  const ammoNote = document.getElementById('ammo-note');
  const playButton = document.getElementById('play-button');
  const resumeButton = document.getElementById('resume-button');
  const over = document.getElementById('over-screen');
  const restartButton = document.getElementById('restart-button');
  const byId = (id) => document.getElementById(id);
  const damageEdges = Object.fromEntries(['front', 'right', 'back', 'left'].map((side) => [side, byId(`damage-${side}`)]));
  const calmMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const RESTART_GUARD_MS = 700; // игрок мог ещё стрелять, когда появилась кнопка
  let overShownAt = 0;
  const lockErrors = document.querySelectorAll('.lock-error');

  // Пока другой палец лежит на экране, браузер не присылает click: ловим и поднятый второй палец.
  function onPress(button, action) {
    button.addEventListener('click', action);
    button.addEventListener('pointerup', (event) => {
      if (event.pointerType !== 'touch' || event.isPrimary || button.disabled) return;
      if (button.contains(document.elementFromPoint(event.clientX, event.clientY))) action();
    });
  }

  onPress(playButton, onPlay);
  onPress(resumeButton, onResume);
  let touch = false; // управление касаниями

  onPress(restartButton, () => {
    if (performance.now() - overShownAt > RESTART_GUARD_MS) onRestart();
  });

  const menuButton = byId('menu-button');
  onPress(menuButton, () => {
    if (performance.now() - overShownAt > RESTART_GUARD_MS) onMenu();
  });

  const pauseMenuButton = byId('pause-menu-button');
  onPress(pauseMenuButton, onMenu);

  const arenaInputs = [...document.querySelectorAll('input[name="arena"]')];
  for (const input of arenaInputs) input.addEventListener('change', () => onArena(input.value));

  const robotInput = byId('robot-count');
  function showRobotCount() {
    const { value, min, max } = robotInput;
    byId('robot-count-value').textContent = value;
    robotInput.style.setProperty('--part', (value - min) / (max - min)); // закрашенная часть дорожки
  }
  robotInput.addEventListener('input', showRobotCount);
  showRobotCount();

  const slots = WEAPONS.map(({ name }, i) => {
    const slot = document.createElement('li');
    const key = document.createElement('kbd');
    key.textContent = i + 1;
    slot.append(key, name);
    byId('weapons').append(slot);
    return slot;
  });

  // Страница меняется, только когда изменилось само значение.
  function setText(id, value) {
    const element = byId(id);
    if (element.textContent !== String(value)) element.textContent = value;
  }

  // Счёт — барабаны с цифрами, как у счётчика пробега.
  const drums = [];
  let drawnScore = null;

  function drawScore(value, target) {
    if (calmMotion.matches) value = target;
    if (value === drawnScore) return;
    drawnScore = value;
    const box = byId('score');
    const length = String(Math.floor(value)).length;
    while (drums.length < length) {
      const drum = document.createElement('span');
      const strip = document.createElement('span');
      strip.textContent = '0\n1\n2\n3\n4\n5\n6\n7\n8\n9\n0';
      drum.append(strip);
      box.prepend(drum); // drums[0] — единицы, поэтому новые разряды слева
      drums.push(drum);
    }
    while (drums.length > length) drums.pop().remove();
    let turn = value; // на сколько цифр провернулся барабан
    for (const drum of drums) {
      const digit = Math.floor(turn);
      drum.firstChild.style.transform = `translateY(${-(turn % 10)}em)`;
      // Следующий барабан трогается, только когда этот проходит от 9 к 0
      turn = Math.floor(digit / 10) + (digit % 10 === 9 ? turn - digit : 0);
    }
  }

  let ammoState = null;

  function drawAmmoNote() {
    if (!ammoState) return;
    const { ammo, reloading } = ammoState;
    ammoNote.textContent = reloading ? 'Перезарядка…' : ammo === 0 ? (touch ? 'Перезарядите' : 'Нажмите R') : '';
  }

  // Фокус на заголовок, а не на кнопку: иначе зажатый пробел сразу нажал бы её.
  const focusTitle = (section) => section.querySelector('h2').focus({ preventScroll: true });

  function setWaiting(waiting) {
    playButton.disabled = waiting;
    resumeButton.disabled = waiting;
    restartButton.disabled = waiting;
    menuButton.disabled = waiting;
    pauseMenuButton.disabled = waiting;
    robotInput.disabled = waiting;
    for (const input of arenaInputs) input.disabled = waiting; // арену не меняем посреди запуска
  }

  function setLockError(visible) {
    for (const message of lockErrors) message.hidden = !visible;
  }

  return {
    setWaiting,
    setLockError,
    // Браузер может запомнить прошлый выбор, поэтому спрашиваем саму страницу.
    selectedArena: () => arenaInputs.find((input) => input.checked).value,
    robotCount: () => Number(robotInput.value),
    showMenu() {
      pause.hidden = true;
      over.hidden = true;
      hud.hidden = true;
      start.hidden = false;
    },
    showGame() {
      start.hidden = true;
      pause.hidden = true;
      over.hidden = true;
      hud.hidden = false;
    },
    setAmmo({ index, ammo, size, reloading }) {
      slots.forEach((slot, i) => slot.classList.toggle('current', i === index));
      byId('ammo').hidden = byId('touch-reload').hidden = size === null; // у ножа патронов нет
      byId('touch-scope').hidden = !WEAPONS[index].zoom;
      if (size === null) return;
      ammoCount.textContent = ammo;
      ammoSize.textContent = size;
      hud.classList.toggle('empty', ammo === 0 && !reloading);
      ammoState = { ammo, reloading };
      drawAmmoNote();
    },
    setZoom(zoomed) {
      byId('scope').hidden = !zoomed;
      byId('crosshair').hidden = zoomed;
    },
    // score — счёт с дробной частью: по нему крутятся барабаны. gainPart: 1…0
    setStatus({ health, wave, score, target, gain, gainPart, nextWaveIn }) {
      setText('health', health);
      byId('health').classList.toggle('low', health <= 30);
      setText('wave', wave);
      drawScore(score, target);
      setText('score-gain', `+${gain}`);
      const rise = calmMotion.matches ? 0 : (1 - gainPart) * 14;
      byId('score-gain').style.opacity = Math.min(gainPart * 2, 1);
      byId('score-gain').style.transform = `translateY(${-rise}px)`;
      setText('wave-note', nextWaveIn > 0 ? `Волна ${wave + 1} через ${nextWaveIn}` : '');
    },
    // Для каждой стороны: 1 сразу после попадания, 0 — край чистый
    setDamage(edges) {
      for (const [side, level] of Object.entries(edges)) damageEdges[side].style.opacity = level;
    },
    showResult({ score, wave, record, isRecord }) {
      setText('final-score', score);
      setText('final-wave', wave);
      setText('final-record', record);
      byId('new-record').hidden = !isRecord;
      overShownAt = performance.now();
      hud.hidden = true;
      over.hidden = false;
      focusTitle(over);
    },
    showPause() {
      pause.hidden = false;
      focusTitle(pause);
    },
    setTouch(on) {
      touch = on;
      document.body.classList.toggle('touch', on);
      drawAmmoNote();
    },
    // Нет ни захвата мыши, ни сенсорного экрана: играть нечем.
    needComputer() {
      const box = byId('load-error');
      box.textContent = 'Этот браузер не умеет захватывать мышь. Откройте игру в другом.';
      box.hidden = false;
      playButton.disabled = true;
      playButton.textContent = 'Нужен другой браузер';
    },
    ready() {
      byId('load-error').hidden = true; // предупреждение о долгой загрузке больше не нужно
      playButton.disabled = false;
      playButton.textContent = 'Играть';
      playButton.focus({ focusVisible: false, preventScroll: true });
    },
  };
}
