import { catSVG } from './cat';
import { mix } from './color';
import type { Cat } from './store';

const TW = 46, TH = 23, DEPTH = 16, CAT = 84;
export const MAX_GARDEN = 8;

export const capacity = (n: number): number => slots(n).length;
/** Coût pour passer de la taille n à n+1. */
export const upgradeCost = (n: number): number => 10 * (n - 1) * (n - 1);

function slots(n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) if ((x + y) % 2 === 0) out.push([x, y]);
  // ordre stable par « anneaux » : agrandir le jardin ne déplace pas les chats existants
  return out.sort((a, b) => Math.max(...a) - Math.max(...b) || a[0] - b[0] || a[1] - b[1]);
}

const hash = (x: number, y: number) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };

function decor(px: number, py: number, kind: number): string {
  if (kind < 0.3) return `<g><rect x="${px - 4}" y="${py - 16}" width="8" height="20" rx="3" fill="#8a5a3a"/><circle cx="${px}" cy="${py - 36}" r="19" fill="#74b86a"/><circle cx="${px - 6}" cy="${py - 41}" r="9" fill="#8fd081"/><circle cx="${px + 9}" cy="${py - 30}" r="10" fill="#68ab5f"/></g>`;
  if (kind < 0.5) return `<g><ellipse cx="${px}" cy="${py - 4}" rx="17" ry="11" fill="#79bd70"/><ellipse cx="${px - 4}" cy="${py - 8}" rx="9" ry="5" fill="#93d386"/></g>`;
  if (kind < 0.72) return `<g>${[[-9, 2, '#ff8fa8'], [4, -3, '#ffd45e'], [10, 5, '#fff'], [-2, 7, '#c79bff']].map(([dx, dy, c]) => `<g><line x1="${px + +dx}" y1="${py + +dy}" x2="${px + +dx}" y2="${py + +dy - 7}" stroke="#5aa05a" stroke-width="2"/><circle cx="${px + +dx}" cy="${py + +dy - 9}" r="4.2" fill="${c}"/><circle cx="${px + +dx}" cy="${py + +dy - 9}" r="1.5" fill="#ffb347"/></g>`).join('')}</g>`;
  if (kind < 0.84) return `<g><ellipse cx="${px}" cy="${py - 2}" rx="12" ry="8" fill="#b6b9c2"/><ellipse cx="${px - 3}" cy="${py - 5}" rx="6" ry="3.5" fill="#d3d6dd"/></g>`;
  return '';
}

export function gardenSVG(cats: Cat[], n: number): { svg: string; placed: string[] } {
  const sl = slots(n);
  const placed = cats.slice(0, sl.length);
  const slotMap = new Map<string, Cat>();
  placed.forEach((c, i) => slotMap.set(sl[i].join(','), c));

  const minX = -(n - 1) * TW - TW - 6, maxX = (n - 1) * TW + TW + 6;
  const minY = -TH - 96, maxY = 2 * (n - 1) * TH + TH + DEPTH + 8;
  const items: { depth: number; x: number; svg: string }[] = [];
  let ground = '';

  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) {
      const px = (x - y) * TW, py = (x + y) * TH;
      const cat = slotMap.get(`${x},${y}`);
      const g1 = (x + y) % 2 ? '#a9d68f' : '#b9e2a0';
      let t = `<polygon points="${px},${py - TH} ${px + TW},${py} ${px},${py + TH} ${px - TW},${py}" fill="${g1}"/>`;
      if (x === n - 1) t += `<polygon points="${px + TW},${py} ${px},${py + TH} ${px},${py + TH + DEPTH} ${px + TW},${py + DEPTH}" fill="#a8774e"/>`;
      if (y === n - 1) t += `<polygon points="${px - TW},${py} ${px},${py + TH} ${px},${py + TH + DEPTH} ${px - TW},${py + DEPTH}" fill="#8d5f3e"/>`;
      ground += t;
      if (cat) {
        const rug = mix(cat.hex, '#ffffff', 0.4);
        ground += `<polygon points="${px},${py - TH * 0.8} ${px + TW * 0.8},${py} ${px},${py + TH * 0.8} ${px - TW * 0.8},${py}" fill="${rug}" stroke="${mix(cat.hex, '#000000', 0.15)}" stroke-width="2" opacity=".95"/>`;
        items.push({ depth: x + y, x, svg: catSVG(cat.hex, cat.eyes, { x: px - CAT / 2, y: py + 6 - CAT * 0.9, size: CAT, delay: -(cat.num * 0.7) % 4, id: cat.id }) });
      } else if ((x + y) % 2 === 1 || hash(x, y) > 0.9) {
        const k = hash(x + 11, y + 7);
        const d = decor(px, py, k);
        if (d) items.push({ depth: x + y, x, svg: d });
      }
    }
  }
  items.sort((a, b) => a.depth - b.depth || a.x - b.x);
  const svg = `<svg class="garden" viewBox="${minX} ${minY} ${maxX - minX} ${maxY - minY}" xmlns="http://www.w3.org/2000/svg">${ground}${items.map((i) => i.svg).join('')}</svg>`;
  return { svg, placed: placed.map((c) => c.id) };
}

/** Petit bloc isométrique teinté, utilisé pour les cartes. */
export function blockBackdrop(hex: string): string {
  const top = mix(hex, '#ffffff', 0.55), l = mix(hex, '#000000', 0.12), r = mix(hex, '#000000', 0.25);
  return `<svg class="block" viewBox="0 0 120 70" preserveAspectRatio="xMidYMax meet"><polygon points="60,18 108,40 60,62 12,40" fill="${top}"/><polygon points="12,40 60,62 60,70 12,48" fill="${l}"/><polygon points="108,40 60,62 60,70 108,48" fill="${r}"/></svg>`;
}
