import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { look } from './style3d';
import { mix } from './color';

/** Grille de placement : 20 cm. Les positions sont en cases de 20 cm (centre du meuble). */
export const GRID = 0.2;

export type Kind = 'fenetre' | 'canape' | 'table' | 'tapis' | 'arbre' | 'panier' | 'plante' | 'biblio' | 'lampe'
  | 'frigo' | 'evier' | 'cuisiniere' | 'tablerepas' | 'lit' | 'armoire' | 'chevet' | 'commode' | 'radio' | 'maison';
export interface Placed { id: string; k: Kind; gx: number; gz: number; rot: 0 | 1 | 2 | 3 }

/** Aménagement de départ (la pièce de base fait 5 m × 5 m = 25 × 25 cases). rot : quart de tour, 0 = face vers +Z. */
/** Départ : une pièce presque vide, le frigo, un panier et une plante. */
const LAYOUT: Omit<Placed, 'id'>[] = [
  { k: 'fenetre', gx: 11, gz: 0, rot: 0 },
  { k: 'frigo', gx: 18, gz: 3, rot: 0 },       // le frigo : les chats s'y servent
  { k: 'panier', gx: 5, gz: 5, rot: 0 },
  { k: 'plante', gx: 3, gz: 21, rot: 0 },
];

export const defaultLayout = (): Placed[] => LAYOUT.map((p, i) => ({ ...p, id: `d${i}` }));
/** Meubles proposés dans « Agencer » (la fenêtre reste fixée au mur). room : n'apparaît qu'une fois cette pièce débloquée. */
export const CATALOG: { k: Kind; label: string; room?: 'cuisine' | 'chambre' }[] = [
  { k: 'canape', label: 'Canapé' }, { k: 'table', label: 'Table basse' }, { k: 'tapis', label: 'Tapis' }, { k: 'arbre', label: 'Arbre à chat' },
  { k: 'panier', label: 'Panier' }, { k: 'plante', label: 'Plante' }, { k: 'biblio', label: 'Bibliothèque' }, { k: 'lampe', label: 'Lampadaire' }, { k: 'frigo', label: 'Frigo' },
  { k: 'radio', label: 'Radio' },
  { k: 'maison', label: 'Maison à chats' },
  { k: 'evier', label: 'Évier', room: 'cuisine' }, { k: 'cuisiniere', label: 'Cuisinière', room: 'cuisine' }, { k: 'tablerepas', label: 'Table à manger', room: 'cuisine' },
  { k: 'lit', label: 'Lit', room: 'chambre' }, { k: 'armoire', label: 'Armoire', room: 'chambre' }, { k: 'chevet', label: 'Table de nuit', room: 'chambre' }, { k: 'commode', label: 'Commode', room: 'chambre' },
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
  frigo: { w: 0.58, d: 0.52, block: true },
  evier: { w: 1.2, d: 0.6, block: true },
  cuisiniere: { w: 0.7, d: 0.6, block: true },
  tablerepas: { w: 1.2, d: 1.2, block: true },
  lit: { w: 1.4, d: 2.0, block: true },
  armoire: { w: 1.0, d: 0.55, block: true },
  chevet: { w: 0.4, d: 0.4, block: true },
  commode: { w: 1.0, d: 0.45, block: true },
  radio: { w: 0.4, d: 0.22, block: true },
  maison: { w: 0.9, d: 0.9, block: true },
};

