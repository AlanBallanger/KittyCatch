// Faim et soif : chaque chat a deux jauges (0 à 1) qui se vident en temps réel. Elles ne se voient que presque vides
// (petite icône au-dessus du chat) et dans la fiche du chat. Un chat qui a faim ou soif ne rapporte plus de pièces.
import type { Cat, Meta } from './store';

export type NeedKind = 'f' | 'w';                    // f : faim (croquettes), w : soif (eau)
export const DUR: Record<NeedKind, number> = { f: 3 * 3600e3, w: 2 * 3600e3 };   // une jauge pleine se vide en 3 h / 2 h
export const SEEK = 0.45;                            // sous ce niveau, le chat va de lui-même au bol (s'il y a des portions)
export const LOW = 0.15;                             // « quasi vide » : icône visible, plus de pièces
export const CAPS = [6, 15, 40];                     // portions par gamelle selon son niveau (gamelle, grande gamelle, distributeur)
export const UPGRADE = [0, 60, 200];                 // prix pour atteindre chaque niveau
export const REFILL = 5;                             // prix pour remplir une gamelle

export interface Bowls { food: number; water: number; lf: number; lw: number }
/** État des gamelles (au départ : deux gamelles pleines, offertes). */
export function bowlsOf(m: Meta): Bowls {
  const lf = m.bowls?.lf ?? 0, lw = m.bowls?.lw ?? 0;
  return { food: m.bowls?.food ?? CAPS[lf], water: m.bowls?.water ?? CAPS[lw], lf, lw };
}
export const stockOf = (b: Bowls, k: NeedKind) => (k === 'f' ? b.food : b.water);
export const capOf = (b: Bowls, k: NeedKind) => CAPS[k === 'f' ? b.lf : b.lw];

const clamp = (v: number) => Math.max(0, Math.min(1, v));
export const lastFed = (m: Meta, c: Cat, k: NeedKind) => m.fed?.[c.id]?.[k] ?? c.date;
/** Niveau d'une jauge : 1 = plein, 0 = vide. */
export const levelOf = (m: Meta, c: Cat, k: NeedKind, now = Date.now()) => clamp(1 - (now - lastFed(m, c, k)) / DUR[k]);
export const isLow = (m: Meta, c: Cat, now = Date.now()) => levelOf(m, c, 'f', now) < LOW || levelOf(m, c, 'w', now) < LOW;
export const levelsOf = (m: Meta, cats: Cat[], now = Date.now()) => Object.fromEntries(cats.map((c) => [c.id, { f: levelOf(m, c, 'f', now), w: levelOf(m, c, 'w', now) }]));

/**
 * Met les jauges à jour entre meta.needT et maintenant.
 *  - eat : simule les repas pris pendant l'absence (le chat mange dès qu'il passe sous SEEK, tant qu'il reste des portions) ;
 *    en direct, ce sont les chats du salon qui vont manger, on ne simule pas.
 *  - les chats trop affamés ou assoiffés ne gagnent pas de pièces : leur minuterie de pièces (earnT) est repoussée d'autant.
 */
export function settle(m: Meta, cats: Cat[], now: number, eat: boolean): Meta {
  const from = m.needT ?? now;
  const b = bowlsOf(m);
  const fed: Record<string, { f: number; w: number }> = {};
  // première fois (partie existante) : les chats déjà là démarrent rassasiés
  cats.forEach((c) => { fed[c.id] = m.needT === undefined && !m.fed?.[c.id] ? { f: now, w: now } : { f: lastFed(m, c, 'f'), w: lastFed(m, c, 'w') }; });
  let food = b.food, water = b.water;
  if (eat) {
    for (;;) {
      let best: { c: Cat; k: NeedKind; t: number } | null = null;
      for (const c of cats) for (const k of ['f', 'w'] as NeedKind[]) {
        if ((k === 'f' ? food : water) <= 0) continue;
        const t = fed[c.id][k] + (1 - SEEK) * DUR[k];
        if (t <= now && (!best || t < best.t)) best = { c, k, t };
      }
      if (!best) break;
      fed[best.c.id][best.k] = Math.max(best.t, from);
      if (best.k === 'f') food--; else water--;
    }
  }
  const earnT = { ...(m.earnT ?? {}) };
  for (const c of cats) {
    const lowAt = Math.min(fed[c.id].f + (1 - LOW) * DUR.f, fed[c.id].w + (1 - LOW) * DUR.w);   // moment où une jauge passe sous LOW
    const t0 = earnT[c.id] ?? c.date, freeze = now - Math.max(from, t0, lowAt);
    if (freeze > 0) earnT[c.id] = Math.round(t0 + freeze);
  }
  return { ...m, fed, earnT, needT: now, bowls: { ...(m.bowls ?? {}), food, water, lf: b.lf, lw: b.lw } };
}
