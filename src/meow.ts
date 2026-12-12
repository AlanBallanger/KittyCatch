// Miaulement synthétisé (Web Audio) : une voix douce (harmoniques qui décroissent, comme des cordes vocales),
// un souffle léger, et trois formants qui glissent pour former le « m-i-a-ou ». Trois variantes : miaou, mew, mrrp.
let ctx: AudioContext | null = null;
let lastAt = 0;
let muted = false;
export const setMuted = (v: boolean) => { muted = v; };

type AC = typeof AudioContext;
const getCtx = (): AudioContext | null => {
  try {
    const C: AC | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: AC }).webkitAudioContext;
    if (!C) return null;
    ctx ??= new C();
    return ctx;
  } catch { return null; }
};

// ---------- vrais sons (CC0, voir public/sounds/CREDITS.txt) ----------
const FILES = { meow: ['meow1', 'meow2', 'meow3', 'meow4', 'meow5'], purr: ['purr'], coin: ['coin'], gift: ['gift'], place: ['place'], success: ['success'], tap: ['tap'] };
export type Sfx = keyof typeof FILES;
const buffers = new Map<string, AudioBuffer>();
let loading = false;
function loadSounds() {
  const c = getCtx(); if (!c || loading) return;
  loading = true;
  Object.values(FILES).flat().forEach((n) => {
    fetch(`${import.meta.env.BASE_URL}sounds/${n}.mp3`).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).then((buf) => buffers.set(n, buf)).catch(() => { /* pas de son : tant pis */ });
  });
}
/** Joue un son (une variante au hasard). rate : vitesse (et hauteur). Renvoie faux s'il n'est pas encore chargé. */
export function sfx(kind: Sfx, { rate = 1, gain = 1 } = {}): boolean {
  const c = getCtx(); if (!c || muted) return false;
  loadSounds();
  const list = FILES[kind].map((n) => buffers.get(n)).filter((b): b is AudioBuffer => !!b);
  if (!list.length) return false;
  if (c.state === 'suspended') void c.resume().catch(() => {});
  const src = c.createBufferSource(), g = c.createGain();
  src.buffer = list[Math.floor(Math.random() * list.length)]; src.playbackRate.value = rate; g.gain.value = gain;
  src.connect(g); g.connect(c.destination); src.start();
  return true;
}

/** À appeler lors d'un geste de l'utilisateur pour autoriser le son (politique des navigateurs). */
export function unlockAudio(): void {
  const c = getCtx();
  if (c && c.state === 'suspended') void c.resume().catch(() => {});
  loadSounds();
}

let voice: PeriodicWave | null = null, noise: AudioBuffer | null = null;
/** Source « glottale » : harmoniques en 1/n^1.3, plus douce qu'une dent de scie. */
const getVoice = (c: AudioContext) => {
  if (voice) return voice;
  const N = 40, re = new Float32Array(N), im = new Float32Array(N);
  for (let n = 1; n < N; n++) im[n] = 1 / Math.pow(n, 1.3);
  return (voice = c.createPeriodicWave(re, im));
};
const getNoise = (c: AudioContext) => {
  if (noise) return noise;
  noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noise;
};
type Key = [number, number];   // [instant (0..1), valeur]
const ramp = (p: AudioParam, t: number, dur: number, keys: Key[]) => {
  p.setValueAtTime(keys[0][1], t);
  keys.slice(1).forEach(([k, v]) => p.linearRampToValueAtTime(v, t + k * dur));
};

