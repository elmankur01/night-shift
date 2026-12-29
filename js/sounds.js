// Звуковые эффекты. Стрельба и перезарядка — записи из папки sounds (лицензия CC0),
// остальное синтезируется в браузере. Пока запись не загрузилась, её заменяет синтез.
import * as THREE from 'three';

const VOLUME = 0.45;
// Мягкая перегрузка: громкое сжимается, а не обрезается с треском
const DRIVE_CURVE = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 2.2));

// Громкость записей: сами файлы выровнены по пику.
const LEVEL = {
  shot: 1, shotgunShot: 2, sniperShot: 1.7, robotShot: 0.95, reload: 0.4, shell: 0.35, rack: 0.4, bolt: 0.35,
};

// Несколько записей одного выстрела чередуются, чтобы очередь не звучала одинаково.
const RECORDINGS = {
  shot: ['rifle-1', 'rifle-2', 'rifle-3'],
  shotgunShot: ['shotgun-1', 'shotgun-2'],
  sniperShot: ['sniper-1', 'sniper-2'],
  robotShot: ['robot-1', 'robot-2'],
  reloadRifle: ['reload-rifle'],
  shell: ['shell-1', 'shell-2'],
  rack: ['rack'],
  boltOpen: ['bolt-open'],
  boltClose: ['bolt-close'],
};

