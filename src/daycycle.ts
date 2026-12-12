// Journée du salon : une horloge de jeu indépendante de l'heure réelle.
// Une journée complète dure 16 minutes réelles (40 s par heure de jeu) ; la même pour tous les écrans, et elle continue app fermée.
export const REAL_MS_PER_GAME_MIN = 40_000 / 60;
const EPOCH = Date.UTC(2026, 0, 1);
const START_MIN = 8 * 60; // à l'époque de référence, il est 8 h

/** Minutes de jeu écoulées depuis minuit (0 à 1439,99). */
export function gameMinutes(now = Date.now()): number {
  return (((now - EPOCH) / REAL_MS_PER_GAME_MIN + START_MIN) % 1440 + 1440) % 1440;
}
export function clockText(m = gameMinutes()): string {
  const h = Math.floor(m / 60), mm = Math.floor(m % 60);
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

type RGB = [number, number, number];
interface Key { h: number; sky: RGB; hemi: RGB; hemiI: number; sun: RGB; sunI: number; glass: RGB; night: number }
const hex = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as RGB;
// réglages aux heures clés, interpolés entre eux
const KEYS: Key[] = [
  { h: 0, sky: hex('#2b2f4f'), hemi: hex('#8e9ad8'), hemiI: 0.75, sun: hex('#9fb0ff'), sunI: 0.55, glass: hex('#26305c'), night: 1 },
  { h: 5, sky: hex('#2f3456'), hemi: hex('#95a0dc'), hemiI: 0.8, sun: hex('#a8b4ff'), sunI: 0.6, glass: hex('#2c3766'), night: 1 },
  { h: 6.5, sky: hex('#f3c7b8'), hemi: hex('#ffd9c8'), hemiI: 1.45, sun: hex('#ffb98a'), sunI: 1.6, glass: hex('#ffc9a8'), night: 0.25 },
  { h: 8, sky: hex('#f2e3cf'), hemi: hex('#e4f2ff'), hemiI: 1.9, sun: hex('#fff1d8'), sunI: 2.3, glass: hex('#cfe8ff'), night: 0 },
  { h: 17, sky: hex('#f2e3cf'), hemi: hex('#e4f2ff'), hemiI: 1.9, sun: hex('#fff1d8'), sunI: 2.3, glass: hex('#cfe8ff'), night: 0 },
  { h: 19, sky: hex('#f0bf9c'), hemi: hex('#ffd2b0'), hemiI: 1.5, sun: hex('#ff9f6b'), sunI: 1.7, glass: hex('#ff9e7a'), night: 0.3 },
  { h: 21, sky: hex('#3a3a62'), hemi: hex('#9aa2d8'), hemiI: 0.85, sun: hex('#a8b0f0'), sunI: 0.65, glass: hex('#2f3a6c'), night: 1 },
  { h: 24, sky: hex('#2b2f4f'), hemi: hex('#8e9ad8'), hemiI: 0.75, sun: hex('#9fb0ff'), sunI: 0.55, glass: hex('#26305c'), night: 1 },
];
export interface Ambience { sky: RGB; hemi: RGB; hemiI: number; sun: RGB; sunI: number; glass: RGB; night: number }

export function ambience(m = gameMinutes()): Ambience {
  const h = m / 60;
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i], b = KEYS[i + 1], t0 = (h - a.h) / (b.h - a.h), t = t0 * t0 * (3 - 2 * t0);
  const L = (x: number, y: number) => x + (y - x) * t, C = (x: RGB, y: RGB): RGB => [L(x[0], y[0]), L(x[1], y[1]), L(x[2], y[2])];
  return { sky: C(a.sky, b.sky), hemi: C(a.hemi, b.hemi), hemiI: L(a.hemiI, b.hemiI), sun: C(a.sun, b.sun), sunI: L(a.sunI, b.sunI), glass: C(a.glass, b.glass), night: L(a.night, b.night) };
}

/** Nuit noire (les chats dorment presque tout le temps). */
export const isNight = (m = gameMinutes()) => m < 6 * 60 || m >= 21 * 60 + 30;
