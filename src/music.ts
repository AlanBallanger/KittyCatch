// Musique douce de la maison : un morceau par pièce, fondu enchaîné quand on change de pièce (voir public/sounds/CREDITS.txt).
// Ne démarre qu'après un geste de l'utilisateur (règle des navigateurs).
type Room = 'salon' | 'cuisine' | 'chambre';
const FILES: Record<Room, string> = { salon: 'salon.mp3', cuisine: 'cuisine.mp3', chambre: 'chambre.mp3' };
const VOL = 0.32;
const els = new Map<Room, HTMLAudioElement>(), fades = new Map<Room, number>();
let on = true, wanted = false, room: Room = 'salon';

function audio(r: Room) {
  let a = els.get(r);
  if (!a) { a = new Audio(`${import.meta.env.BASE_URL}sounds/${FILES[r]}`); a.loop = true; a.preload = 'none'; a.volume = 0; els.set(r, a); }
  return a;
}
function ramp(r: Room, to: number, then?: () => void) {
  cancelAnimationFrame(fades.get(r) ?? 0);
  const a = audio(r), from = a.volume, t0 = performance.now(), d = 1400;
  const step = () => { const k = Math.min(1, (performance.now() - t0) / d); a.volume = from + (to - from) * k; if (k < 1) fades.set(r, requestAnimationFrame(step)); else then?.(); };
  step();
}
function apply() {
  const live = wanted && on && document.visibilityState === 'visible';
  (Object.keys(FILES) as Room[]).forEach((r) => {
    if (live && r === room) { const a = audio(r); void a.play().then(() => ramp(r, VOL)).catch(() => { /* pas encore de geste : on réessaiera au prochain toucher */ }); }
    else { const a = els.get(r); if (a && !a.paused) ramp(r, 0, () => a.pause()); }
  });
}
/** La maison est à l'écran (true) ou non. */
export function salonMusic(v: boolean) { wanted = v; apply(); }
/** La pièce visible a changé : on passe au morceau de cette pièce. */
export function roomMusic(r: Room) { if (r !== room) { room = r; apply(); } }
export function setMusic(v: boolean) { on = v; apply(); }
// premier toucher n'importe où : débloque la lecture si la maison attendait
document.addEventListener('pointerdown', () => { if (wanted && on && els.get(room)?.paused !== false) apply(); }, { passive: true });
document.addEventListener('visibilitychange', apply);