export function createSounds({ camera }) {
  let context = null;
  let master = null;
  let noiseBuffer = null;
  let echo = null;      // отзвук арены, слышен только у выстрелов
  let echoShape = null;
  let active = false; // на паузе новые звуки не создаются
  const local = new THREE.Vector3();

  // Файлы скачиваются сразу, а распаковать их можно, только когда звук уже включён.
  const files = Object.entries(RECORDINGS).flatMap(([name, list]) => list.map((file) => ({
    name,
    data: fetch(new URL(`../sounds/${file}.mp3`, import.meta.url))
      .then((answer) => (answer.ok ? answer.arrayBuffer() : null))
      .catch(() => null),
  })));
  const takes = {}; // имя → готовые записи
  const lastTake = {};

  function decodeFiles() {
    for (const { name, data } of files) {
      data.then((bytes) => bytes && context.decodeAudioData(bytes)).then((buffer) => {
        if (buffer) (takes[name] ??= []).push({ buffer, start: findStart(buffer) });
      }).catch(() => {}); // не вышло — остаётся синтез
    }
  }

  // Сжатие добавляет тишину в начало файла, а выстрел должен звучать сразу.
  function findStart(buffer) {
    const samples = buffer.getChannelData(0);
    const first = samples.findIndex((value) => Math.abs(value) > 0.02);
    return Math.max(first / buffer.sampleRate - 0.002, 0);
  }

  // Проигрывает запись. Возвращает false, если её нет.
  function record(channel, name, { volume = 1, delay = 0, vary = 0.03, rate = 1, send = 0 } = {}) {
    const list = takes[name];
    if (!list) return false;
    lastTake[name] = ((lastTake[name] ?? -1) + 1) % list.length;
    const { buffer, start } = list[lastTake[name]];
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate * (1 - vary + Math.random() * vary * 2);
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(channel);
    if (send) {
      const toEcho = context.createGain();
      toEcho.gain.value = send;
      gain.connect(toEcho).connect(echo);
    }
    source.start(context.currentTime + delay, start);
    return true;
  }

  // Браузер разрешает звук только после щелчка, поэтому вызывается из кнопки.
  function unlock() {
    const Context = window.AudioContext ?? window.webkitAudioContext;
    if (context || !Context) return;
    context = new Context();
    master = context.createGain();
    master.gain.value = VOLUME;
    const limiter = context.createDynamicsCompressor(); // много звуков сразу не хрипят
    master.connect(limiter).connect(context.destination);

    noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    buildEcho();
    decodeFiles();
    resume();
  }

  function setArena(arena) {
    if (echoShape === arena.echo) return;
    echoShape = arena.echo;
    if (context) buildEcho();
  }

  // Эхо — затухающий шум: в зале длинный и глухой, на улице короткие отскоки от стен.
  function buildEcho() {
    echo?.disconnect();
    const { time, dull, level, slaps } = echoShape;
    const rate = context.sampleRate;
    const buffer = context.createBuffer(2, Math.ceil(rate * time), rate);
    for (let side = 0; side < 2; side++) {
      const samples = buffer.getChannelData(side);
      let smooth = 0;
      for (let i = Math.floor(rate * 0.012); i < samples.length; i++) {
        const t = i / rate;
        smooth += (Math.random() * 2 - 1 - smooth) * (1 - dull);
        let loud = Math.exp(-6 * t / time);
        for (const slap of slaps) if (t > slap + side * 0.006) loud += 1.4 * Math.exp(-(t - slap) * 90) * (1 - slap * 2);
        samples[i] = smooth * loud;
      }
    }
    echo = context.createConvolver();
    echo.buffer = buffer;
    const volume = context.createGain();
    volume.gain.value = level;
    echo.connect(volume).connect(master);
  }

  function resume() {
    active = true;
    context?.resume().catch(() => {});
  }

  function suspend() {
    active = false;
    context?.suspend().catch(() => {});
  }

  // Канал одного звука: чем дальше источник, тем тише; слева и справа слышно по-разному.
  function createChannel(position) {
    const channel = context.createGain();
    if (!position) {
      channel.connect(master);
      return channel;
    }
    local.set(position.x, 1.1, position.z);
    camera.worldToLocal(local);
    const distance = local.length();
    channel.gain.value = 1 / (1 + distance * 0.1);
    const panner = context.createStereoPanner();
    panner.pan.value = distance > 0.5 ? (local.x / distance) * 0.8 : 0;
    channel.connect(panner).connect(master);
    return channel;
  }

  function envelope(channel, volume, start, time, attack) {
    const gain = context.createGain();
    gain.gain.value = 0.0001; // до начала тоже тихо, иначе отложенный звук щёлкает
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + time);
    gain.connect(channel);
    return gain;
  }

  function tone(channel, { type = 'sine', from, to = from, time, volume, delay = 0, attack = 0.005 }) {
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + time);
    oscillator.connect(envelope(channel, volume, start, time, attack));
    oscillator.start(start);
    oscillator.stop(start + time);
  }

  function noise(channel, { filter = 'lowpass', from, to = from, time, volume, delay = 0, attack = 0.003 }) {
    const start = context.currentTime + delay;
    const source = context.createBufferSource();
    source.buffer = noiseBuffer;
    const band = context.createBiquadFilter();
    band.type = filter;
    band.frequency.setValueAtTime(from, start);
    band.frequency.exponentialRampToValueAtTime(to, start + time);
    source.connect(band).connect(envelope(channel, volume, start, time, attack));
    source.start(start, Math.random() * 0.4);
    source.stop(start + time);
  }

  // Удар по железу: призвуки не складываются в ноту, высокие гаснут первыми.
  function metal(channel, { pitch, time, volume, delay = 0 }) {
    const base = pitch * (0.92 + Math.random() * 0.16);
    [[1, 1], [2.76, 0.6], [5.4, 0.35], [8.93, 0.2]].forEach(([ratio, level]) => {
      const from = base * ratio;
      if (from < 12000) tone(channel, { from, time: time / Math.sqrt(ratio), volume: volume * level, delay, attack: 0.001 });
    });
    noise(channel, { filter: 'highpass', from: 2500, time: 0.015, volume: volume * 1.5, delay, attack: 0.0008 });
  }

  // Щелчок механизма: короткий сухой стук и едва слышное железо.
  function click(channel, { from, volume, delay = 0, time = 0.03 }) {
    noise(channel, { filter: 'bandpass', from, to: from * 0.6, time, volume, delay, attack: 0.001 });
    metal(channel, { pitch: from * 0.45, time: 0.05, volume: volume * 0.12, delay });
  }

  // Глухой удар: земля, тело, приклад.
  function thud(channel, { from, time, volume, delay = 0 }) {
    noise(channel, { from, to: from * 0.3, time, volume, delay, attack: 0.002 });
    tone(channel, { from: 85, to: 45, time: time * 0.8, volume: volume * 0.5, delay, attack: 0.004 });
  }

  // Выстрел из слоёв: резкий щелчок, удар, низкий гул пороховых газов и эхо арены.
  // Перегрузка добавляет плотности, поэтому выстрел слышно и на маленьком динамике телефона.
  function gun(channel, { crack, body, boom, drive = 1, send = 1 }) {
    const vary = 0.95 + Math.random() * 0.1; // одинаковые выстрелы подряд режут слух
    const barrel = context.createGain();
    barrel.gain.value = drive;
    const shaper = context.createWaveShaper();
    shaper.curve = DRIVE_CURVE;
    barrel.connect(shaper).connect(channel);
    const toEcho = context.createGain();
    toEcho.gain.value = send;
    channel.connect(toEcho).connect(echo);

    // Щелчок идёт мимо перегрузки: иначе низкий гул его заглушит
    noise(channel, { filter: 'highpass', from: crack.from * vary, time: crack.time, volume: crack.volume, attack: 0.0008 });
    noise(barrel, { from: body.from * vary, to: body.to, time: body.time, volume: body.volume, attack: 0.001 });
    noise(barrel, { filter: 'bandpass', from: 1500 * vary, to: 700, time: body.time * 0.5, volume: body.volume * 1.6, attack: 0.001 });
    // Гул — тоже шум: скользящий вниз тон звучал бы как электронный барабан
    noise(barrel, { from: boom.from * vary, to: boom.from * 0.3, time: boom.time, volume: boom.volume, attack: 0.002 });
  }

  // ---------- Части перезарядки ----------

  function rack(channel, delay) {
    if (record(channel, 'rack', { volume: LEVEL.rack, delay })) return;
    click(channel, { from: 1500, volume: 0.6, delay, time: 0.07 }); // цевьё назад
    click(channel, { from: 2200, volume: 0.6, delay: delay + 0.15, time: 0.05 }); // и вперёд
  }

  function shell(channel, delay) {
    if (record(channel, 'shell', { volume: LEVEL.shell, delay })) return;
    click(channel, { from: 1900, volume: 0.35, delay });
    click(channel, { from: 1400, volume: 0.45, delay: delay + 0.22, time: 0.05 });
  }

  function boltOpen(channel, delay) {
    if (record(channel, 'boltOpen', { volume: LEVEL.bolt, delay })) return;
    click(channel, { from: 2600, volume: 0.45, delay });
    click(channel, { from: 1700, volume: 0.45, delay: delay + 0.08, time: 0.06 });
  }

  function boltClose(channel, delay) {
    if (record(channel, 'boltClose', { volume: LEVEL.bolt, delay })) return;
    click(channel, { from: 2100, volume: 0.5, delay, time: 0.05 });
  }

  const effects = {
    shot(c) {
      if (record(c, 'shot', { volume: LEVEL.shot, send: 0.35 })) return;
      gun(c, {
        crack: { from: 2200, time: 0.045, volume: 0.9 },
        body: { from: 5200, to: 400, time: 0.13, volume: 0.9 },
        boom: { from: 380, time: 0.24, volume: 2.6 },
        send: 0.35, // очередь не должна сливаться в гул
      });
      click(c, { from: 3600, volume: 0.2, delay: 0.055 }); // затвор
    },
    shotgunShot(c) {
      if (record(c, 'shotgunShot', { volume: LEVEL.shotgunShot, send: 0.5 })) return;
      gun(c, {
        crack: { from: 1700, time: 0.09, volume: 2 },
        body: { from: 5000, to: 200, time: 0.36, volume: 1.4 },
        boom: { from: 280, time: 0.5, volume: 4 },
        drive: 1.3,
        send: 0.7,
      });
    },
    // Цевьё и затвор после выстрела — отдельно: их обрывает смена оружия, а сам выстрел дозвучит
    pump(c) {
      rack(c, 0.38);
    },
    bolt(c) {
      boltOpen(c, 0.6);
      boltClose(c, 0.88);
    },
    sniperShot(c) {
      if (record(c, 'sniperShot', { volume: LEVEL.sniperShot, send: 0.6 })) return;
      gun(c, {
        crack: { from: 2600, time: 0.1, volume: 2.3 },
        body: { from: 8000, to: 260, time: 0.38, volume: 1.2 },
        boom: { from: 300, time: 0.6, volume: 4 },
        drive: 1.2,
        send: 1, // раскат после выстрела
      });
    },
    knifeSwing(c) {
      noise(c, { filter: 'bandpass', from: 500, to: 1500, time: 0.17, volume: 0.45, attack: 0.07 });
    },
    knifeWall(c) {
      metal(c, { pitch: 1700, time: 0.12, volume: 0.22, delay: 0.05 });
      noise(c, { filter: 'bandpass', from: 4200, to: 2600, time: 0.09, volume: 0.35, delay: 0.05 });
    },
    weaponSwitch(c) {
      noise(c, { filter: 'bandpass', from: 700, to: 1100, time: 0.12, volume: 0.22, attack: 0.04 }); // шорох ремня
      click(c, { from: 1900, volume: 0.25, delay: 0.14 });
    },
    empty(c) {
      click(c, { from: 2800, volume: 0.4, time: 0.02 });
    },
    // Автомат: магазин вышел, новый встал, затвор. Запись как раз длиной с перезарядку.
    reloadRifle(c) {
      if (record(c, 'reloadRifle', { volume: LEVEL.reload, vary: 0 })) return;
      click(c, { from: 2400, volume: 0.45, delay: 0.15 });
      noise(c, { filter: 'bandpass', from: 1500, to: 800, time: 0.13, volume: 0.35, delay: 0.2, attack: 0.02 });
      thud(c, { from: 900, time: 0.06, volume: 0.45, delay: 1 });
      click(c, { from: 1800, volume: 0.6, delay: 1 });
      click(c, { from: 2700, volume: 0.6, delay: 1.27 });
    },
    // Дробовик: патрон за патроном, потом цевьё
    reloadShotgun(c) {
      for (const delay of [0.08, 0.58, 1.08]) shell(c, delay);
      rack(c, 1.66);
    },
    // Винтовка: затвор открыт, патроны, затвор закрыт
    reloadSniper(c) {
      boltOpen(c, 0.1);
      for (const delay of [0.6, 1.15]) shell(c, delay);
      boltClose(c, 1.95);
    },
    robotHit(c) {
      metal(c, { pitch: 620, time: 0.16, volume: 0.35 });
      noise(c, { filter: 'bandpass', from: 2200, to: 900, time: 0.06, volume: 0.9, attack: 0.001 });
    },
    robotBreak(c) {
      noise(c, { from: 3200, to: 140, time: 0.5, volume: 1.3, attack: 0.002 });
      noise(c, { from: 320, to: 90, time: 0.45, volume: 1.4 });
      // Детали падают вразнобой, каждая тише предыдущей
      let delay = 0.1;
      for (let i = 0; i < 5; i++) {
        metal(c, { pitch: 380 + Math.random() * 900, time: 0.14, volume: 0.24 - i * 0.035, delay });
        delay += 0.08 + Math.random() * 0.11;
      }
    },
    // Робот вскидывает оружие: два щелчка предупреждают о выстреле, даже если он сзади.
    robotCharge(c) {
      click(c, { from: 2300, volume: 1, time: 0.04 });
      click(c, { from: 1700, volume: 1, delay: 0.11, time: 0.05 });
    },
    robotShot(c) {
      if (record(c, 'robotShot', { volume: LEVEL.robotShot, send: 0.4 })) return;
      // Суше и тоньше автомата игрока: свои и чужие выстрелы не спутать
      gun(c, {
        crack: { from: 3000, time: 0.04, volume: 1 },
        body: { from: 3400, to: 700, time: 0.1, volume: 0.6 },
        boom: { from: 520, time: 0.16, volume: 0.6 },
        send: 0.6,
      });
    },
    playerHit(c) {
      thud(c, { from: 1100, time: 0.2, volume: 2 });
      noise(c, { filter: 'bandpass', from: 1300, to: 600, time: 0.09, volume: 1.6, attack: 0.001 });
    },
    // Упал: тело и следом оружие
    gameOver(c) {
      thud(c, { from: 900, time: 0.3, volume: 1.3, delay: 0.12 });
      thud(c, { from: 1200, time: 0.12, volume: 0.8, delay: 0.42 });
      metal(c, { pitch: 540, time: 0.18, volume: 0.14, delay: 0.46 });
    },
  };

  // Возвращает функцию, которая обрывает звук раньше времени.
  function play(name, position = null) {
    if (!context || !active) return () => {};
    const channel = createChannel(position);
    effects[name](channel);
    return () => channel.gain.setTargetAtTime(0, context.currentTime, 0.02);
  }

  return { unlock, resume, suspend, play, setArena };
}
