// Качество картинки на телефоне: если кадров не хватает, рисуем мельче и реже обновляем тени.
const LEVELS = [
  { pixelRatio: 1.5, shadowEvery: 1 },
  { pixelRatio: 1.25, shadowEvery: 2 },
  { pixelRatio: 1, shadowEvery: 2 },
  { pixelRatio: 0.75, shadowEvery: 3 },
];
const SLOW_FRAME = 1 / 27;  // секунды. Ровные 30 кадров бывают из-за экономии заряда: мельчить картинку тогда бесполезно
const CHECK_TIME = 1.5;     // решаем по среднему за это время

export function createQuality(renderer) {
  let level = -1; // −1 — компьютер, ничего не меняем
  let time = 0;
  let frames = 0;
  let count = 0;
  let wasLong = false;

  function apply() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, LEVELS[level].pixelRatio));
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    time = frames = 0;
  }

  return {
    get level() { return level; },
    setTouch(touch) {
      if (touch && level < 0) {
        level = 0;
        apply();
      } else if (!touch && level >= 0) { // на том же устройстве взяли мышь
        level = -1;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.shadowMap.autoUpdate = true;
      }
    },
    // elapsed — настоящее время кадра. Одиночная долгая заминка не считается, а несколько подряд — уже да.
    update(elapsed) {
      if (level < 0) return;
      if (++count % LEVELS[level].shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
      const long = elapsed > 0.25;
      const single = long && !wasLong;
      wasLong = long;
      if (single) return;
      time += elapsed;
      frames += 1;
      if (time < CHECK_TIME) return;
      const slow = time / frames > SLOW_FRAME;
      time = frames = 0;
      if (slow && level < LEVELS.length - 1) {
        level += 1;
        apply();
      }
    },
  };
}
