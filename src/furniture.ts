import * as THREE from 'three';

/** Grille de placement : 20 cm. Les positions sont en cases de 20 cm (centre du meuble). */
export const GRID = 0.2;

export type Kind = 'fenetre' | 'canape' | 'table' | 'tapis' | 'arbre' | 'panier' | 'plante' | 'biblio' | 'lampe' | 'gamelles';
export interface Placed { id: string; k: Kind; gx: number; gz: number; rot: 0 | 1 | 2 | 3 }

/** Aménagement de départ (la pièce de base fait 5 m × 5 m = 25 × 25 cases). rot : quart de tour, 0 = face vers +Z. */
const LAYOUT: Omit<Placed, 'id'>[] = [
  { k: 'fenetre', gx: 17, gz: 0, rot: 0 },    // sur le mur du fond, au-dessus du canapé
  { k: 'biblio', gx: 8, gz: 1, rot: 0 },      // contre le mur du fond
  { k: 'canape', gx: 17, gz: 3, rot: 0 },     // contre le mur du fond, face à la caméra
  { k: 'lampe', gx: 22, gz: 2, rot: 0 },
  { k: 'arbre', gx: 3, gz: 3, rot: 0 },       // coin du fond, à gauche
  { k: 'tapis', gx: 13, gz: 11, rot: 0 },
  { k: 'table', gx: 13, gz: 11, rot: 0 },
  { k: 'gamelles', gx: 22, gz: 9, rot: 0 },
  { k: 'panier', gx: 21, gz: 18, rot: 0 },
  { k: 'plante', gx: 3, gz: 21, rot: 0 },
];

export const defaultLayout = (): Placed[] => LAYOUT.map((p, i) => ({ ...p, id: `d${i}` }));
/** Meubles proposés dans « Agencer » (la fenêtre reste fixée au mur). */
export const CATALOG: { k: Kind; label: string }[] = [
  { k: 'canape', label: 'Canapé' }, { k: 'table', label: 'Table basse' }, { k: 'tapis', label: 'Tapis' }, { k: 'arbre', label: 'Arbre à chat' },
  { k: 'panier', label: 'Panier' }, { k: 'plante', label: 'Plante' }, { k: 'biblio', label: 'Bibliothèque' }, { k: 'lampe', label: 'Lampadaire' }, { k: 'gamelles', label: 'Gamelles' },
];

/** Emprise au sol (m) avant rotation : largeur sur X, profondeur sur Z ; block = les chats ne passent pas. */
export const SIZE: Record<Kind, { w: number; d: number; block: boolean }> = {
  fenetre: { w: 1.4, d: 0.05, block: false },
  canape: { w: 1.6, d: 0.85, block: true },
  table: { w: 0.9, d: 0.5, block: true },
  tapis: { w: 2.2, d: 1.6, block: false },
  arbre: { w: 0.6, d: 0.6, block: true },
  panier: { w: 0.7, d: 0.7, block: true },
  plante: { w: 0.5, d: 0.5, block: true },
  biblio: { w: 1.2, d: 0.3, block: true },
  lampe: { w: 0.3, d: 0.3, block: true },
  gamelles: { w: 0.5, d: 0.25, block: true },
};

const mat = (c: string, emissive?: string) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.9, ...(emissive ? { emissive, emissiveIntensity: 0.7 } : {}) });
const box = (w: number, h: number, d: number, c: string, x: number, y: number, z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); return m; };
const cyl = (rt: number, rb: number, h: number, c: string, seg: number, x: number, y: number, z: number, emi?: string) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(c, emi)); m.position.set(x, y, z); return m; };
const ico = (r: number, c: string, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; };