const pastel = (c: string) => { const k = new THREE.Color(mix(c, '#fff4df', 0.16)), h = { h: 0, s: 0, l: 0 }; k.getHSL(h); k.setHSL(h.h, Math.min(1, h.s * 1.15), Math.min(0.91, h.l + 0.03)); return '#' + k.getHexString(); };
const FLAT = (() => { const t = new THREE.DataTexture(new Uint8Array([150, 185, 215, 215]), 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const mat = (c: string, emissive?: string): THREE.MeshToonMaterial =>
  new THREE.MeshToonMaterial({ color: pastel(c), gradientMap: FLAT, ...(emissive ? { emissive, emissiveIntensity: 0.6 } : {}) });
const box = (w: number, h: number, d: number, c: string, x: number, y: number, z: number) => {
  const m = new THREE.Mesh(look.ac ? new RoundedBoxGeometry(w, h, d, 4, Math.min(0.11, Math.min(w, h, d) * 0.48)) : new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); return m;
};
const cyl = (rt: number, rb: number, h: number, c: string, seg: number, x: number, y: number, z: number, emi?: string) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, look.ac ? Math.max(seg, 32) : seg), mat(c, emi)); m.position.set(x, y, z); return m; };
const ico = (r: number, c: string, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(look.ac ? new THREE.SphereGeometry(r, 24, 18) : new THREE.IcosahedronGeometry(r, 0), mat(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; };

/** Solide de révolution aux arêtes arrondies, posé sur y (pots, gamelles, pieds, plateaux). */
const puck = (rt: number, rb: number, h: number, c: string, x: number, y: number, z: number) => {
  const b = Math.min(0.045, h * 0.45, rt * 0.5, rb * 0.5), pts = [new THREE.Vector2(0.0001, 0)];
  for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + (i / 5) * (Math.PI / 2); pts.push(new THREE.Vector2(rb - b + Math.cos(a) * b, b + Math.sin(a) * b)); }
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); pts.push(new THREE.Vector2(rt - b + Math.cos(a) * b, h - b + Math.sin(a) * b)); }
  pts.push(new THREE.Vector2(0.0001, h));
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 36), mat(c)); m.position.set(x, y, z); return m;
};
const ring = (r: number, tube: number, c: string, x: number, y: number, z: number) => {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 16, 40), mat(c)); m.rotation.x = Math.PI / 2; m.position.set(x, y, z); return m;
};
const tilt = <T extends THREE.Object3D>(o: T, z: number) => { o.rotation.z = z; return o; };

let view: THREE.CanvasTexture | null = null;
/** La vue par la fenêtre : ciel, nuages et collines (teintée selon l'heure du salon). */
function viewTexture() {
  if (view) return view;
  const c = document.createElement('canvas'); c.width = 256; c.height = 192; const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 192); gr.addColorStop(0, '#a5dcff'); gr.addColorStop(1, '#f4fbff'); g.fillStyle = gr; g.fillRect(0, 0, 256, 192);
  g.fillStyle = '#ffffff';
  for (const [x, y, r] of [[58, 54, 18], [82, 46, 26], [108, 56, 17], [186, 78, 14], [204, 72, 19]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.fillStyle = '#8ed673'; g.beginPath(); g.arc(50, 232, 90, 0, 7); g.arc(200, 244, 104, 0, 7); g.fill();
  view = new THREE.CanvasTexture(c); view.colorSpace = THREE.SRGBColorSpace; return view;
}

/** Gamelle vraiment creuse : paroi extérieure, rebord arrondi puis intérieur jusqu'au fond. */
const bowl = (c: string) => {
  const pts = [[0.0001, 0], [0.146, 0], [0.162, 0.014], [0.148, 0.088], [0.141, 0.102], [0.13, 0.106], [0.12, 0.099], [0.093, 0.034], [0.078, 0.028], [0.0001, 0.028]].map(([x, y]) => new THREE.Vector2(x, y));
  const m = mat(c); m.side = THREE.DoubleSide;
  const b = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), m); b.userData.plain = true; return b;
};
/** Petit tas de croquettes, posées du fond vers le haut. */
function kibbles() {
  const spots: [number, number, number][] = [];
  for (const [y, r, n] of [[0.045, 0.078, 14], [0.045, 0.04, 7], [0.045, 0, 1], [0.068, 0.082, 15], [0.068, 0.048, 8], [0.068, 0.013, 3], [0.089, 0.062, 11], [0.089, 0.028, 5], [0.108, 0.036, 6], [0.108, 0, 1], [0.124, 0.01, 2]] as const)
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + y * 90; spots.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.019, 8, 6), mat('#ffffff'), spots.length), o = new THREE.Object3D();
  const tones = ['#a9653a', '#8f522e', '#bd7a46', '#7d4527'].map((c) => new THREE.Color(c));
  spots.forEach(([x, y, z], i) => {
    o.position.set(x, y, z); o.rotation.set(i * 2.1, i * 1.3, i * 0.7); o.scale.set(1.12, 0.68, 0.92); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, tones[(i * 7) % 4]);
  });
  m.name = 'fill'; m.userData.total = spots.length; return m;
}
/** Le rayon de l'eau suit la paroi : elle ne dépasse jamais de la gamelle. */
function setLevel(m: THREE.Object3D, ratio: number) {
  const y = 0.044 + 0.044 * ratio, r = 0.093 + ((y - 0.034) / 0.065) * 0.027;
  m.position.y = y; m.scale.set(r, r, 1);
}
function water() {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40), mat('#4fc3f7')); m.rotation.x = -Math.PI / 2; m.name = 'fill';
  const shine = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.68, 20, 1, 1.9, 1.1), new THREE.MeshBasicMaterial({ color: '#ffffff' })); shine.position.z = 0.01; m.add(shine);
  setLevel(m, 1); return m;
}
/** Le contenu du frigo suit les réserves (0 à 1) : sacs de croquettes et bouteilles d'eau. */
export function setFridge(g: THREE.Object3D, food: number, water: number) {
  for (const [name, r] of [['food', food], ['water', water]] as const) {
    const n = Math.ceil(Math.max(0, Math.min(1, r)) * 4);
    g.getObjectByName(name)?.children.forEach((c, i) => { c.visible = i < n; });
  }
}
/** Porte du frigo : 0 fermée, 1 grande ouverte. */
export function setFridgeDoor(g: THREE.Object3D, open: number) { const d = g.getObjectByName('door'); if (d) d.rotation.y = -1.9 * open; }
/** Ce que le chat sort du frigo : son bol de croquettes ou son bol d'eau. */
export function snack(k: 'f' | 'w') { const g = new THREE.Group(); g.add(bowl(k === 'f' ? '#ff8f7a' : '#6fb7e8'), k === 'f' ? kibbles() : water()); return outline(g); }

