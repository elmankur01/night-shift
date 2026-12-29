// Правила игры: волны, счёт, урон игроку, рекорд и начало с нуля.

export const MAX_ROBOTS = 10; // больше не бывает ни в волне, ни на арене
const WAVE_BREAK = 5;       // секунды между волнами
const SPAWN_INTERVAL = 0.4; // роботы волны появляются по одному
// Пауза между зарядами разных роботов: на первой волне целая секунда, дальше короче.
const FIRST_ATTACK_GAP = 1;
const ATTACK_GAP_STEP = 0.08;
const MIN_ATTACK_GAP = 0.5;
// И сам робот с каждой волной отдыхает между выстрелами меньше.
const PAUSE_STEP = 0.06;
const MIN_PAUSE = 0.5;
const POINTS_PER_ROBOT = 100;
const DAMAGE_GLOW_TIME = 1;
const SCORE_ROLL_SPEED = 7;  // как быстро цифры догоняют счёт
const GAIN_TIME = 1;         // сколько видно «+100»

export function createGame({ player, weapon, robots, screen, sounds, onGameOver }) {
  let wave = 0;
  let score = 0;
  let waiting = 0;   // роботы волны, которые ещё не появились
  let spawnIn = 0;
  let breakLeft = 0;
  let hits = [];        // недавние попадания: откуда прилетело и насколько ещё видно
  let shownScore = 0;   // счёт на экране догоняет настоящий
  let gain = 0;         // очки, набранные подряд, для надписи «+100»
  let gainLeft = 0;
  let over = false;
  let recordKey = '';
  let waveSize = 5;

  function start() {
    robots.clear();
    player.reset();
    weapon.reset();
    score = shownScore = gain = gainLeft = 0;
    hits = [];
    over = false;
    showDamage();
    beginWave(1);
  }

  function beginWave(number) {
    wave = number;
    waiting = waveSize; // волны одного размера, сложнее их делает темп стрельбы
    spawnIn = 0;
    breakLeft = 0;
    robots.setPace({
      gap: Math.max(FIRST_ATTACK_GAP - ATTACK_GAP_STEP * (number - 1), MIN_ATTACK_GAP),
      pause: Math.max(1 - PAUSE_STEP * (number - 1), MIN_PAUSE),
    });
    report();
  }

  function report() {
    screen.setStatus({
      health: player.health,
      wave,
      score: shownScore,
      target: score,
      gain,
      gainPart: gainLeft / GAIN_TIME,
      nextWaveIn: Math.ceil(breakLeft),
    });
  }

  function update(dt) {
    if (over) return;
    for (const hit of hits) hit.level -= dt / DAMAGE_GLOW_TIME;
    hits = hits.filter((hit) => hit.level > 0);
    showDamage();
    shownScore += (score - shownScore) * (1 - Math.exp(-SCORE_ROLL_SPEED * dt));
    if (score - shownScore < 0.5) shownScore = score;
    gainLeft = Math.max(gainLeft - dt, 0);

    if (breakLeft > 0) {
      breakLeft -= dt;
      if (breakLeft <= 0) beginWave(wave + 1);
    } else if (waiting > 0) {
      spawnIn -= dt;
      if (spawnIn <= 0 && robots.spawn()) {
        waiting -= 1;
        spawnIn = SPAWN_INTERVAL;
      }
    } else if (robots.count === 0) {
      breakLeft = WAVE_BREAK;
    }
    report();
  }

  // Край экрана краснеет со стороны стрелка. Игрок повернулся — край сменился.
  function showDamage() {
    const edges = { front: 0, right: 0, back: 0, left: 0 };
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    for (const { x, z, level } of hits) {
      const forward = -x * sin - z * cos;
      const right = x * cos - z * sin;
      edges.front = Math.max(edges.front, forward * level);
      edges.back = Math.max(edges.back, -forward * level);
      edges.right = Math.max(edges.right, right * level);
      edges.left = Math.max(edges.left, -right * level);
    }
    screen.setDamage(edges);
  }

  function robotDestroyed() {
    score += POINTS_PER_ROBOT;
    gain = gainLeft > 0 ? gain + POINTS_PER_ROBOT : POINTS_PER_ROBOT;
    gainLeft = GAIN_TIME;
    report();
  }

  // direction — в какую сторону от игрока стоял стрелок
  function playerHit(damage, direction) {
    if (over) return;
    player.takeDamage(damage);
    const length = Math.hypot(direction.x, direction.z) || 1;
    hits.push({ x: direction.x / length, z: direction.z / length, level: 1 });
    sounds.play('playerHit');
    showDamage();
    report();
    if (player.health === 0) finish();
  }

  function finish() {
    over = true;
    sounds.play('gameOver');
    screen.showResult({ score, wave, ...updateRecord() });
    onGameOver();
  }

  function updateRecord() {
    const previous = readRecord(recordKey);
    const isRecord = score > previous;
    if (isRecord) saveRecord(recordKey, score);
    return { record: Math.max(score, previous), isRecord };
  }

  return {
    start,
    update,
    robotDestroyed,
    playerHit,
    updateRecord,
    // Рекорд свой у каждой арены и каждого числа роботов: иначе их нечестно сравнивать.
    setup({ record, robotCount }) {
      waveSize = Math.min(Math.max(Math.round(robotCount) || 1, 1), MAX_ROBOTS);
      recordKey = `${record}-robots-${waveSize}`;
    },
  };
}

// localStorage бывает запрещён настройками браузера: тогда играем без рекорда.
function readRecord(key) {
  try {
    const value = Number(localStorage.getItem(key));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function saveRecord(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch { /* рекорд просто не сохранится */ }
}
