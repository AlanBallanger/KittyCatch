// Musique douce du salon (CC0, voir public/sounds/CREDITS.txt). Ne démarre qu'après un geste de l'utilisateur (règle des navigateurs).
let el: HTMLAudioElement | null = null, on = true, wanted = false, fade = 0;
const VOL = 0.32;

function audio() {
  if (!el) { el = new Audio(`${import.meta.env.BASE_URL}sounds/salon.mp3`); el.loop = true; el.preload = 'none'; el.volume = 0; }
  return el;
}
function ramp(to: number, then?: () => void) {
  cancelAnimationFrame(fade);
  const a = audio(), from = a.volume, t0 = performance.now(), d = 900;
  const step = () => { const k = Math.min(1, (performance.now() - t0) / d); a.volume = from + (to - from) * k; if (k < 1) fade = requestAnimationFrame(step); else then?.(); };
  step();
}
function apply() {
  const a = audio();
  if (wanted && on && document.visibilityState === 'visible') { void a.play().then(() => ramp(VOL)).catch(() => { /* pas encore de geste : on réessaiera au prochain toucher */ }); }
  else if (!a.paused) ramp(0, () => a.pause());
}
/** Le salon est à l'écran (true) ou non. */
export function salonMusic(v: boolean) { wanted = v; apply(); }
export function setMusic(v: boolean) { on = v; apply(); }
// premier toucher n'importe où : débloque la lecture si le salon attendait
document.addEventListener('pointerdown', () => { if (wanted && on && el?.paused !== false) apply(); }, { passive: true });
document.addEventListener('visibilitychange', apply);