const LINE = '#8a5a4a';
/** La forme gonflée le long de ses normales (moyennées aux arêtes vives, pour un trait sans trous). */
function hull(src: THREE.BufferGeometry, w: number) {
  const g = src.clone(), p = g.getAttribute('position') as THREE.BufferAttribute, n = g.getAttribute('normal') as THREE.BufferAttribute;
  const sum = new Map<string, THREE.Vector3>(), key = (i: number) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { const k = key(i), a = sum.get(k) ?? new THREE.Vector3(); sum.set(k, a.add(v.fromBufferAttribute(n, i))); }
  const dirs = Array.from({ length: p.count }, (_, i) => sum.get(key(i))!.clone().normalize());
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + dirs[i].x * w, p.getY(i) + dirs[i].y * w, p.getZ(i) + dirs[i].z * w);
  return g;
}
/** Style dessiné : un trait brun autour de chaque volume (pas sur les vitres ni les détails minuscules). */
function outline<T extends THREE.Object3D>(root: T): T {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !m.userData.plain && (m.material as THREE.MeshToonMaterial).isMeshToonMaterial) meshes.push(m); });
  for (const m of meshes) {
    m.geometry.computeBoundingBox();
    const d = m.geometry.boundingBox!.getSize(new THREE.Vector3()), thin = Math.min(d.x, d.y, d.z), big = Math.max(d.x, d.y, d.z);
    if (big < 0.045 || thin < 0.004) continue;
    const o = new THREE.Mesh(hull(m.geometry, big < 0.15 || thin < 0.03 ? 0.006 : 0.011), new THREE.MeshBasicMaterial({ color: LINE, side: THREE.BackSide }));
    o.name = 'line'; m.add(o);
  }
  return root;
}
/** Petite frimousse posée sur une face avant : deux yeux, un sourire, des joues. */
function face(x: number, y: number, z: number, k = 1) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const flat = (geo: THREE.BufferGeometry, c: string, px: number, py: number) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c })); m.position.set(px * k, py * k, 0); g.add(m); return m; };
  for (const s of [-1, 1]) {
    flat(new THREE.CircleGeometry(0.014 * k, 14), '#4a2c28', s * 0.042, 0).scale.y = 1.3;
    flat(new THREE.CircleGeometry(0.004 * k, 8), '#ffffff', s * 0.042 - 0.004, 0.006).position.z = 0.002;
    flat(new THREE.CircleGeometry(0.017 * k, 14), '#ff9aa8', s * 0.074, -0.024).scale.y = 0.6;
  }
  flat(new THREE.TorusGeometry(0.016 * k, 0.0042 * k, 6, 14, Math.PI), '#4a2c28', 0, -0.012).rotation.z = Math.PI;
  return g;
}
/** Fleurette à cinq pétales, à plat ou debout. */
function flower(c: string, x: number, y: number, z: number, k = 1, lie = false) {
  const g = new THREE.Group(); g.position.set(x, y, z); if (lie) g.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.add(ico(0.026 * k, c, Math.cos(a) * 0.029 * k, Math.sin(a) * 0.029 * k, 0, 1, 1, 0.45)); }
  g.add(ico(0.018 * k, '#ffd666', 0, 0, 0.012 * k, 1, 1, 0.6));
  return g;
}