/** pitch : ~0,8 (grave) à ~1,3 (aigu). */
export function meow(pitch = 1): void {
  const c = getCtx();
  if (!c || muted) return;
  const now = performance.now();
  if (now - lastAt < 500) return; // pas de rafale
  lastAt = now;
  if (c.state === 'suspended') void c.resume().catch(() => {});
  // un vrai miaulement enregistré, à la voix du chat ; la synthèse ne sert que tant que les sons ne sont pas chargés
  if (sfx('meow', { rate: Math.min(1.35, Math.max(0.8, pitch)) * (0.96 + Math.random() * 0.08), gain: 0.9 })) return;

  const r = Math.random(), kind = r < 0.6 ? 'miaou' : r < 0.85 ? 'mew' : 'mrrp';
  const t = c.currentTime + 0.01, f0 = 610 * pitch * (0.94 + Math.random() * 0.12);
  const dur = kind === 'miaou' ? 0.55 + Math.random() * 0.25 : kind === 'mew' ? 0.24 + Math.random() * 0.1 : 0.34 + Math.random() * 0.08;

  // hauteur : monte puis redescend (le « mi-A-ou »)
  const osc = c.createOscillator(); osc.setPeriodicWave(getVoice(c));
  ramp(osc.frequency, t, dur, kind === 'miaou' ? [[0, f0 * 0.82], [0.35, f0 * 1.22], [0.7, f0 * 1.05], [1, f0 * 0.72]]
    : kind === 'mew' ? [[0, f0 * 1.05], [0.4, f0 * 1.2], [1, f0 * 0.95]] : [[0, f0 * 0.8], [0.6, f0 * 1.15], [1, f0 * 1.0]]);
  const vib = c.createOscillator(), vibG = c.createGain(); vib.frequency.value = 5.5 + Math.random() * 2; vibG.gain.value = f0 * 0.012;
  vib.connect(vibG); vibG.connect(osc.frequency);

  // trois formants en parallèle : m (fermé) → i → a → ou
  const F = (type: 'f1' | 'f2' | 'f3') => {
    const b = c.createBiquadFilter(); b.type = 'bandpass';
    if (type === 'f1') { b.Q.value = 3; ramp(b.frequency, t, dur, kind === 'mew' ? [[0, 350], [0.35, 600], [1, 500]] : [[0, 300], [0.15, 550], [0.4, 950], [1, 420]]); }
    if (type === 'f2') { b.Q.value = 5; ramp(b.frequency, t, dur, kind === 'mew' ? [[0, 2200], [1, 1900]] : [[0, 1800], [0.2, 2100], [0.45, 1500], [1, 850]]); }
    if (type === 'f3') { b.Q.value = 7; b.frequency.value = 3100; }
    return b;
  };
  const mix = c.createGain(), f1 = F('f1'), f2 = F('f2'), f3 = F('f3'), g2 = c.createGain(), g3 = c.createGain();
  g2.gain.value = 0.6; g3.gain.value = 0.18;
  osc.connect(f1); osc.connect(f2); osc.connect(f3); f1.connect(mix); f2.connect(g2); g2.connect(mix); f3.connect(g3); g3.connect(mix);

  // souffle léger, filtré dans les aigus
  const br = c.createBufferSource(); br.buffer = getNoise(c); br.loop = true;
  const bf = c.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 3500; bf.Q.value = 0.8;
  const bg = c.createGain(); bg.gain.value = 0.06; br.connect(bf); bf.connect(bg); bg.connect(mix);

  // enveloppe : attaque douce (le « m »), sommet sur le « a », fin qui se referme (le « ou »)
  const out = c.createGain(), peak = kind === 'mew' ? 0.36 : 0.42;
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(peak * 0.5, t + dur * 0.12);
  out.gain.exponentialRampToValueAtTime(peak, t + dur * 0.38);
  out.gain.exponentialRampToValueAtTime(peak * 0.55, t + dur * 0.8);
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let tail: AudioNode = out;
  if (kind === 'mrrp') {   // « r » roulé : la voix tremble vite au début
    const trem = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    lfo.frequency.value = 28; lg.gain.setValueAtTime(0.45, t); lg.gain.linearRampToValueAtTime(0, t + dur * 0.55);
    trem.gain.value = 0.6; lfo.connect(lg); lg.connect(trem.gain); out.connect(trem); tail = trem;
    lfo.start(t); lfo.stop(t + dur + 0.05);
  }
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
  mix.connect(out); tail.connect(lp); lp.connect(c.destination);
  osc.start(t); vib.start(t); br.start(t);
  osc.stop(t + dur + 0.05); vib.stop(t + dur + 0.05); br.stop(t + dur + 0.05);
}
