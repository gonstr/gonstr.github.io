// Filtered noise, cloth rustle, and short resonances. Audio starts on a gesture.
export function woodsAudio() {
  const ctx = new AudioContext();
  const music = ctx.createGain();
  const effects = ctx.createGain();
  music.connect(ctx.destination);
  effects.connect(ctx.destination);
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = () => {
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    return s;
  };
  // A slow original eight-bar piece. Schedule the notes on the audio clock
  // so animation frame rate doesn't affect timing.
  const bars = [
    [50, 57, 64, 66, 73, 69],
    [47, 54, 62, 66, 69, 66],
    [43, 50, 59, 62, 69, 71],
    [45, 52, 59, 64, null, null],
    [42, 49, 57, 61, 64, 69],
    [43, 50, 59, 62, 71, 74],
    [45, 52, 62, 64, 69, 64],
    [50, 57, 61, 66, null, null],
  ];
  const piano = ctx.createPeriodicWave(new Float32Array(5), new Float32Array([0, 1, 0.26, 0.087, 0.03]));
  const room = ctx.createDelay(1);
  room.delayTime.value = 0.42;
  const wet = ctx.createGain();
  wet.gain.value = 0.14;
  room.connect(wet).connect(music);
  function note(key, at, level, duration, soft = false) {
    const source = ctx.createOscillator(),
      amp = ctx.createGain();
    if (!soft) source.setPeriodicWave(piano);
    source.frequency.value = 440 * 2 ** ((key - 69) / 12);
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(level, at + (soft ? 0.7 : 0.034));
    amp.gain.exponentialRampToValueAtTime(0.00001, at + duration);
    source.connect(amp);
    amp.connect(music);
    amp.connect(room);
    source.start(at);
    source.stop(at + duration);
  }
  let bar = 0,
    next = 0.08,
    bird = 9;
  function schedule() {
    const now = ctx.currentTime;
    if (next < now) next = now + 0.05;
    if (next < now + 0.9) {
      const [bass, fifth, third, top, a, b] = bars[bar % bars.length];
      note(bass, next, 0.033, 7.6, true);
      note(fifth, next + 0.52, 0.019, 5.6);
      note(third, next + 1.26, 0.016, 5);
      note(top, next + 1.86, 0.018, 4.5);
      if (a && bar % 16 < 8) {
        note(a, next + 2.83, 0.016, 4.6);
        note(b, next + 3.66, 0.013, 4.2);
      }
      next += 5.4;
      bar++;
    }
    if (now >= bird) {
      const pitch = 1750 + Math.random() * 800;
      burst(pitch, pitch * 1.34, 0.26, 0.007, 0, true);
      burst(pitch * 1.23, pitch * 0.87, 0.32, 0.005, 0.18, true);
      if (Math.random() < 0.5) burst(pitch, pitch * 1.14, 0.2, 0.004, 0.52, true);
      bird = now + 19 + Math.random() * 24;
    }
  }
  schedule();
  const clock = setInterval(schedule, 350);
  function burst(freq, end, length, level, delay = 0, tone = false) {
    const src = tone ? ctx.createOscillator() : noise();
    const f = ctx.createBiquadFilter(),
      gain = ctx.createGain(),
      t = ctx.currentTime + delay;
    const param = tone ? src.frequency : f.frequency;
    f.frequency.value = 12000;
    param.setValueAtTime(freq, t);
    param.exponentialRampToValueAtTime(end, t + length);
    gain.gain.setValueAtTime(0.00001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + Math.min(0.045, length * 0.13));
    gain.gain.exponentialRampToValueAtTime(0.00001, t + length);
    src.connect(f).connect(gain).connect(effects);
    src.start(t);
    src.stop(t + length);
  }
  return {
    resume() {
      ctx.resume();
    },
    setMusic(on) {
      music.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.025);
    },
    setEffects(on) {
      effects.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.025);
    },
    close() {
      clearInterval(clock);
      ctx.close();
    },
    play(event) {
      switch (event) {
        case 'perfect':
          burst(880, 880, 0.34, 0.052, 0, true);
          burst(1109, 1109, 0.42, 0.045, 0.06, true);
          burst(1319, 1319, 0.72, 0.038, 0.12, true);
          break;
        case 'challenge':
          burst(660, 660, 0.52, 0.048, 0, true);
          burst(988, 988, 0.86, 0.038, 0.105, true);
          break;
        case 'open':
          burst(520, 3900, 0.46, 0.14);
          burst(1500, 640, 0.28, 0.08, 0.12);
          break;
        case 'close':
          burst(2400, 380, 0.43, 0.12);
          burst(210, 78, 0.26, 0.12, 0.12, true);
          break;
        case 'pick':
          burst(2800, 820, 0.21, 0.1);
          burst(560, 300, 0.11, 0.042, 0.055, true);
          break;
        case 'throw':
          burst(540, 3200, 0.52, 0.19);
          break;
        case 'brush':
          burst(4200, 950, 0.53, 0.12);
          break;
        case 'rock':
        case 'metal':
          burst(3700, 400, 0.12, 0.18);
          burst(event === 'metal' ? 1150 : 660, 455, 0.18, 0.062, 0, true);
          break;
        case 'trunk':
        case 'branch':
          burst(1200, 180, 0.22, 0.24);
          burst(event === 'branch' ? 450 : 225, 108, 0.17, 0.088, 0, true);
          break;
        case 'chain-out':
        case 'Chains!':
          for (let i = 0; i < (event === 'chain-out' ? 6 : 16); i++) {
            const f = 950 + Math.random() * 3400;
            burst(f, f * 0.986, 0.34, 0.023, i * 0.016, true);
          }
          break;
        default:
          burst(610, 140, 0.22, 0.22);
      }
    },
  };
}
