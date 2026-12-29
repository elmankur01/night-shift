// Звуковые эффекты. Все звуки синтезируются в браузере, готовых файлов и музыки нет.
import * as THREE from 'three';

const VOLUME = 0.45;

export function createSounds({ camera }) {
  let context = null;
  let master = null;
  let noiseBuffer = null;
  let active = false; // на паузе новые звуки не создаются
  const local = new THREE.Vector3();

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
    resume();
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

  const effects = {
    shot(c) {
      noise(c, { from: 5200, to: 500, time: 0.14, volume: 0.6 });
      tone(c, { type: 'triangle', from: 210, to: 60, time: 0.1, volume: 0.5 });
    },
    shotgunShot(c) {
      noise(c, { from: 3800, to: 160, time: 0.38, volume: 1.2 });
      tone(c, { type: 'triangle', from: 140, to: 38, time: 0.28, volume: 0.9 });
      noise(c, { filter: 'bandpass', from: 1300, time: 0.07, volume: 0.5, delay: 0.42 }); // передёрнуть цевьё
      noise(c, { filter: 'bandpass', from: 1900, time: 0.07, volume: 0.5, delay: 0.56 });
    },
    sniperShot(c) {
      noise(c, { from: 7000, to: 220, time: 0.6, volume: 1 });
      tone(c, { type: 'triangle', from: 260, to: 42, time: 0.35, volume: 0.9 });
      noise(c, { filter: 'bandpass', from: 2400, time: 0.06, volume: 0.45, delay: 0.7 }); // затвор
    },
    knifeSwing(c) {
      noise(c, { filter: 'bandpass', from: 900, to: 3200, time: 0.18, volume: 0.5, attack: 0.05 });
    },
    knifeWall(c) {
      tone(c, { type: 'triangle', from: 2100, to: 1500, time: 0.09, volume: 0.3, delay: 0.05 });
    },
    weaponSwitch(c) {
      noise(c, { filter: 'bandpass', from: 1700, time: 0.06, volume: 0.35 });
      noise(c, { filter: 'bandpass', from: 2300, time: 0.05, volume: 0.35, delay: 0.12 });
    },
    empty(c) {
      tone(c, { type: 'square', from: 240, to: 180, time: 0.05, volume: 0.15 });
    },
    reloadStart(c) {
      noise(c, { filter: 'bandpass', from: 1400, time: 0.07, volume: 0.6 });
      tone(c, { type: 'square', from: 260, to: 150, time: 0.09, volume: 0.14, delay: 0.05 });
    },
    reloadEnd(c) {
      noise(c, { filter: 'bandpass', from: 2200, time: 0.06, volume: 0.6 });
      tone(c, { type: 'square', from: 330, to: 520, time: 0.1, volume: 0.15, delay: 0.04 });
    },
    robotHit(c) {
      tone(c, { type: 'triangle', from: 1250, to: 760, time: 0.12, volume: 0.7 });
      tone(c, { type: 'square', from: 1890, to: 1500, time: 0.05, volume: 0.15 });
    },
    robotBreak(c) {
      noise(c, { from: 2600, to: 180, time: 0.5, volume: 1.1 });
      tone(c, { type: 'sawtooth', from: 300, to: 45, time: 0.45, volume: 0.5 });
      [0.12, 0.21, 0.33].forEach((delay, i) => {
        tone(c, { type: 'triangle', from: 900 - i * 160, to: 600 - i * 120, time: 0.09, volume: 0.35, delay });
      });
    },
    // Нарастающий свист полсекунды: слышно, что робот вот-вот выстрелит, даже сзади.
    robotCharge(c) {
      tone(c, { type: 'triangle', from: 280, to: 1150, time: 0.5, volume: 0.65, attack: 0.38 });
    },
    robotShot(c) {
      tone(c, { type: 'square', from: 520, to: 90, time: 0.2, volume: 0.4 });
    },
    playerHit(c) {
      tone(c, { from: 170, to: 55, time: 0.25, volume: 0.9 });
      noise(c, { from: 700, to: 200, time: 0.14, volume: 0.5 });
    },
    waveStart(c) {
      tone(c, { type: 'square', from: 392, time: 0.16, volume: 0.14 });
      tone(c, { type: 'square', from: 392, time: 0.22, volume: 0.14, delay: 0.24 });
    },
    gameOver(c) {
      tone(c, { type: 'sawtooth', from: 330, to: 50, time: 1.1, volume: 0.4 });
      noise(c, { from: 900, to: 90, time: 0.9, volume: 0.4 });
    },
  };

  // Возвращает функцию, которая обрывает звук раньше времени.
  function play(name, position = null) {
    if (!context || !active) return () => {};
    const channel = createChannel(position);
    effects[name](channel);
    return () => channel.gain.setTargetAtTime(0, context.currentTime, 0.02);
  }

  return { unlock, resume, suspend, play };
}
