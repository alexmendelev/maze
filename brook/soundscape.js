const files = {
  brook: 'brook.mp3',
  nightingale: 'nightingale.mp3',
  blackbird: 'blackbird.mp3',
  frog: 'frog-call.mp3',
};

export function makeSoundscape() {
  let context;
  let master;
  let waterGain;
  let waterFilter;
  let loop;
  let enabled = false;
  let scene = { blocked: false, current: {} };
  const clips = new Map();
  let nextBird = 0;
  let birdTimer;
  let frogTimer;
  let frogVoice;

  function audible() {
    return enabled && !document.hidden && context?.state === 'running';
  }

  function tuneWater() {
    if (!context) return;
    const { blocked, current } = scene;
    const moving = current.left || current.right;
    const level = blocked ? .16 : moving ? (current.left && current.right ? .44 : .53) : .045;
    const cutoff = blocked ? 2300 : moving ? 6200 : 1250;
    waterGain.gain.setTargetAtTime(level, context.currentTime, .27);
    waterFilter.frequency.setTargetAtTime(cutoff, context.currentTime, .27);
  }

  function play(clip, level) {
    const source = context.createBufferSource();
    const volume = context.createGain();
    source.buffer = clip;
    volume.gain.value = level;
    source.connect(volume).connect(master);
    source.start();
    return source;
  }

  function scheduleBird(delay = 2400) {
    if (birdTimer !== undefined || !(clips.has('nightingale') || clips.has('blackbird'))) return;
    birdTimer = setTimeout(() => {
      birdTimer = undefined;
      if (!audible()) return;
      const voices = [clips.get('nightingale'), clips.get('blackbird')].filter(Boolean);
      const clip = voices[nextBird++ % voices.length];
      play(clip, .36 + Math.random() * .14);
      scheduleBird(clip.duration * 1000 + 8500 + Math.random() * 8000);
    }, delay);
  }

  function scheduleFrog(delay = 3800) {
    if (!scene.rescue || frogTimer !== undefined || !clips.has('frog')) return;
    frogTimer = setTimeout(() => {
      frogTimer = undefined;
      croak(.38);
    }, delay);
  }

  function croak(level = .52) {
    if (!audible() || !scene.rescue || !clips.has('frog')) return;
    clearTimeout(frogTimer);
    frogTimer = undefined;
    if (frogVoice) frogVoice.stop();
    const voice = play(clips.get('frog'), level);
    frogVoice = voice;
    voice.onended = () => {
      if (frogVoice === voice) frogVoice = undefined;
    };
    scheduleFrog(10500 + Math.random() * 6500);
  }

  function refresh() {
    if (!context) return;
    const playing = audible();
    master.gain.setTargetAtTime(playing ? .86 : 0, context.currentTime, .05);
    if (!playing) {
      clearTimeout(birdTimer);
      clearTimeout(frogTimer);
      birdTimer = frogTimer = undefined;
      return;
    }
    if (!loop && clips.has('brook')) {
      loop = context.createBufferSource();
      loop.buffer = clips.get('brook');
      loop.loop = true;
      loop.connect(waterFilter);
      loop.start();
    }
    scheduleBird();
    scheduleFrog();
  }

  function resume() {
    if (!enabled || document.hidden) return;
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!context) {
        context = new Audio();
        master = context.createGain();
        master.gain.value = 0;
        master.connect(context.destination);
        waterGain = context.createGain();
        waterGain.gain.value = 0;
        waterFilter = context.createBiquadFilter();
        waterFilter.type = 'lowpass';
        waterFilter.Q.value = .5;
        waterFilter.connect(waterGain).connect(master);
        tuneWater();
        for (const [name, filename] of Object.entries(files)) {
          fetch(new URL('./assets/' + filename, import.meta.url))
            .then(response => {
              if (!response.ok) throw new Error('Audio asset unavailable');
              return response.arrayBuffer();
            })
            .then(data => context.decodeAudioData(data))
            .then(clip => { clips.set(name, clip); refresh(); })
            .catch(() => {});
        }
      }
      if (context.state === 'running') refresh();
      else context.resume().then(refresh).catch(() => {});
    } catch {
      // Sound is optional on devices without Web Audio support.
    }
  }

  function setEnabled(value) {
    enabled = value;
    if (enabled) resume();
    else refresh();
  }

  function setScene(value) {
    scene = value;
    if (!scene.rescue) {
      clearTimeout(frogTimer);
      frogTimer = undefined;
      if (frogVoice) {
        frogVoice.stop();
        frogVoice = undefined;
      }
    }
    tuneWater();
    refresh();
  }

  function chime(notes) {
    if (!audible()) return;
    for (const [index, note] of notes.entries()) {
      const oscillator = context.createOscillator();
      const volume = context.createGain();
      const start = context.currentTime + .11 * index;
      oscillator.frequency.value = note;
      volume.gain.setValueAtTime(.001, start);
      volume.gain.exponentialRampToValueAtTime(.04, start + .04);
      volume.gain.exponentialRampToValueAtTime(.001, start + .32);
      oscillator.connect(volume).connect(master);
      oscillator.start(start);
      oscillator.stop(start + .33);
    }
  }

  function visibilityChanged() {
    if (document.hidden) refresh();
    else resume();
  }

  return { setEnabled, setScene, resume, chime, croak, visibilityChanged };
}