/** Modèle low-poly centré sur son emprise, posé sur Y = 0, face vers +Z. */
export function buildFurniture(k: Kind): THREE.Group {
  const g = new THREE.Group();
  switch (k) {
    case 'fenetre': { // fixée au mur du fond (z = 0), au-dessus du canapé
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.9), new THREE.MeshStandardMaterial({ color: '#cfe8ff', emissive: '#bfe0ff', emissiveIntensity: 0.9 }));
      glass.position.set(0, 1.65, 0.035);
      g.add(glass, box(1.4, 0.07, 0.06, '#ffffff', 0, 2.14, 0.03), box(1.4, 0.07, 0.06, '#ffffff', 0, 1.16, 0.03), box(0.07, 1.05, 0.06, '#ffffff', -0.67, 1.65, 0.03), box(0.07, 1.05, 0.06, '#ffffff', 0.67, 1.65, 0.03), box(0.05, 0.9, 0.05, '#ffffff', 0, 1.65, 0.035), box(1.2, 0.04, 0.05, '#ffffff', 0, 1.65, 0.035), box(1.5, 0.05, 0.12, '#ffffff', 0, 1.12, 0.07));
      break;
    }
    case 'canape':
      g.add(box(1.6, 0.3, 0.85, '#d98f8f', 0, 0.15, 0), box(0.76, 0.14, 0.62, '#e9aaaa', -0.4, 0.37, 0.08), box(0.76, 0.14, 0.62, '#e9aaaa', 0.4, 0.37, 0.08),
        box(1.6, 0.5, 0.2, '#cf8383', 0, 0.55, -0.32), box(0.18, 0.45, 0.85, '#cf8383', -0.71, 0.38, 0), box(0.18, 0.45, 0.85, '#cf8383', 0.71, 0.38, 0));
      break;
    case 'table':
      g.add(box(0.9, 0.06, 0.5, '#b98a5a', 0, 0.37, 0));
      for (const [x, z] of [[-0.38, -0.19], [0.38, -0.19], [-0.38, 0.19], [0.38, 0.19]]) g.add(cyl(0.03, 0.03, 0.34, '#9c7146', 5, x, 0.17, z));
      g.add(cyl(0.06, 0.05, 0.1, '#7fc7d9', 6, 0.2, 0.45, 0.05), ico(0.06, '#ff9fb0', 0.2, 0.54, 0.05));
      break;
    case 'tapis':
      g.add(box(2.2, 0.02, 1.6, '#9ec9c4', 0, 0.01, 0), box(1.9, 0.024, 1.3, '#bfe0db', 0, 0.012, 0), box(1.0, 0.028, 0.7, '#f4d9a8', 0, 0.014, 0));
      break;
    case 'arbre':
      g.add(box(0.6, 0.08, 0.6, '#c8b79a', 0, 0.04, 0), cyl(0.05, 0.05, 1.25, '#d9c08f', 6, 0, 0.7, 0),
        box(0.5, 0.05, 0.5, '#b9a07a', 0, 0.5, 0), box(0.4, 0.05, 0.4, '#b9a07a', 0, 0.95, 0), cyl(0.23, 0.2, 0.1, '#e4b7a0', 8, 0, 1.33, 0),
        cyl(0.03, 0.03, 0.2, '#ff9fb0', 4, 0.2, 0.6, 0.2), ico(0.05, '#ff9fb0', 0.2, 0.72, 0.2));
      break;
    case 'panier':
      g.add(cyl(0.34, 0.3, 0.16, '#e8b9a0', 10, 0, 0.08, 0), cyl(0.26, 0.26, 0.02, '#fff1e4', 10, 0, 0.16, 0));
      break;
    case 'plante':
      g.add(cyl(0.2, 0.15, 0.3, '#c97b5a', 8, 0, 0.15, 0), ico(0.28, '#5da867', 0, 0.62, 0, 1, 1.25, 1), ico(0.18, '#6bb877', 0.12, 0.92, 0.03), ico(0.14, '#4f9a5c', -0.13, 0.8, -0.04));
      break;
    case 'biblio': {
      g.add(box(1.2, 1.5, 0.04, '#a87b4d', 0, 0.75, -0.13), box(0.04, 1.5, 0.3, '#b98a5a', -0.58, 0.75, 0), box(0.04, 1.5, 0.3, '#b98a5a', 0.58, 0.75, 0));
      [0.02, 0.5, 0.95, 1.4, 1.5].forEach((y) => g.add(box(1.2, 0.04, 0.3, '#b98a5a', 0, y, 0)));
      const cols = ['#e07a7a', '#7ab8e0', '#f0c75e', '#8fd0a0', '#c79bff', '#f0a070'];
      [0.28, 0.73, 1.18].forEach((y, lv) => { for (let i = 0; i < 8; i++) { const h = 0.26 + ((i * 7 + lv * 3) % 4) * 0.03; g.add(box(0.08, h, 0.2, cols[(i + lv * 2) % cols.length], -0.45 + i * 0.12, y - 0.2 + h / 2 + 0.03, 0.02)); } });
      break;
    }
    case 'lampe':
      g.add(cyl(0.14, 0.16, 0.04, '#5a4b40', 8, 0, 0.02, 0), cyl(0.02, 0.02, 1.4, '#6b5b4b', 5, 0, 0.72, 0), cyl(0.1, 0.2, 0.3, '#ffe9b8', 8, 0, 1.5, 0, '#ffd37a'));
      break;
    case 'gamelles':
      g.add(cyl(0.1, 0.08, 0.06, '#7fc7d9', 10, -0.12, 0.03, 0), cyl(0.085, 0.085, 0.02, '#8b5a3c', 10, -0.12, 0.065, 0),
        cyl(0.1, 0.08, 0.06, '#e8a0b0', 10, 0.12, 0.03, 0), cyl(0.085, 0.085, 0.02, '#bfe8f5', 10, 0.12, 0.065, 0));
      break;
  }
  return g;
}

/** Rectangle au sol (m) d'un meuble placé. */
export function footprint(p: Placed) {
  const s = SIZE[p.k], swap = p.rot % 2 === 1, w = swap ? s.d : s.w, d = swap ? s.w : s.d;
  const cx = p.gx * GRID, cz = p.gz * GRID;
  return { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, block: s.block };
}

/** Hauteur (m) de la surface où un chat peut se poser. */
export const SURF: Partial<Record<Kind, number>> = { table: 0.4, canape: 0.44, panier: 0.17, arbre: 1.38, biblio: 1.52 };

/** Prix (pièces) de chaque meuble. */
export const PRICE: Record<Kind, number> = { fenetre: 0, canape: 60, table: 30, tapis: 25, arbre: 80, panier: 25, plante: 15, biblio: 50, lampe: 20, gamelles: 10 };
