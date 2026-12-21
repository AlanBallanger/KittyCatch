// Radios : une pièce sans radio ne fait pas de musique. Chaque radio a son lecteur (titre, pause, volume, aléatoire, répéter)
// et ne s'entend que dans sa pièce (celle qui est à l'écran), avec un fondu quand on passe d'une pièce à l'autre.
// Ne démarre qu'après un geste de l'utilisateur (règle des navigateurs). Crédits : public/sounds/CREDITS.txt
/** Identifiant d'une radio (le meuble) : chaque radio ne s'entend que dans sa pièce. */
export type Room = string;
export interface Track { id: string; title: string; file: string; price: number }
/** Le premier titre est offert avec la radio, les autres s'achètent dans le lecteur. */
export const TRACKS: Track[] = [
  { id: 'salon', title: 'Ronron lofi', file: 'salon.mp3', price: 0 },
  { id: 'pluie', title: 'Patte de velours', file: 'pluie.mp3', price: 40 },
  { id: 'boite', title: 'Clochette', file: 'boite.mp3', price: 40 },
  { id: 'cuisine', title: 'Croquettes du matin', file: 'cuisine.mp3', price: 60 },
  { id: 'chambre', title: 'Sieste au soleil', file: 'chambre.mp3', price: 60 },
  { id: 'bossa', title: 'Queue qui danse', file: 'bossa.mp3', price: 80 },
];
export type Repeat = 'off' | 'all' | 'one';
export interface RadioState { track: string; on: boolean; vol: number; shuffle: boolean; repeat: Repeat }
export const newRadio = (): RadioState => ({ track: 'salon', on: true, vol: 0.6, shuffle: false, repeat: 'all' });
export const trackOf = (id: string) => TRACKS.find((t) => t.id === id) ?? TRACKS[0];

const MAX = 0.4;                                   // volume maximal réel (les morceaux sont déjà forts)
const els = new Map<Room, HTMLAudioElement>(), fades = new Map<Room, number>();
let radios: Partial<Record<Room, RadioState>> = {}, owned: string[] = ['salon'], master = true, wanted = false, room: Room = '';
let onChange: ((r: Room, s: RadioState) => void) | null = null;

function audio(r: Room, st: RadioState) {
  let a = els.get(r);
  if (!a) {
    a = new Audio(); a.preload = 'none'; a.volume = 0; els.set(r, a);
    a.addEventListener('ended', () => advance(r, true));
    a.addEventListener('timeupdate', () => tick());
  }
  const src = `${import.meta.env.BASE_URL}sounds/${trackOf(st.track).file}`;
  if (a.dataset.id !== st.track) { a.dataset.id = st.track; a.src = src; }
  a.loop = st.repeat === 'one';
  return a;
}
function ramp(r: Room, a: HTMLAudioElement, to: number, then?: () => void) {
  cancelAnimationFrame(fades.get(r) ?? 0);
  const from = a.volume, t0 = performance.now(), d = 900;
  const step = () => { const k = Math.min(1, (performance.now() - t0) / d); a.volume = Math.max(0, Math.min(1, from + (to - from) * k)); if (k < 1) fades.set(r, requestAnimationFrame(step)); else then?.(); };
  step();
}
function apply() {
  const live = wanted && master && document.visibilityState === 'visible';
  new Set<Room>([...els.keys(), ...Object.keys(radios)]).forEach((r) => {
    const st = radios[r];
    if (live && st && st.on && r === room) {
      const a = audio(r, st), v = st.vol * MAX;
      if (a.paused) void a.play().then(() => ramp(r, a, v)).catch(() => { /* pas encore de geste : on réessaiera au prochain toucher */ });
      else ramp(r, a, v);
    } else { const a = els.get(r); if (a && !a.paused) ramp(r, a, 0, () => a.pause()); }
  });
}
/** Titre suivant (ou précédent) parmi les titres possédés. */
export function neighbour(r: Room, dir: 1 | -1, auto = false): string {
  const st = radios[r]; if (!st) return 'salon';
  const list = TRACKS.filter((t) => owned.includes(t.id)).map((t) => t.id), i = Math.max(0, list.indexOf(st.track));
  if (auto && st.repeat === 'one') return st.track;
  if (st.shuffle && list.length > 1) { let n = st.track; while (n === st.track) n = list[Math.floor(Math.random() * list.length)]; return n; }
  const j = i + dir;
  if (j >= list.length) return st.repeat === 'off' && auto ? '' : list[0];
  if (j < 0) return list[list.length - 1];
  return list[j];
}
function advance(r: Room, auto: boolean) {
  const st = radios[r]; if (!st) return;
  const n = neighbour(r, 1, auto);
  if (!n) { update(r, { ...st, on: false }); return; }
  update(r, { ...st, track: n });
}
function update(r: Room, s: RadioState) { radios = { ...radios, [r]: s }; onChange?.(r, s); apply(); tick(); }
/** Change un réglage de la radio d'une pièce (lecture, titre, volume…). */
export function patch(r: Room, p: Partial<RadioState>) { const st = radios[r]; if (st) update(r, { ...st, ...p }); }
export function step(r: Room, dir: 1 | -1) { patch(r, { track: neighbour(r, dir) || radios[r]?.track }); }
export function seek(r: Room, t: number) { const a = els.get(r); if (a && isFinite(a.duration)) a.currentTime = Math.max(0, Math.min(a.duration, t)); tick(); }
export const status = (r: Room) => { const a = els.get(r); return { t: a?.currentTime ?? 0, d: a && isFinite(a.duration) ? a.duration : 0, playing: !!a && !a.paused }; };
const subs = new Set<() => void>();
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
function tick() { subs.forEach((f) => f()); }

/** Radios existantes, titres possédés, interrupteur général (réglages) : tout est renvoyé à chaque changement. */
export function configure(o: { radios: Partial<Record<Room, RadioState>>; owned: string[]; master: boolean; onChange?: (r: Room, s: RadioState) => void }) {
  radios = o.radios; owned = o.owned; master = o.master; if (o.onChange) onChange = o.onChange;
  apply();
}
/** La maison est à l'écran (true) ou non. */
export function salonMusic(v: boolean) { wanted = v; apply(); }
/** La pièce visible a changé : on entend la radio de cette pièce, s'il y en a une. */
export function roomMusic(r: Room) { if (r !== room) { room = r; apply(); } }
// premier toucher n'importe où : débloque la lecture si une radio attendait
document.addEventListener('pointerdown', () => { const st = radios[room]; if (wanted && master && st?.on && els.get(room)?.paused !== false) apply(); }, { passive: true });
document.addEventListener('visibilitychange', apply);
