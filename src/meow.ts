// Miaulement synthétisé (Web Audio) : une voix « sawtooth » dont la hauteur monte puis redescend,
// passée dans deux filtres de formants qui glissent pour donner le « mi-a-ou ».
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

/** À appeler lors d'un geste de l'utilisateur pour autoriser le son (politique des navigateurs). */
export function unlockAudio(): void {
  const c = getCtx();
  if (c && c.state === 'suspended') void c.resume().catch(() => {});
}

/** pitch : ~0,8 (grave) à ~1,3 (aigu). */
export function meow(pitch = 1): void {
  const c = getCtx();
  if (!c || muted) return;
  const now = performance.now();
  if (now - lastAt < 500) return; // pas de rafale
  lastAt = now;
  if (c.state === 'suspended') void c.resume().catch(() => {});

  const t = c.currentTime, dur = 0.62 + Math.random() * 0.1;
  const f0 = 430 * pitch;

  const osc = c.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(f0 * 0.85, t);
  osc.frequency.linearRampToValueAtTime(f0 * 1.4, t + dur * 0.32);   // « mi-a »
  osc.frequency.exponentialRampToValueAtTime(f0 * 0.7, t + dur);     // « ou »

  const vib = c.createOscillator(), vibG = c.createGain();            // léger vibrato
  vib.frequency.value = 6.5; vibG.gain.value = f0 * 0.018;
  vib.connect(vibG); vibG.connect(osc.frequency);

  const out = c.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(0.32, t + 0.06);
  out.gain.setValueAtTime(0.28, t + dur * 0.55);
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  // deux formants : « i » → « a » → « ou »
  const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 4;
  f1.frequency.setValueAtTime(420, t); f1.frequency.linearRampToValueAtTime(1000, t + dur * 0.35); f1.frequency.linearRampToValueAtTime(480, t + dur);
  const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 5;
  f2.frequency.setValueAtTime(2400, t); f2.frequency.linearRampToValueAtTime(1500, t + dur * 0.35); f2.frequency.linearRampToValueAtTime(900, t + dur);
  const g2 = c.createGain(); g2.gain.value = 0.55;

  osc.connect(f1); osc.connect(f2); f2.connect(g2);
  f1.connect(out); g2.connect(out); out.connect(c.destination);
  osc.start(t); vib.start(t);
  osc.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
}