/** Modèle centré sur son emprise, posé sur Y = 0, face vers +Z. */
export function buildFurniture(k: Kind): THREE.Group {
  const g = new THREE.Group();
  switch (k) {
    case 'fenetre': { // fixée au mur du fond (z = 0), au-dessus du canapé
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.9), new THREE.MeshStandardMaterial({ color: '#cfe8ff', emissive: '#bfe0ff', emissiveIntensity: 0.9, map: viewTexture(), emissiveMap: viewTexture() }));
      glass.position.set(0, 1.65, 0.035); glass.name = 'glass';
      g.add(glass, box(1.4, 0.09, 0.08, '#fff6e4', 0, 2.14, 0.04), box(1.4, 0.09, 0.08, '#fff6e4', 0, 1.16, 0.04), box(0.09, 1.07, 0.08, '#fff6e4', -0.65, 1.65, 0.04), box(0.09, 1.07, 0.08, '#fff6e4', 0.65, 1.65, 0.04),
        box(0.045, 0.92, 0.04, '#fff6e4', 0, 1.65, 0.05), box(1.24, 0.045, 0.04, '#fff6e4', 0, 1.65, 0.05), box(1.52, 0.08, 0.18, '#c98a58', 0, 1.09, 0.09),
        tilt(cyl(0.022, 0.022, 2.0, '#a86a42', 12, 0, 2.27, 0.14), Math.PI / 2), ico(0.045, '#a86a42', -1.0, 2.27, 0.14), ico(0.045, '#a86a42', 1.0, 2.27, 0.14));
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) g.add(box(0.11, 1.14 - i * 0.03, 0.11, '#ff8f7a', s * (0.7 + i * 0.085), 1.7 + i * 0.015, 0.12));
        g.add(box(0.31, 0.08, 0.15, '#ffd666', s * 0.785, 1.48, 0.13));
      }
      break;
    }
    case 'canape': // canapé rose à gros boudins, coussins fleuris
      g.add(box(1.54, 0.24, 0.76, '#ff9ec0', 0, 0.2, 0), box(1.5, 0.52, 0.22, '#ff9ec0', 0, 0.52, -0.29),
        box(0.66, 0.16, 0.6, '#ffc0d6', -0.335, 0.36, 0.08), box(0.66, 0.16, 0.6, '#ffc0d6', 0.335, 0.36, 0.08),
        box(0.22, 0.38, 0.82, '#ff8ab2', -0.69, 0.36, 0), box(0.22, 0.38, 0.82, '#ff8ab2', 0.69, 0.36, 0),
        tilt(box(0.32, 0.32, 0.15, '#ffe27a', -0.38, 0.6, -0.13), 0.2), tilt(box(0.29, 0.29, 0.14, '#a8e6cf', 0.4, 0.59, -0.13), -0.25),
        face(-0.38, 0.6, -0.05, 1.1), flower('#ffffff', 0.4, 0.59, -0.052, 1.2));
      for (const x of [-0.66, 0.66]) for (const z of [-0.3, 0.3]) g.add(puck(0.045, 0.032, 0.1, '#c98a58', x, 0, z));
      break;
    case 'table':
      g.add(box(0.9, 0.08, 0.5, '#c98a58', 0, 0.36, 0));
      for (const [x, z] of [[-0.36, -0.17], [0.36, -0.17], [-0.36, 0.17], [0.36, 0.17]]) g.add(puck(0.04, 0.028, 0.33, '#a86a42', x, 0, z));
      g.add(puck(0.04, 0.062, 0.14, '#8fd8a8', 0.2, 0.4, 0.04), ico(0.045, '#ff8fb0', 0.2, 0.6, 0.04), ico(0.04, '#ffd666', 0.26, 0.56, 0.08), ico(0.038, '#fff1d8', 0.15, 0.57, 0.01),
        puck(0.06, 0.048, 0.09, '#fff6e4', -0.18, 0.4, 0.1), flower('#ff9ec0', -0.04, 0.405, -0.1, 0.9, true), flower('#ffffff', 0.34, 0.405, -0.12, 0.8, true));
      break;
    case 'tapis': // tapis-marguerite à bord festonné
      for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; g.add(puck(0.17, 0.17, 0.014, '#ffc4d8', Math.cos(a) * 0.94, 0, Math.sin(a) * 0.66)); }
      ([[0.98, '#ffc4d8'], [0.8, '#fff6e4'], [0.55, '#bfe8cf']] as const).forEach(([r, c], i) => { const d = puck(r, r, 0.02 + i * 0.005, c, 0, 0, 0); d.scale.z = 0.7; g.add(d); });
      g.add(flower('#ffffff', 0, 0.038, 0, 4.2, true));
      break;
    case 'arbre':
      g.add(box(0.6, 0.09, 0.6, '#e6cfa6', 0, 0.045, 0), cyl(0.065, 0.065, 1.25, '#e8c892', 16, 0, 0.7, 0),
        puck(0.27, 0.27, 0.06, '#7cc0f0', 0, 0.47, 0), puck(0.23, 0.23, 0.06, '#7cc0f0', 0, 0.92, 0), puck(0.21, 0.19, 0.07, '#ff8f7a', 0, 1.29, 0), ring(0.19, 0.05, '#ff8f7a', 0, 1.36, 0),
        cyl(0.008, 0.008, 0.2, '#8a5a3a', 6, 0.2, 0.37, 0.14), ico(0.065, '#ffd666', 0.2, 0.25, 0.14), face(0.2, 0.26, 0.208, 0.75),
        ico(0.09, '#8fd87a', -0.17, 1.4, 0.05, 1, 0.55, 0.7), ico(0.075, '#a8e68f', -0.24, 1.43, -0.03, 0.8, 0.5, 1), flower('#ff9ec0', 0.16, 1.34, 0.17, 0.9));
      break;
    case 'panier':
      g.add(puck(0.34, 0.3, 0.09, '#e3a866', 0, 0, 0), ring(0.27, 0.08, '#f2c283', 0, 0.13, 0), puck(0.25, 0.25, 0.09, '#ffb3cc', 0, 0.075, 0), flower('#ffffff', 0, 0.15, 0.352, 1.2), face(0, 0.06, 0.345, 0.8));
      break;
    case 'plante': // pot souriant et feuillage rond
      g.add(puck(0.2, 0.16, 0.3, '#ffb08a', 0, 0, 0), puck(0.23, 0.23, 0.07, '#ffc7a6', 0, 0.27, 0), face(0, 0.17, 0.2, 1.6),
        ico(0.2, '#8fd87a', 0, 0.54, 0), ico(0.15, '#a8e68f', 0.15, 0.66, 0.05), ico(0.15, '#a8e68f', -0.15, 0.67, 0), ico(0.15, '#8fd87a', 0, 0.8, 0),
        flower('#ff9ec0', 0.12, 0.72, 0.19, 1.1), flower('#ffffff', -0.14, 0.62, 0.17, 0.9), flower('#ffe27a', 0, 0.9, 0.12, 0.8));
      break;
    case 'biblio': {
      g.add(box(1.2, 1.5, 0.04, '#a87b4d', 0, 0.75, -0.13), box(0.04, 1.5, 0.3, '#b98a5a', -0.58, 0.75, 0), box(0.04, 1.5, 0.3, '#b98a5a', 0.58, 0.75, 0));
      [0.02, 0.5, 0.95, 1.4, 1.5].forEach((y) => g.add(box(1.2, 0.04, 0.3, '#b98a5a', 0, y, 0)));
      const cols = ['#ff9ec0', '#9fd4f5', '#ffe27a', '#a8e6b0', '#d6b8ff', '#ffbd8a'];
      [0.28, 0.73, 1.18].forEach((y, lv) => { for (let i = 0; i < 8; i++) { const h = 0.26 + ((i * 7 + lv * 3) % 4) * 0.03; g.add(box(0.08, h, 0.2, cols[(i + lv * 2) % cols.length], -0.45 + i * 0.12, y - 0.2 + h / 2 + 0.03, 0.02)); } });
      break;
    }
    case 'lampe':
      { const shade = puck(0.13, 0.24, 0.28, '#ffe3a1', 0, 1.36, 0); shade.name = 'shade'; const m = shade.material as THREE.MeshToonMaterial; m.emissive.set('#ffb84d'); m.emissiveIntensity = 0.7;
        g.add(puck(0.14, 0.17, 0.05, '#c98a58', 0, 0, 0), cyl(0.024, 0.024, 1.36, '#c98a58', 12, 0, 0.71, 0), shade, ico(0.035, '#ff9ec0', 0, 1.67, 0), face(0, 1.47, 0.205, 1.4)); }
      break;
    case 'frigo': { // petit frigo des années 50 : dos arrondi, pastel, grande poignée chromée, petits pieds ; porte qui s'ouvre
      const paint = '#a8ddcf', inside = '#f4efe2', chrome = '#d5dbe0', door = new THREE.Group(), food = new THREE.Group(), drinks = new THREE.Group();
      const round = (w: number, h: number, d: number, r: number, c: string, x: number, y: number, z: number) => { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 6, r), mat(c)); m.position.set(x, y, z); return m; };
      g.add(box(0.5, 1.0, 0.03, inside, 0, 0.62, -0.21), round(0.07, 1.06, 0.44, 0.034, paint, -0.245, 0.62, -0.01), round(0.07, 1.06, 0.44, 0.034, paint, 0.245, 0.62, -0.01),
        round(0.56, 0.17, 0.46, 0.082, paint, 0, 1.135, -0.005), round(0.56, 0.13, 0.46, 0.05, paint, 0, 0.145, -0.005),
        box(0.44, 0.022, 0.38, '#cfe3e8', 0, 0.43, -0.02), box(0.44, 0.022, 0.38, '#cfe3e8', 0, 0.74, -0.02));
      for (const x of [-0.18, 0.18]) for (const z of [-0.15, 0.14]) g.add(cyl(0.028, 0.018, 0.09, chrome, 12, x, 0.045, z));
      for (let i = 0; i < 4; i++) {
        const x = -0.15 + i * 0.1;
        const bag = new THREE.Group(); bag.add(box(0.08, 0.17, 0.09, '#c9824a', 0, 0.085, 0), box(0.052, 0.052, 0.01, '#fbe2bd', 0, 0.085, 0.048)); bag.position.set(x, 0.752, 0.06); food.add(bag);
        const bottle = new THREE.Group(); bottle.add(cyl(0.035, 0.035, 0.15, '#7fc7e8', 14, 0, 0.075, 0), cyl(0.015, 0.022, 0.05, '#4a98d6', 10, 0, 0.175, 0)); bottle.position.set(x, 0.442, 0.06); drinks.add(bottle);
      }
      g.add(box(0.14, 0.11, 0.12, '#f0c75e', -0.09, 0.27, 0), box(0.11, 0.09, 0.11, '#9fd39a', 0.1, 0.26, 0.02));
      food.name = 'food'; drinks.name = 'water';
      door.name = 'door'; door.position.set(-0.28, 0, 0.215);
      door.add(round(0.56, 1.14, 0.09, 0.044, paint, 0.28, 0.645, 0.045),
        round(0.04, 0.3, 0.05, 0.019, chrome, 0.475, 0.76, 0.112), box(0.03, 0.03, 0.04, chrome, 0.475, 0.89, 0.09), box(0.03, 0.03, 0.04, chrome, 0.475, 0.63, 0.09),   // poignée
        round(0.17, 0.045, 0.016, 0.008, chrome, 0.28, 1.04, 0.092), box(0.56, 0.014, 0.008, chrome, 0.28, 0.4, 0.093),                                        // plaque et jonc
        box(0.075, 0.075, 0.008, '#ff9fb0', 0.17, 0.82, 0.094), box(0.055, 0.055, 0.008, '#f0c75e', 0.27, 0.66, 0.094));                                     // aimants
      door.add(face(0.2, 0.55, 0.096, 1.5), flower('#ffffff', 0.38, 1.0, 0.098, 1));
      g.add(food, drinks, door);
      break;
    }
    case 'evier':
      g.add(box(1.18, 0.82, 0.56, '#f2ece2', 0, 0.41, 0), box(1.22, 0.05, 0.6, '#9aa7ad', 0, 0.845, 0), box(0.46, 0.02, 0.34, '#c9d6dc', -0.2, 0.872, 0.03),
        box(0.012, 0.68, 0.01, '#d7cdbd', 0, 0.42, 0.281), box(0.05, 0.04, 0.03, '#b98a5a', -0.08, 0.6, 0.29), box(0.05, 0.04, 0.03, '#b98a5a', 0.08, 0.6, 0.29),
        cyl(0.02, 0.02, 0.24, '#b0bcc2', 6, -0.2, 0.99, -0.2), box(0.03, 0.03, 0.16, '#b0bcc2', -0.2, 1.1, -0.13),
        cyl(0.09, 0.07, 0.02, '#ffffff', 10, 0.3, 0.88, 0), cyl(0.04, 0.035, 0.09, '#e07a7a', 8, 0.35, 0.92, -0.12));
      break;
    case 'cuisiniere':
      g.add(box(0.68, 0.84, 0.58, '#f4f4f2', 0, 0.42, 0), box(0.7, 0.04, 0.6, '#3b3b40', 0, 0.86, 0), box(0.5, 0.3, 0.01, '#2c2f36', 0, 0.42, 0.291),
        box(0.4, 0.03, 0.03, '#9aa9b0', 0, 0.62, 0.3), box(0.7, 0.12, 0.05, '#e9e6e0', 0, 0.94, -0.27));
      for (const [x, z] of [[-0.16, -0.12], [0.16, -0.12], [-0.16, 0.13], [0.16, 0.13]]) g.add(cyl(0.09, 0.09, 0.012, '#1f1f22', 10, x, 0.885, z), cyl(0.05, 0.05, 0.014, '#555a60', 8, x, 0.888, z));
      for (const x of [-0.24, -0.08, 0.08, 0.24]) g.add(cyl(0.022, 0.022, 0.03, '#d0d0d0', 6, x, 0.76, 0.3).rotateX(Math.PI / 2));
      g.add(cyl(0.11, 0.1, 0.1, '#e07a7a', 10, 0.16, 0.95, 0.13), box(0.12, 0.02, 0.02, '#3b3b40', 0.3, 1.0, 0.13));
      break;
    case 'tablerepas': {
      // suspension au-dessus de la table : le fil monte hors du cadre, l'abat-jour s'allume la nuit
      const pend = cyl(0.04, 0.2, 0.16, '#ffe9b8', 10, 0, 1.62, 0, '#ffd37a'); pend.name = 'shade';
      g.add(cyl(0.008, 0.008, 1.1, '#6b5b4b', 4, 0, 2.2, 0), pend, ico(0.045, '#fff6d6', 0, 1.53, 0));
      g.add(box(1.0, 0.05, 0.7, '#c99a62', 0, 0.72, 0));
      for (const [x, z] of [[-0.44, -0.29], [0.44, -0.29], [-0.44, 0.29], [0.44, 0.29]]) g.add(cyl(0.03, 0.03, 0.7, '#a87b4d', 5, x, 0.35, z));
      for (const s of [-1, 1]) for (const x of [-0.24, 0.24]) {
        const c = new THREE.Group(); c.position.set(x, 0, s * 0.45); c.rotation.y = s < 0 ? Math.PI : 0;
        c.add(box(0.34, 0.04, 0.32, '#e9aaaa', 0, 0.44, 0.02), box(0.34, 0.38, 0.04, '#b98a5a', 0, 0.65, 0.16));
        for (const [lx, lz] of [[-0.14, -0.12], [0.14, -0.12], [-0.14, 0.14], [0.14, 0.14]]) c.add(cyl(0.02, 0.02, 0.42, '#a87b4d', 5, lx, 0.21, lz));
        g.add(c);
      }
      g.add(cyl(0.12, 0.1, 0.02, '#ffffff', 10, -0.22, 0.755, 0.12), cyl(0.12, 0.1, 0.02, '#ffffff', 10, 0.22, 0.755, -0.12), ico(0.07, '#f0a070', 0, 0.8, 0));
      break;
    }
    // ---------- chambre ----------
    case 'lit':
      g.add(box(1.4, 0.26, 2.0, '#b98a5a', 0, 0.13, 0), box(1.32, 0.16, 1.9, '#fbf6ee', 0, 0.34, 0.02), box(1.36, 0.08, 1.3, '#9fb8e8', 0, 0.44, 0.33),
        box(1.36, 0.06, 0.25, '#c4d4f3', 0, 0.45, -0.24), box(1.4, 0.9, 0.08, '#a87b4d', 0, 0.45, -0.96),
        box(0.5, 0.1, 0.3, '#ffffff', -0.33, 0.47, -0.72), box(0.5, 0.1, 0.3, '#ffffff', 0.33, 0.47, -0.72), box(0.18, 0.06, 0.18, '#ff9fb0', 0.4, 0.51, 0.65), flower('#ffffff', -0.35, 0.49, 0.25, 2, true), flower('#ffffff', 0.15, 0.49, 0.6, 1.6, true), face(0, 0.72, -0.915, 1.6));
      break;
    case 'armoire':
      g.add(box(1.0, 1.85, 0.53, '#c9a57a', 0, 0.95, 0), box(1.04, 0.06, 0.57, '#b38a5c', 0, 1.9, 0), box(0.012, 1.7, 0.01, '#9c7146', 0, 0.98, 0.266),
        box(0.03, 0.2, 0.03, '#f0e2c8', -0.06, 1.0, 0.28), box(0.03, 0.2, 0.03, '#f0e2c8', 0.06, 1.0, 0.28),
        box(0.06, 0.08, 0.5, '#9c7146', -0.45, 0.04, 0), box(0.06, 0.08, 0.5, '#9c7146', 0.45, 0.04, 0), flower('#ff9ec0', -0.25, 1.45, 0.278, 2), flower('#ffffff', 0.25, 1.45, 0.278, 2));
      break;
    case 'chevet':
      g.add(box(0.38, 0.46, 0.36, '#c99a62', 0, 0.25, 0), box(0.3, 0.012, 0.01, '#9c7146', 0, 0.3, 0.181), box(0.08, 0.03, 0.03, '#f0e2c8', 0, 0.38, 0.19),
        cyl(0.06, 0.07, 0.04, '#7a6a5a', 8, 0.06, 0.5, -0.04), cyl(0.012, 0.012, 0.18, '#7a6a5a', 5, 0.06, 0.6, -0.04), (() => { const sh = cyl(0.06, 0.1, 0.12, '#ffe9b8', 8, 0.06, 0.72, -0.04, '#ffd37a'); sh.name = 'shade'; return sh; })());
      break;
    case 'maison': {   // grande niche : socle, cabine à toit pointu, grand trou rond sur le devant, et un petit coussin devant
      const hole = cyl(0.2, 0.2, 0.02, '#2a1c1e', 20, 0, 0.42, 0.405); hole.rotation.x = Math.PI / 2;
      const rim = cyl(0.235, 0.235, 0.015, '#8a5a3a', 20, 0, 0.42, 0.398); rim.rotation.x = Math.PI / 2;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.38, 4), mat('#d9695a')); roof.rotation.y = Math.PI / 4; roof.position.set(0, 0.97, 0);
      g.add(box(0.9, 0.08, 0.9, '#a87b4d', 0, 0.04, 0), box(0.78, 0.7, 0.78, '#e8c58f', 0, 0.43, 0), rim, hole,
        box(0.8, 0.05, 0.8, '#c99a62', 0, 0.8, 0), roof, cyl(0.045, 0.05, 0.12, '#8a5a3a', 8, 0.25, 1.1, -0.15),
        box(0.34, 0.04, 0.2, '#ff9fb0', 0, 0.1, 0.5), flower('#ffffff', -0.28, 0.66, 0.4, 1.3), flower('#ffe27a', 0.29, 0.22, 0.4, 1.1));
      break;
    }
    case 'radio': {
      const spk = cyl(0.055, 0.055, 0.012, '#4a3a3a', 14, -0.1, 0.15, 0.104); spk.rotation.x = Math.PI / 2;
      const knob = cyl(0.025, 0.025, 0.02, '#7a4a3a', 10, 0.1, 0.07, 0.106); knob.rotation.x = Math.PI / 2;
      const ant = cyl(0.004, 0.004, 0.3, '#8a8a8a', 4, -0.14, 0.4, -0.06); ant.rotation.z = 0.35;
      g.add(box(0.38, 0.24, 0.2, '#e9a86a', 0, 0.14, 0), box(0.4, 0.03, 0.22, '#c9824a', 0, 0.27, 0), box(0.14, 0.09, 0.012, '#fff3d6', 0.09, 0.17, 0.103), spk, knob, ant, face(0.09, 0.175, 0.112, 0.75), flower('#ff9ec0', 0.15, 0.3, 0.02, 0.8, true));
      break;
    }
    case 'commode':
      g.add(box(1.0, 0.78, 0.43, '#e9d5b5', 0, 0.41, 0), box(1.04, 0.04, 0.47, '#c99a62', 0, 0.82, 0));
      [0.2, 0.43, 0.66].forEach((y) => g.add(box(0.92, 0.012, 0.01, '#c9b08c', 0, y + 0.1, 0.216), box(0.1, 0.03, 0.03, '#a87b4d', 0, y, 0.23)));
      g.add(cyl(0.07, 0.06, 0.14, '#7fc7d9', 8, -0.3, 0.91, 0), ico(0.07, '#f0c75e', -0.3, 1.02, 0), face(-0.3, 0.92, 0.072, 0.7), flower('#ff9ec0', 0.28, 0.845, 0, 1.2, true));
      break;
  }
  return outline(g);
}

/** Rectangle au sol (m) d'un meuble placé. */
export function footprint(p: Placed) {
  const s = SIZE[p.k], swap = p.rot % 2 === 1, w = swap ? s.d : s.w, d = swap ? s.w : s.d;
  const cx = p.gx * GRID, cz = p.gz * GRID;
  return { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, block: s.block };
}

/** Hauteur (m) de la surface où un chat peut se poser. */
export const SURF: Partial<Record<Kind, number>> = { table: 0.4, canape: 0.44, panier: 0.17, arbre: 1.38, biblio: 1.52, tablerepas: 0.75, lit: 0.49, commode: 0.84, frigo: 1.22, armoire: 1.93, evier: 0.87 };

/** Prix (pièces) de chaque meuble. */
export const PRICE: Record<Kind, number> = { fenetre: 0, canape: 150, table: 75, tapis: 60, arbre: 200, panier: 60, plante: 40, biblio: 120, lampe: 50, 
  frigo: 180, evier: 120, cuisiniere: 140, tablerepas: 110, lit: 220, armoire: 170, chevet: 40, commode: 100, radio: 90, maison: 400 };
