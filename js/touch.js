// Управление касаниями: слева джойстик, справа обзор пальцем, поверх — кнопки.
// Каждый палец ведётся отдельно, поэтому можно идти, смотреть и стрелять одновременно.

const STICK_RADIUS = 50;      // пикселей от центра до полного шага
const DEAD_ZONE = 0.12;
const RUN_AT = 1.25;          // палец вышел за край джойстика — бег
const TURN_PER_PIXEL = 0.005; // радиан

export function createTouchControls({ player, weapon, onPause }) {
  const byId = (id) => document.getElementById(id);
  const root = byId('touch');
  const stick = byId('touch-stick');
  const knob = byId('touch-knob');
  const releases = []; // как отпустить каждый элемент, если игра встала на паузу

  // Следит за одним пальцем на элементе от касания до отпускания.
  function track(element, { start, move, end }) {
    let finger = null;
    let x = 0;
    let y = 0;
    function release() {
      if (finger === null) return;
      finger = null;
      element.classList.remove('pressed');
      end?.();
    }
    element.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (finger !== null || !event.isPrimary && event.pointerType === 'mouse') return;
      finger = event.pointerId;
      x = event.clientX;
      y = event.clientY;
      try {
        element.setPointerCapture(finger);
      } catch { /* палец уже подняли */ }
      element.classList.add('pressed');
      start?.(x, y);
    });
    element.addEventListener('pointermove', (event) => {
      if (event.pointerId !== finger) return;
      move?.(event.clientX, event.clientY, event.clientX - x, event.clientY - y);
      x = event.clientX;
      y = event.clientY;
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      element.addEventListener(type, (event) => {
        if (event.pointerId === finger) release();
      });
    }
    releases.push(release);
  }

  const look = (x, y, dx, dy) => player.turn(dx * TURN_PER_PIXEL, dy * TURN_PER_PIXEL);

  // Джойстик появляется там, куда лёг палец.
  let centerX = 0;
  let centerY = 0;
  track(byId('touch-move'), {
    start(x, y) {
      centerX = x;
      centerY = y;
      stick.style.left = `${x}px`;
      stick.style.top = `${y}px`;
      stick.classList.add('active');
    },
    move(x, y) {
      const dx = (x - centerX) / STICK_RADIUS;
      const dy = (y - centerY) / STICK_RADIUS;
      const length = Math.hypot(dx, dy);
      const limit = Math.max(length, 1);
      const running = length > RUN_AT;
      const on = length > DEAD_ZONE;
      player.setStick(on ? dx / limit : 0, on ? dy / limit : 0, running);
      knob.style.transform = `translate(${dx / limit * STICK_RADIUS}px, ${dy / limit * STICK_RADIUS}px)`;
      stick.classList.toggle('running', running);
    },
    end() {
      player.setStick(0, 0, false);
      knob.style.transform = '';
      stick.style.left = stick.style.top = '';
      stick.classList.remove('active', 'running');
    },
  });

  track(byId('touch-look'), { move: look });
  // Не отрывая палец от «огня», можно доводить прицел.
  track(byId('touch-fire'), {
    start: () => weapon.setTrigger(true),
    move: look,
    end: () => weapon.setTrigger(false),
  });
  track(byId('touch-jump'), {
    start: () => player.setJump(true),
    move: look,
    end: () => player.setJump(false),
  });
  track(byId('touch-reload'), { start: weapon.reload, move: look });
  track(byId('touch-scope'), { start: weapon.toggleScope, move: look });

  for (const slot of byId('weapons').children) {
    slot.addEventListener('pointerdown', (event) => {
      if (root.hidden) return;
      event.preventDefault();
      weapon.selectSlot([...slot.parentNode.children].indexOf(slot));
    });
  }
  // Не click: пока другой палец на джойстике, браузер его не присылает.
  track(byId('touch-pause'), { start: onPause });

  // Долгое нажатие и щипок не должны открывать меню или менять масштаб страницы.
  byId('hud').addEventListener('contextmenu', (event) => event.preventDefault());
  document.addEventListener('gesturestart', (event) => {
    if (!root.hidden) event.preventDefault();
  });

  function release() {
    for (const letGo of releases) letGo();
  }

  return {
    release,
    setActive(active) {
      if (!active) release();
      root.hidden = !active;
    },
  };
}
