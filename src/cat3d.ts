import * as THREE from 'three';
import { mix, lum } from './color';

export interface CatRig {
  group: THREE.Group; body: THREE.Group; torso: THREE.Mesh; head: THREE.Group;
  legs: THREE.Group[]; tail: THREE.Group[]; eyes: THREE.Group[]; nape: THREE.Vector3;
  pose: Record<'sit' | 'wash' | 'stretch' | 'sleep' | 'look' | 'scruff' | 'eat', number>;
}

/** Chat tout rond façon dessin (grosse tête, grosses pattes). Avant du chat = +Z, sol = Y 0. */
export type Coat = 'court' | 'long' | 'nu';
export type Face = 'ronde' | 'triangle' | 'plate';
export type Body = 'trapu' | 'moyen' | 'fin' | 'costaud';
export interface Traits { coat?: Coat; face?: Face; body?: Body; pelage?: import('./coat').Pelage; acc?: string[] }

/** Accessoires : un seul par emplacement (tête, visage, cou). Ils s'adaptent à la forme de la tête du chat. */
export type AccSlot = 'tete' | 'visage' | 'cou';
export interface AccDef { id: string; label: string; slot: AccSlot; price: number }
export const ACCS: AccDef[] = [
  { id: 'lunettes', label: 'Lunettes rondes', slot: 'visage', price: 60 },
  { id: 'soleil', label: 'Lunettes de soleil', slot: 'visage', price: 80 },
  { id: 'bonnet', label: 'Bonnet à pompon', slot: 'tete', price: 70 },
  { id: 'couronne', label: 'Couronne', slot: 'tete', price: 150 },
  { id: 'noeud', label: 'Nœud papillon', slot: 'cou', price: 50 },
  { id: 'collier', label: 'Collier à clochette', slot: 'cou', price: 40 },
];
export const accOf = (id: string) => ACCS.find((a) => a.id === id);

/** Texture de robe : base + motif. meridian = bandes du dos vers le ventre (corps, tête) ; ring = anneaux (pattes, queue). Haut de l'image = dos / base. */
const patCache = new Map<string, THREE.CanvasTexture>();
function patternTex(p: import('./coat').Pelage, ring: boolean): THREE.CanvasTexture {
  const key = `${ring ? 'r' : 'm'}|${p.kind}|${p.colors.join(',')}`, hit = patCache.get(key); if (hit) return hit;
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d')!;
  const [c0, c1 = c0, c2 = c1] = p.colors;
  let h = 2166136261; for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return ((h >>> 0) % 10000) / 10000; };
  g.fillStyle = c0; g.fillRect(0, 0, S, S);
  g.save(); if (ring) { g.translate(0, S); g.rotate(-Math.PI / 2); g.translate(0, 0); }   // en anneaux : on tourne le dessin d'un quart de tour
  if (p.kind === 'bicolore') {   // ventre, menton et bas des pattes dans la 2e couleur, avec une limite ondulée
    g.fillStyle = c1; g.beginPath(); g.moveTo(0, S * 0.62);
    for (let x = 0; x <= S; x += 8) g.lineTo(x, S * 0.62 + Math.sin(x / 22 + rnd() * 2) * 10);
    g.lineTo(S, S); g.lineTo(0, S); g.fill();
  } else if (p.kind === 'tigre') {   // rayures sombres
    g.fillStyle = c1;
    for (let x = 0; x < S; x += 22) { g.beginPath(); const w0 = 7 + rnd() * 5; g.moveTo(x, 0); g.quadraticCurveTo(x + w0 + rnd() * 6, S * 0.4, x + 4, S * (0.62 + rnd() * 0.15)); g.quadraticCurveTo(x - 2, S * 0.4, x, 0); g.fill(); }
    g.fillStyle = c2; g.fillRect(0, S * 0.78, S, S * 0.22);
  } else if (p.kind === 'ecaille' || p.kind === 'taches') {
    const n = p.kind === 'ecaille' ? 7 : 16, cols = p.kind === 'ecaille' ? [c1, c2] : [c1];
    for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.beginPath(); const r0 = p.kind === 'ecaille' ? 26 + rnd() * 36 : 9 + rnd() * 12; g.ellipse(rnd() * S, rnd() * S * 0.85, r0, r0 * (0.6 + rnd() * 0.5), rnd() * 3, 0, 7); g.fill(); }
    if (p.kind === 'ecaille') { g.fillStyle = c2; g.fillRect(0, S * 0.8, S, S * 0.2); }
  }
  g.restore();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; patCache.set(key, t); return t;
}

// ---------- style « dessin » : aplats, gros contour brun, formes toutes rondes, visage peint à plat ----------
const INK = '#3a2018', ROOT = 0.85;
const FLAT = (() => { const t = new THREE.DataTexture(new Uint8Array([70, 105, 132, 132]), 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const flat = (color: string, map?: THREE.Texture) => new THREE.MeshToonMaterial({ color: map ? '#ffffff' : color, gradientMap: FLAT, map: map ?? null });
const geoCache = new Map<string, THREE.BufferGeometry>();
const cached = (key: string, make: () => THREE.BufferGeometry) => { let g = geoCache.get(key); if (!g) { g = make(); geoCache.set(key, g); } return g; };

/** Forme d'une sphère déformée (joues larges, dessous aplati) : un point de la sphère unité → un point de la forme. */
interface Shape { rx: number; ry: number; rz: number; cheek: number; pear: number; flat: number }
const shapeK = (s: Shape, y: number) => 1 + s.cheek * Math.exp(-((y + 0.35) ** 2) / 0.12) + s.pear * Math.max(0, -y) - s.pear * 0.5 * Math.max(0, y);
const flatten = (s: Shape, y: number) => (y < -0.55 ? -0.55 + (y + 0.55) * (1 - s.flat) : y);
function deform(s: Shape, x: number, y: number, z: number, out = new THREE.Vector3()) {
  const k = shapeK(s, y);
  return out.set(x * k * s.rx, flatten(s, y) * s.ry, z * (1 + (k - 1) * 0.5) * s.rz);
}
/** Profondeur de la face avant de la forme au point (X, Y) : sert à poser les yeux et les lunettes. */
function frontZ(s: Shape, X: number, Y: number) {
  let y = Y / s.ry; if (y < -0.55) y = -0.55 + (y + 0.55) / (1 - s.flat);
  const k = shapeK(s, y), x = X / (k * s.rx);
  return Math.sqrt(Math.max(0, 1 - x * x - y * y)) * (1 + (k - 1) * 0.5) * s.rz;
}
const shape = (rx: number, ry: number, rz: number, cheek = 0, pear = 0, fl = 0.18): Shape => ({ rx, ry, rz, cheek, pear, flat: fl });
const sid = (s: Shape, w: number, h: number) => `b${s.rx},${s.ry},${s.rz},${s.cheek},${s.pear},${s.flat},${w},${h}`;
function blobGeo(s: Shape, w = 20, h = 14) {
  return cached(sid(s, w, h), () => {
    const g = new THREE.SphereGeometry(1, w, h), p = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { deform(s, p.getX(i), p.getY(i), p.getZ(i), v); p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); return g;
  });
}

// ---------- textures (tête et corps) ----------
const TW = 1024, TH = 512, PX = TW / (Math.PI * 2);   // 1 radian = PX pixels ; l'avant de la sphère est à u = 0,25
type G2 = CanvasRenderingContext2D;
function paint(key: string, base: string, draw: (g: G2) => void) {
  const hit = patCache.get(key); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = TW; c.height = TH; const g = c.getContext('2d')!;
  g.fillStyle = base; g.fillRect(0, 0, TW, TH); draw(g);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; patCache.set(key, t); return t;
}
const X = (a: number) => TW * 0.25 + a * PX, Y = (b: number) => TH * 0.5 + b * PX;
/** ellipse en radians autour du centre de la face (recopiée de part et d'autre de la couture) */
function el(g: G2, a: number, b: number, rx: number, ry: number, col: string, rot = 0) {
  g.fillStyle = col;
  for (const d of [-TW, 0, TW]) { g.beginPath(); g.ellipse(X(a) + d, Y(b), rx * PX, ry * PX, rot, 0, 7); g.fill(); }
}
function curve(g: G2, pts: number[][], w: number, col: string) {
  g.strokeStyle = col; g.lineWidth = w * PX; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(X(pts[0][0]), Y(pts[0][1]));
  for (let i = 1; i < pts.length; i += 2) g.quadraticCurveTo(X(pts[i][0]), Y(pts[i][1]), X(pts[i + 1][0]), Y(pts[i + 1][1]));
  g.stroke();
}
/** Couleurs d'une robe : fond, clair (museau, poitrail, pattes), marques. */
interface Robe { kind: import('./coat').Pattern | 'unie'; base: string; light: string; m1: string; m2: string }
function robeOf(hex: string, tr: Traits): Robe {
  const p = tr.pelage && tr.pelage.kind !== 'unie' && tr.pelage.colors.length > 1 ? tr.pelage : null;
  const tint = (c: string) => mix(c, '#ffffff', lum(c) < 0.22 ? 0.2 : 0.62);
  const nu = tr.coat === 'nu', skin = (c: string) => (nu ? mix(c, '#f2b3ab', 0.3) : c);
  if (!p) return { kind: 'unie', base: skin(hex), light: skin(tint(hex)), m1: skin(hex), m2: skin(hex) };
  const [c0, c1, c2 = c1] = p.colors;
  if (p.kind === 'bicolore') { const [dk, lt] = lum(c0) < lum(c1) ? [c0, c1] : [c1, c0]; return { kind: p.kind, base: skin(dk), light: skin(lt), m1: skin(lt), m2: skin(dk) }; }
  if (p.kind === 'tigre') return { kind: p.kind, base: skin(c0), light: skin(p.colors.length > 2 ? c2 : tint(c0)), m1: skin(c1), m2: skin(c1) };
  return { kind: p.kind, base: skin(c0), light: skin(tint(c0)), m1: skin(c1), m2: skin(c2) };
}
function headTex(r: Robe, face: Face, nu: boolean) {
  return paint(`head|${face}|${nu}|${r.kind}|${r.base}${r.light}${r.m1}${r.m2}`, r.base, (g) => {
    if (r.kind === 'tigre') {
      g.fillStyle = r.m1;
      for (const [a, l, w] of [[-0.24, 0.36, 0.05], [0, 0.5, 0.07], [0.24, 0.36, 0.05]]) { g.beginPath(); g.moveTo(X(a - w), Y(-1.45)); g.quadraticCurveTo(X(a), Y(-1.12 + l), X(a + w), Y(-1.45)); g.fill(); }
      for (const s of [-1, 1]) for (const b of [0.0, 0.19]) el(g, s * 1.12, b, 0.25, 0.048, r.m1, s * -0.12);
      el(g, Math.PI, -0.5, 0.5, 0.07, r.m1); el(g, Math.PI, -0.1, 0.6, 0.07, r.m1);
    }
    if (r.kind === 'ecaille') { el(g, -0.72, -0.72, 0.6, 0.55, r.m1, 0.3); el(g, 0.74, -0.8, 0.55, 0.48, r.m2, -0.4); el(g, 2.3, 0, 0.7, 0.6, r.m1); el(g, -2.4, -0.2, 0.7, 0.55, r.m2); el(g, 1.05, 0.25, 0.3, 0.26, r.m1); }
    if (r.kind === 'taches') for (const [a, b, s] of [[-0.55, -0.82, 0.2], [0.2, -1.05, 0.12], [0.8, -0.6, 0.17], [-1.2, -0.15, 0.13], [1.25, 0.2, 0.14], [2.2, -0.4, 0.3], [-2.5, 0.1, 0.25]]) el(g, a, b, s, s * 0.8, r.m1, a);
    if (r.kind === 'bicolore') {   // museau clair qui remonte en pointe entre les yeux
      g.fillStyle = r.light; g.beginPath(); g.moveTo(X(-1.25), Y(0.75));
      g.bezierCurveTo(X(-0.95), Y(0.12), X(-0.22), Y(0.34), X(0), Y(-0.34)); g.bezierCurveTo(X(0.22), Y(0.34), X(0.95), Y(0.12), X(1.25), Y(0.75));
      g.bezierCurveTo(X(0.7), Y(1.6), X(-0.7), Y(1.6), X(-1.25), Y(0.75)); g.fill();
    } else if (face === 'triangle') el(g, 0, 0.55, 0.27, 0.26, r.light); else if (face === 'plate') el(g, 0, 0.3, 0.5, 0.3, r.light); else el(g, 0, 0.42, 0.46, 0.27, r.light);
    if (nu) for (const [b, w] of [[-0.72, 0.22], [-0.58, 0.14]]) curve(g, [[-w, b], [0, b + 0.07], [w, b]], 0.018, mix(r.base, INK, 0.3));
    const ex = HEADS[face].lon, dark = lum(r.kind === 'bicolore' ? r.light : r.light) < 0.2;
    const line = dark ? '#f3e9dc' : INK, my = HEADS[face].nose;
    for (const s of [-1, 1]) {
      el(g, s * (ex + 0.29), 0.37, 0.16, 0.085, 'rgba(255,105,135,.55)');
      for (const [b, t] of [[0.3, -0.04], [0.44, 0.05]]) curve(g, [[s * 0.9, b], [s * 1.08, b + t * 0.3], [s * 1.32, b + t]], 0.017, lum(r.base) < 0.22 ? '#f3e9dc' : INK);
    }
    const nose = (w: number, h: number) => { g.fillStyle = '#e8788c'; g.beginPath(); g.moveTo(X(-w), Y(my - h)); g.quadraticCurveTo(X(0), Y(my - h * 1.8), X(w), Y(my - h)); g.quadraticCurveTo(X(0), Y(my + h * 1.9), X(-w), Y(my - h)); g.fill(); };
    if (face === 'plate') {   // petit nez large et retroussé, cassure au-dessus, bouche courte aux coins tombants, joues bombées
      curve(g, [[-0.085, my - 0.085], [0, my - 0.055], [0.085, my - 0.085]], 0.022, line);
      nose(0.075, 0.03);
      curve(g, [[0, my + 0.03], [0, my + 0.07], [0, my + 0.1]], 0.024, line);
      curve(g, [[-0.14, my + 0.12], [-0.08, my + 0.165], [0, my + 0.1], [0.08, my + 0.165], [0.14, my + 0.12]], 0.028, line);
    } else if (face === 'triangle') {   // arête longue et droite jusqu'à un petit museau
      for (const s of [-1, 1]) curve(g, [[s * 0.12, 0.08], [s * 0.075, my * 0.6], [s * 0.05, my - 0.07]], 0.012, mix(r.base, INK, 0.28));
      nose(0.05, 0.035);
      curve(g, [[0, my + 0.02], [0, my + 0.06], [0, my + 0.08]], 0.02, line);
      curve(g, [[-0.1, my + 0.085], [-0.055, my + 0.14], [0, my + 0.08], [0.055, my + 0.14], [0.1, my + 0.085]], 0.026, line);
    } else {
      nose(0.06, 0.04);
      curve(g, [[0, my + 0.02], [0, my + 0.07], [0, my + 0.085]], 0.022, line);
      curve(g, [[-0.15, my + 0.085], [-0.09, my + 0.185], [0, my + 0.085], [0.09, my + 0.185], [0.15, my + 0.085]], 0.03, line);
    }
  });
}
function bodyTex(r: Robe) {
  return paint(`body|${r.kind}|${r.base}${r.light}${r.m1}${r.m2}`, r.base, (g) => {
    if (r.kind === 'tigre') for (const s of [-1, 1]) for (const b of [-0.45, -0.1, 0.25]) el(g, s * 1.6, b, 0.45, 0.065, r.m1, s * 0.15);
    if (r.kind === 'tigre') for (const b of [-0.6, -0.2, 0.2]) el(g, Math.PI, b, 0.6, 0.07, r.m1);
    if (r.kind === 'ecaille') { el(g, 1.4, -0.2, 0.65, 0.6, r.m1); el(g, -1.6, 0.2, 0.6, 0.55, r.m2); el(g, Math.PI, -0.5, 0.7, 0.5, r.m1); }
    if (r.kind === 'taches') for (const [a, b] of [[-1.3, -0.3], [1.2, 0.1], [2.4, -0.4], [-2.3, 0.3], [3.1, 0.2], [-0.9, -0.55], [1.7, -0.6]]) el(g, a, b, 0.2, 0.17, r.m1, a);
    el(g, 0, 0.2, r.kind === 'unie' ? 0.55 : 0.72, 0.82, r.light);
  });
}
/** Proportions de chaque type de tête, d'après les standards de race. */
const HEADS = {
  ronde: { shape: [0.3, 0.235, 0.24, 0.13] as const, ear: { w: 0.095, h: 0.155, x: 0.58, y: 0.6, tilt: 0.42 }, lon: 0.45, lat: 0.08, eye: 0.112, almond: 0, nose: 0.3 },
  // persan / exotic : crâne rond et large, petites oreilles rondes très écartées et basses, grands yeux ronds écartés, nez minuscule presque entre les yeux
  plate: { shape: [0.318, 0.258, 0.228, 0.17, 0.04] as const, ear: { w: 0.074, h: 0.108, x: 0.76, y: 0.6, tilt: 0.62 }, lon: 0.56, lat: 0.03, eye: 0.128, almond: 0, nose: 0.1 },
  // siamois : tête en coin, très grandes oreilles larges à la base qui prolongent le triangle, yeux en amande obliques, long nez fin
  triangle: { shape: [0.278, 0.232, 0.236, 0, -0.4, 0.08] as const, ear: { w: 0.118, h: 0.215, x: 0.66, y: 0.52, tilt: 0.7 }, lon: 0.45, lat: -0.02, eye: 0.142, almond: 1, nose: 0.42 },
};
/** œil : grand, sombre, avec la couleur choisie en croissant et deux reflets */
function eyeTex(col: string, almond = 0) {
  const key = `eye|${col}|${almond}`, hit = patCache.get(key); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
  const disc = (x: number, y: number, r: number, f: string) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  if (almond) {   // amande penchée vers le nez (almond = côté : -1 gauche, 1 droite)
    const path = (rx: number, ry: number) => { g.beginPath(); g.moveTo(-rx, 0); g.quadraticCurveTo(0, -ry * 2, rx, 0); g.quadraticCurveTo(0, ry * 1.8, -rx, 0); };
    g.save(); g.translate(64, 64); g.rotate(-almond * 0.26);
    path(63, 47); g.fillStyle = INK; g.fill(); path(53, 38); g.fillStyle = col; g.fill();
    g.save(); g.clip(); disc(0, -2, 27, '#24121a'); g.restore(); g.restore();
    disc(50, 50, 13, '#ffffff'); disc(79, 73, 6, '#ffffff');
  } else { disc(64, 64, 63, INK); disc(64, 67, 53, col); disc(64, 56, 45, '#24121a'); disc(44, 40, 20, '#ffffff'); disc(86, 86, 9, '#ffffff'); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; patCache.set(key, t); return t;
}
/** petit morceau courbe posé sur la tête, centré sur (cx, cy) : il peut s'écraser pour cligner */
function decal(s: Shape, cx: number, cy: number, w: number, h: number, mat: THREE.Material) {
  const g = new THREE.PlaneGeometry(w, h, 14, 14), p = g.getAttribute('position') as THREE.BufferAttribute, z0 = frontZ(s, cx, cy);
  for (let i = 0; i < p.count; i++) p.setZ(i, frontZ(s, cx + p.getX(i), cy + p.getY(i)) - z0 + 0.006);
  const m = new THREE.Mesh(g, mat); m.userData.decal = true; return m;
}
/** oreille : triangle aux pointes arrondies, avec un biseau doux */
function earGeo(w: number, h: number) {
  return cached(`ear${w},${h}`, () => {
    const s = new THREE.Shape(); s.moveTo(-w, 0); s.quadraticCurveTo(-w * 0.8, h * 0.72, -w * 0.16, h * 0.97); s.quadraticCurveTo(0, h * 1.07, w * 0.16, h * 0.97); s.quadraticCurveTo(w * 0.8, h * 0.72, w, 0); s.quadraticCurveTo(0, -h * 0.25, -w, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.026, bevelSize: 0.016, bevelSegments: 4, curveSegments: 10 }); g.translate(0, 0, -0.025); return g;
  });
}
/** grosse patte : coussin aplati avec deux sillons qui dessinent les doigts */
function toes(mat: THREE.Material, rx: number, ry: number, rz: number) {
  const g = new THREE.Group(), s = shape(rx, ry, rz, 0, 0, 0.45);
  g.add(new THREE.Mesh(blobGeo(s), mat));
  for (const k of [-0.33, 0.33]) {
    const geo = cached(`toe${k},${rx},${ry},${rz}`, () => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 10; i++) { const a = -0.2 + (i / 10) * 0.66, u = k * (1 - 0.12 * a), c = Math.sqrt(1 - u * u); pts.push(new THREE.Vector3(u * rx, Math.sin(a) * c * ry, Math.cos(a) * c * rz).multiplyScalar(1.015)); }
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.0034, 5, false);
    });
    // un trait discret, dans la teinte de la patte
    const line = (mat as THREE.MeshToonMaterial).color.clone().lerp(new THREE.Color(INK), 0.34);
    const t = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: line })); t.userData.decal = true; g.add(t);
  }
  return g;
}

export function buildCat(hex: string, eyeHex: string, tr: Traits = {}): CatRig {
  const coat = tr.coat ?? 'court', face = tr.face ?? 'ronde', long = coat === 'long', nu = coat === 'nu';
  const bd = tr.body ?? 'moyen';
  const bw = { trapu: 1.14, moyen: 1, fin: 0.82, costaud: 1.16 }[bd];          // largeur du corps
  const ll = { trapu: 0.72, moyen: 1, fin: 1.55, costaud: 1.14 }[bd];              // longueur des pattes
  const pw = { trapu: 1.08, moyen: 1, fin: 0.82, costaud: 1.14 }[bd];          // grosseur des pattes
  const lift = 0.12 * (ll - 1);
  const r = robeOf(hex, tr);
  const baseM = flat(r.base), lightM = flat(r.light);
  const tabby = r.kind === 'tigre' || r.kind === 'ecaille' || r.kind === 'taches';
  const ringM = tabby && tr.pelage ? flat('#ffffff', patternTex(tr.pelage, true)) : baseM;
  const pawM = lightM;

  const group = new THREE.Group(); group.rotation.order = 'YXZ';
  const root = new THREE.Group(); root.scale.setScalar(ROOT); group.add(root);

  // corps : une poire bien ronde sous la tête
  const body = new THREE.Group();
  const bs = shape((long ? 0.21 : nu ? 0.165 : 0.19) * bw, { trapu: 0.165, moyen: 0.17, fin: 0.18, costaud: 0.19 }[bd], (long ? 0.19 : nu ? 0.15 : 0.17) * { trapu: 1.08, moyen: 1, fin: 0.9, costaud: 1.14 }[bd], 0, 0.12, 0.04);   // dessous arrondi
  const torso = new THREE.Mesh(blobGeo(bs, 30, 20), flat('#ffffff', bodyTex(r)));
  torso.position.set(0, 0.187 + lift, -0.04); torso.userData.sy = 1; torso;
  body.add(torso); root.add(body);

  // tête : très large, avec de grosses joues
  // plate (type persan) : grosse tête bien ronde, joues pleines, face courte ; triangle (type siamois) : un coin qui s'affine jusqu'au museau
  const F = HEADS[face];
  const [rx, ry, rz, cheek, pear, fl] = F.shape as readonly number[];
  const hs = shape(rx, ry, rz, cheek, pear ?? 0, fl ?? 0.18);
  const head = new THREE.Group(); head.position.set(0, 0.46 + lift, 0.03); head.userData.hy = 0.46 + lift; head.userData.hz = 0.03;
  head.scale.setScalar({ trapu: 1.02, moyen: 1, fin: 0.93, costaud: 0.98 }[bd]);
  head.add(new THREE.Mesh(blobGeo(hs, 40, 28), flat('#ffffff', headTex(r, face, nu))));

  // oreilles
  const ek = nu && face === 'ronde' ? 1.45 : 1, ear = F.ear;
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(s * hs.rx * ear.x, hs.ry * ear.y, -0.01); g.rotation.z = -s * ear.tilt; g.rotation.y = s * 0.45;   // tournée un peu vers l'extérieur : vue de côté, ce n'est pas une baguette
    const col = r.kind === 'ecaille' ? (s < 0 ? r.m1 : r.m2) : r.base;
    g.add(new THREE.Mesh(earGeo(ear.w * ek, ear.h * ek), flat(col)));
    const inner = new THREE.Mesh(cached(`ei${face}${ek}`, () => {
      const p = new THREE.Shape(), W = ear.w * 0.56 * ek, H = ear.h * 0.66 * ek; p.moveTo(-W, 0); p.quadraticCurveTo(-W * 0.75, H * 0.75, 0, H); p.quadraticCurveTo(W * 0.75, H * 0.75, W, 0); p.quadraticCurveTo(0, -H * 0.2, -W, 0);
      return new THREE.ShapeGeometry(p, 16);
    }), new THREE.MeshBasicMaterial({ color: '#ffa9b4' }));
    inner.position.set(0, 0.027 * ek, 0.053); inner.userData.decal = true; g.add(inner); head.add(g);
    if (long) for (const [y, rz] of [[-0.06, 1.75], [-0.11, 2.15]]) {       // touffes de joues
      const t = new THREE.Mesh(cached('tuft', () => new THREE.ConeGeometry(0.042, 0.12, 12)), lightM); t.position.set(s * hs.rx * 1.04, y, -0.01); t.rotation.z = -s * rz; t.scale.z = 0.5; head.add(t);   // mèches pointues
    }
  }
  // grands yeux (à part du visage pour pouvoir cligner)
  const { lon, lat } = F;
  const ep = deform(hs, Math.sin(lon) * Math.cos(lat), -Math.sin(lat), Math.cos(lon) * Math.cos(lat));
  const ex = ep.x, ey = ep.y, ew = F.eye;
    const eyes: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const eg = new THREE.Group(); eg.position.set(s * ex, ey, frontZ(hs, s * ex, ey)); eg.userData.s = 1;
    eg.add(decal(hs, s * ex, ey, ew, ew * 1.04, new THREE.MeshBasicMaterial({ map: eyeTex(eyeHex, F.almond * s), alphaTest: 0.5 }))); head.add(eg); eyes.push(eg);
  }

  // accessoires : placés d'après les dimensions de la tête et la position des yeux
  const Rx = hs.rx, Ry = hs.ry, K = Rx / 0.2;
  for (const id of tr.acc ?? []) {
    const add = (m: THREE.Object3D) => { head.add(m); return m; };
    const mesh = (g: THREE.BufferGeometry, col: string) => new THREE.Mesh(g, flat(col));
    if (id === 'lunettes' || id === 'soleil') {
      const sun = id === 'soleil', rr = ew * 0.66, zz = frontZ(hs, ex, ey) + 0.028;
      for (const s of [-1, 1]) {
        const g = new THREE.Group(); g.position.set(s * ex, ey, zz); g.rotation.y = s * lon * 0.55;
        g.add(mesh(new THREE.TorusGeometry(rr, 0.01, 8, 28), sun ? '#2a2630' : '#4a3a46'));
        const lens = new THREE.Mesh(new THREE.CircleGeometry(rr, 24), new THREE.MeshBasicMaterial(sun ? { color: '#2b2a36' } : { color: '#bfe3ff', transparent: true, opacity: 0.12, depthWrite: false })); lens.position.z = 0.003; lens.userData.decal = true; g.add(lens);
        if (sun) { const gl = new THREE.Mesh(new THREE.CircleGeometry(rr * 0.22, 12), new THREE.MeshBasicMaterial({ color: '#ffffff' })); gl.position.set(-rr * 0.35, rr * 0.35, 0.006); gl.userData.decal = true; g.add(gl); }
        add(g);
      }
      const br = mesh(new THREE.CylinderGeometry(0.008, 0.008, Math.max(0.02, ex * 2 - rr * 2 + 0.02), 8), '#4a3a46'); br.rotation.z = Math.PI / 2; br.position.set(0, ey + 0.012, frontZ(hs, 0, ey) + 0.02); add(br);
    } else if (id === 'bonnet') {
      const R = 0.19, cap = mesh(cached('cap', () => new THREE.SphereGeometry(R, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.5)), '#e8564f');
      cap.scale.set(1.15, 0.85, 1.05); cap.position.set(0, Ry * 0.66, -0.03); cap.rotation.x = -0.22;
      const cuff = mesh(new THREE.TorusGeometry(R * 1.12, 0.033, 12, 32), '#fff1e0'); cuff.rotation.x = Math.PI / 2 - 0.22; cuff.scale.set(1.03, 0.92, 1); cuff.position.set(0, Ry * 0.68, -0.028);
      const pom = mesh(new THREE.SphereGeometry(0.055, 18, 14), '#fff1e0'); pom.position.set(0, Ry * 0.66 + 0.19, -0.075);
      add(cap); add(cuff); add(pom);
    } else if (id === 'couronne') {
      const g = new THREE.Group(); g.position.set(0, Ry * 1.01, -0.01); g.rotation.x = -0.1; g.scale.setScalar(K * 0.82);
      const ring = mesh(new THREE.CylinderGeometry(0.076, 0.082, 0.048, 24, 1, false), '#ffc83d'); g.add(ring);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, sp = mesh(new THREE.ConeGeometry(0.025, 0.065, 10), '#ffc83d'); sp.position.set(Math.sin(a) * 0.058, 0.052, Math.cos(a) * 0.058); g.add(sp); const gem = mesh(new THREE.SphereGeometry(0.011, 8, 6), i % 2 ? '#4fa8d8' : '#e8564f'); gem.position.set(Math.sin(a) * 0.084, 0, Math.cos(a) * 0.084); g.add(gem); }
      add(g);
    } else if (id === 'noeud' || id === 'collier') {
      const col = id === 'collier' ? '#e8564f' : '#3b5bdb', ny = -Ry * 0.86;
      const ring = mesh(new THREE.TorusGeometry(Rx * 0.56, 0.018, 10, 36), col); ring.rotation.x = Math.PI / 2 + 0.16; ring.scale.set(1, 0.9, 1); ring.position.set(0, ny, 0); add(ring);
      const fz = Rx * 0.56 * 0.9 + 0.025, fy = ny - 0.04;
      if (id === 'collier') {
        const bell = mesh(new THREE.SphereGeometry(0.035, 16, 12), '#ffc83d'); bell.position.set(0, fy, fz); add(bell);
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.006, 0.006), new THREE.MeshBasicMaterial({ color: INK })); slot.position.set(0, fy - 0.008, fz + 0.034); add(slot);
      } else {
        for (const s of [-1, 1]) { const w = mesh(new THREE.ConeGeometry(0.048, 0.09, 4), col); w.rotation.z = -s * Math.PI / 2; w.scale.set(1, 1, 0.55); w.position.set(s * 0.05, fy + 0.008, fz); add(w); }
        const kn = mesh(new THREE.SphereGeometry(0.024, 12, 10), '#2f4ab8'); kn.position.set(0, fy + 0.008, fz + 0.012); add(kn);
      }
    }
  }
  root.add(head);

  // pattes (0 = avant gauche, 1 = arrière droite, 2 = avant droite, 3 = arrière gauche)
  const legs: THREE.Group[] = [];
  const legLen = 0.1 * ll, lr = 0.056 * (nu ? 0.85 : long ? 1.1 : 1) * pw;
  for (const [s, front] of [[-1, true], [1, false], [1, true], [-1, false]] as const) {
    const g = new THREE.Group();
    if (front) {
      g.position.set(s * 0.076 * bw, 0.2 + lift * 1.6, 0.105);
      const leg = new THREE.Mesh(cached(`leg${lr},${legLen}`, () => new THREE.CapsuleGeometry(lr, legLen, 5, 14)), r.kind === 'tigre' || r.kind === 'taches' ? baseM : pawM);
      leg.position.y = -0.055 - lift * 0.8; leg.rotation.x = -0.14;
      const paw = toes(pawM, 0.083 * pw, 0.058 * pw, 0.096 * pw); paw.position.set(s * 0.008, -0.148 - lift * 1.6, 0.055);
      g.add(leg, paw); g.userData.paw = paw; g.userData.leg = leg;
    } else {
      g.position.set(s * 0.108 * bw, 0.17 + lift * 1.6, -0.075);
      const hip = new THREE.Mesh(blobGeo(shape(0.082 * pw, 0.09, 0.098)), baseM);
      const paw = toes(pawM, 0.072 * pw, 0.053 * pw, 0.105 * pw);
      g.add(hip, paw); g.userData.paw = paw; g.userData.hip = hip;
      // debout : patte sous la hanche ; assis : cuisse sortie et grand pied en avant
      g.userData.stand = { hip: [0, -0.035, -0.005], paw: [0, -0.118 - lift * 1.6, 0.012], yaw: 0 };
      g.userData.sit = { hip: [s * 0.04, -0.075 - lift * 1.6, 0.015], paw: [s * 0.078, -0.122 - lift * 1.6, 0.145], yaw: s * 0.3 };
      poseBack(g, 0);
    }
    root.add(g); legs.push(g);
  }

  // queue : un tube épais et lisse, déformé par 4 os ; elle part sur le côté pour rester visible
  const tail: THREE.Group[] = [];
  const tr0 = (long ? 0.078 : nu ? 0.028 : 0.05) * (bd === 'costaud' ? 1.1 : 1), tr1 = tr0 * 0.92;
  const angles = [-1.5, 0.45, 0.6, 0.6], SEG = 0.14, TL = SEG * angles.length;
  const makeTail = (extra: number) => {
    const tg = new THREE.CylinderGeometry(tr1 + extra, tr0 + extra, TL, 12, 20, true); tg.translate(0, TL / 2, 0);
    const tp = tg.getAttribute('position'), idx: number[] = [], wts: number[] = [];
    for (let i = 0; i < tp.count; i++) {
      const t = Math.min(angles.length - 1 - 1e-4, Math.max(0, tp.getY(i) / SEG - 0.5)), b0 = Math.floor(t), f = t - b0;
      idx.push(b0, Math.min(b0 + 1, angles.length - 1), 0, 0); wts.push(1 - f, f, 0, 0);
    }
    tg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4)); tg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4));
    return tg;
  };
  const bones: THREE.Bone[] = [];
  angles.forEach((_, i) => { const bn = new THREE.Bone(); bn.position.set(0, i === 0 ? 0 : SEG, 0); if (i) bones[i - 1].add(bn); bones.push(bn); });
  const tailRoot = new THREE.Group(); tailRoot.position.set(0.015, 0.13 + lift, -0.04 - bs.rz * 0.6); tailRoot.rotation.y = -1.0;   // la racine est dans le corps, jamais à côté
  const tailM = r.kind === 'ecaille' ? flat(r.m1) : ringM;
  const tailMesh = new THREE.SkinnedMesh(makeTail(0), tailM); tailMesh.frustumCulled = false;
  tailRoot.add(bones[0], tailMesh); body.add(tailRoot);
  group.updateMatrixWorld(true); const skel = new THREE.Skeleton(bones); tailMesh.bind(skel);
  const tip = new THREE.Mesh(blobGeo(shape(tr1 * 1.06, tr1 * 1.06, tr1 * 1.06, 0, 0, 0)), r.kind === 'bicolore' || r.kind === 'tigre' ? lightM : tailM); tip.position.y = SEG; bones[bones.length - 1].add(tip);
  bones.forEach((bn, i) => { bn.rotation.x = angles[i]; tail.push(bn as unknown as THREE.Group); });

  // la peau du cou : c'est par ce point qu'on attrape le chat
  const nape = new THREE.Vector3(0, (0.46 + lift + 0.13) * ROOT, -0.11 * ROOT);
  return { group, body, torso, head, legs, tail, eyes, nape, pose: { sit: 0, wash: 0, stretch: 0, sleep: 0, look: 0, scruff: 0, eat: 0 } };
}
/** patte arrière entre debout (0) et assise (1) */
function poseBack(g: THREE.Group, k: number) {
  const { stand: a, sit: b, hip, paw } = g.userData;
  hip.position.set(...(a.hip.map((v: number, i: number) => v + (b.hip[i] - v) * k) as [number, number, number]));
  paw.position.set(...(a.paw.map((v: number, i: number) => v + (b.paw[i] - v) * k) as [number, number, number]));
  paw.rotation.y = a.yaw + (b.yaw - a.yaw) * k;
}

const UP = new THREE.Vector3(0, 1, 0), WASH = new THREE.Vector3(), ARM = new THREE.Vector3(), TURN = new THREE.Quaternion();
export type Act = '' | 'sit' | 'look' | 'wash' | 'stretch' | 'sleep' | 'held' | 'eat';

/**
 * walk : 0 (à l'arrêt) → 1 (marche) ; phase : cycle de marche ; t : temps ; act : action en cours (poses douces) ;
 * dt : durée de l'image, pour fondre d'une pose à l'autre. Pattes avant = 0 et 2, pattes arrière = 1 et 3.
 */
export function animateCat(r: CatRig, t: number, walk: number, phase: number, seed = 0, act: Act = '', dt = 0.016): void {
  const P = r.pose, k = 1 - Math.exp(-dt * 6);
  const target = { sit: act === 'sit' || act === 'wash' || act === 'look' ? 1 : 0, wash: act === 'wash' ? 1 : 0, stretch: act === 'stretch' ? 1 : 0, sleep: act === 'sleep' ? 1 : 0, look: act === 'look' ? 1 : 0, scruff: act === 'held' ? 1 : 0, eat: act === 'eat' ? 1 : 0 };
  (Object.keys(target) as (keyof typeof target)[]).forEach((n) => { P[n] += (target[n] - P[n]) * k; });
  const w = walk * (1 - P.scruff) * (1 - P.sit) * (1 - P.sleep) * (1 - P.eat);
  const sitK = P.sit * (1 - P.sleep) * (1 - P.stretch) * (1 - P.scruff);

  const breathe = 1 + Math.sin(t * (2.1 - P.sleep * 0.8) + seed) * (0.022 + 0.03 * P.sleep) * (1 - w * 0.6);
  r.torso.scale.y = (r.torso.userData.sy ?? 1) * breathe * (1 + 0.24 * P.scruff);   // tenu, il s'allonge un peu
  r.torso.scale.x = r.torso.scale.z = 1 - 0.14 * P.scruff;
  const bob = Math.abs(Math.sin(phase * 2)) * 0.008 * w;
  r.body.position.y = bob - 0.02 * sitK - 0.05 * P.sleep - 0.035 * P.scruff;
  r.body.rotation.set(-0.06 * sitK + 0.22 * P.stretch + 0.14 * P.eat, 0, Math.sin(phase) * 0.03 * w);
  const hy = r.head.userData.hy ?? 0.46, hz = r.head.userData.hz ?? 0.03;
  r.head.position.y = hy + bob + Math.sin(t * 2.1 + seed) * 0.004 - 0.02 * P.wash - 0.04 * P.stretch - 0.17 * P.sleep - 0.015 * sitK - 0.11 * P.eat - 0.012 * P.eat * Math.abs(Math.sin(t * 7));
  r.head.position.z = hz + 0.02 * P.stretch + 0.04 * P.sleep + 0.06 * P.eat;
  r.head.position.y += 0.035 * P.scruff;
  r.head.rotation.x = Math.sin(phase * 2) * 0.02 * w + (0.28 + Math.sin(t * 10) * 0.09) * P.wash + 0.3 * P.sleep + 0.12 * P.scruff + (0.45 + Math.sin(t * 7) * 0.07) * P.eat;
  r.head.rotation.y = Math.sin(t * 1.1 + seed) * 0.6 * P.look;
  r.head.rotation.z = Math.sin(phase) * -0.04 * w + Math.sin(t * 0.7 + seed) * 0.05 * sitK + 0.18 * P.sleep;

  r.legs.forEach((l, i) => {
    const front = i === 0 || i === 2;
    // marche de chat : une patte après l'autre (arrière, avant du même côté, puis l'autre côté). Elle reste posée et
    // recule sous le corps les trois quarts du temps, puis se lève à peine pour revenir devant.
    const u = (((phase / (Math.PI * 2) + [0.25, 0.5, 0.75, 0][i]) % 1) + 1) % 1, air = u < 0.3, q = air ? u / 0.3 : (u - 0.3) / 0.7;
    // étirement et sommeil : les pattes avant glissent devant, à plat sur le sol (elles ne pivotent pas en l'air)
    const reach = front ? 0.1 * P.stretch + 0.04 * P.sleep : 0;
    const stepZ = (air ? -Math.cos(Math.PI * q) : 1 - 2 * q) * 0.075 * w + reach, stepY = air ? Math.sin(Math.PI * q) * 0.04 * w : 0;
    let rx = 0;
    l.rotation.set(rx, 0, 0);
    const by = l.userData.by ?? (l.userData.by = l.position.y);
    l.position.y = by - 0.045 * P.sleep - 0.03 * P.scruff;
    const h = P.scruff;
    if (!front) {
      poseBack(l, Math.max(sitK, P.sleep));
      const { hip, paw } = l.userData;        // tenu : la cuisse s'étire et le pied tombe plus bas que le ventre
      hip.scale.set(1 - 0.12 * h, 1 + 0.6 * h, 1 - 0.12 * h); hip.position.y += stepY * 0.3 - 0.05 * h; paw.position.y += stepY - 0.115 * h;
      hip.position.z += stepZ * 0.35; paw.position.z += stepZ;
    } else {
      const { leg, paw } = l.userData;        // tenu : les pattes avant s'allongent
      const ly = leg.userData.y ?? (leg.userData.y = leg.position.y), py = paw.userData.y ?? (paw.userData.y = paw.position.y);
      const lz = leg.userData.z ?? (leg.userData.z = leg.position.z), pz = paw.userData.z ?? (paw.userData.z = paw.position.z);
      leg.scale.y = 1 + 0.75 * h; leg.position.y = ly + stepY * 0.5 - 0.055 * h; paw.position.y = py + stepY - 0.11 * h;
      leg.position.x = leg.userData.x ?? (leg.userData.x = leg.position.x); paw.position.x = paw.userData.x ?? (paw.userData.x = paw.position.x);   // la toilette les déplace
      leg.position.z = lz + stepZ * 0.5; paw.position.z = pz + stepZ; leg.rotation.x = -0.14 - Math.atan(stepZ / 0.17);
    }
    l.userData.paw.rotation.x = 0; l.userData.paw.rotation.z = 0;
    if (front) { l.userData.leg.rotation.y = 0; l.userData.leg.rotation.z = 0; }
    if (i === 0 && P.wash > 0.001) {
      // toilette : la patte monte juste devant le museau (jamais dedans), coussinets vers la langue, le bras suit
      const { leg, paw } = l.userData, lift = (r.head.userData.hy ?? 0.46) - 0.46, lick = Math.sin(t * 10) * 0.01;
      paw.position.lerp(WASH.set(0.05, 0.075 - 0.6 * lift + lick, 0.235), P.wash); paw.rotation.x = -1.15 * P.wash;
      const arm = WASH.copy(paw.position).addScaledVector(UP, -0.03 * P.wash), len = arm.length();
      leg.quaternion.slerp(TURN.setFromUnitVectors(UP, ARM.copy(arm).divideScalar(-len)), P.wash);
      leg.position.lerp(arm.multiplyScalar(0.5), P.wash); leg.scale.y = 1 + (len / 0.17 - 1) * P.wash;
    }
  });
  r.tail.forEach((s, i) => { s.rotation.z = Math.sin(t * 2.3 + seed + i * 0.6) * (0.13 + 0.12 * (1 - w)) * (1 - 0.6 * P.sleep) * (1 - P.scruff); });

  const c = (t * 0.6 + seed) % 5;
  let lid = c > 4.82 ? Math.max(0.1, Math.abs((c - 4.91) / 0.09)) : 1;
  lid = Math.min(lid, 1 - 0.9 * P.sleep);
  r.eyes.forEach((e) => { e.scale.y = Math.max(0.1, lid) * (e.userData.s ?? 1); });
}

// ---------- tenu par la peau du cou : le corps et les pattes pendent et se balancent ----------
export interface Dangle { a: number[]; v: number[] }
export const newDangle = (): Dangle => ({ a: new Array(26).fill(0), v: new Array(26).fill(0) });
/**
 * À appeler après animateCat tant que le chat pend. ax / az : accélération du point tenu, vers la droite du chat / vers
 * l'arrière ; tx / tz : inclinaison du corps entier. Chaque morceau est un petit pendule qui retarde, avec son propre rythme.
 * amount : 0 (posé) → 1 (tenu).
 */
export function dangleCat(r: CatRig, s: Dangle, dt: number, ax: number, az: number, tx: number, tz: number, amount: number): void {
  const step = (i: number, rest: number, w: number, zeta: number, force: number, max: number) => {
    const n = 4, h = dt / n;
    for (let j = 0; j < n; j++) {
      s.v[i] += (-w * w * (s.a[i] - rest) - 2 * zeta * w * s.v[i] + force) * h;
      s.a[i] += s.v[i] * h;
      if (Math.abs(s.a[i] - rest) > max) { s.a[i] = rest + Math.sign(s.a[i] - rest) * max; s.v[i] *= -0.3; }
    }
    return s.a[i] * amount;
  };
  r.legs.forEach((l, i) => {
    const front = i === 0 || i === 2, side = i === 1 || i === 2 ? 1 : -1;
    const w = front ? 9.5 + side * 0.9 : 8 + side * 0.7;
    // jambe (lente à suivre), puis la patte au bout, encore en retard sur la jambe : double pendule
    const lz = step(i * 4, side * 0.08 - tz * 0.6, w * 1.25, 0.34, -ax * 1.9, 0.5);
    const lx = step(i * 4 + 1, (front ? -0.16 : 0.08) - tx * 0.6, w * 1.16, 0.36, -az * 1.9, 0.5);
    l.rotation.x += lx; l.rotation.z += lz;
    l.userData.paw.rotation.z += step(i * 4 + 2, 0, w * 1.8, 0.4, -s.v[i * 4] * 4, 0.25);
    l.userData.paw.rotation.x += step(i * 4 + 3, front ? 0.2 : 0.35, w * 1.8, 0.4, -s.v[i * 4 + 1] * 4, 0.25);
  });
  const bz = step(16, -tz * 0.25, 10, 0.38, -ax * 1.1, 0.25), bx = step(17, -tx * 0.25, 10, 0.38, -az * 1.1, 0.22);
  r.body.rotation.z += bz; r.body.rotation.x += bx;
  r.head.rotation.z += step(18, -tz * 0.2, 12, 0.42, -ax * 0.7, 0.2);
  r.tail.forEach((b, i) => { b.rotation.z += step(19 + i, i ? 0 : -tz, 8 - i * 0.7, 0.24, -ax * 1.4, 0.45); });
}

// ---------- miniatures 3D (une seule instance WebGL partagée) ----------
const SIZE = 360;
let tr: THREE.WebGLRenderer | null | undefined;
const cache = new Map<string, string>();
/** Portraits enregistrés sur l'appareil. Changer le numéro quand le dessin des chats change. */
const STORE = 'thumb6:';
try { for (const k of Object.keys(localStorage)) if (/^thumb[1-5]:/.test(k)) localStorage.removeItem(k); } catch { /* stockage indisponible */ }
const stored = (k: string) => { try { return localStorage.getItem(STORE + k); } catch { return null; } };
const keep = (k: string, v: string) => { try { localStorage.setItem(STORE + k, v); } catch { /* mémoire pleine : tant pis */ } };

/** Petite ombre douce sous le chat (plus de socle). */
function softShadow(): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(60,40,30,0.32)'); gr.addColorStop(1, 'rgba(60,40,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.002; return m;
}

/** Image (data URL) d'un chat 3D (sans socle, avec une ombre douce) ; null si WebGL est indisponible. */
export function catThumb(hex: string, eyes: string, opts: { silhouette?: boolean; traits?: Traits; noBase?: boolean; size?: number; crop?: boolean; yaw?: number; cachedOnly?: boolean } = {}): string | null {
  const key = `${opts.yaw ? 'y' + opts.yaw + '|' : ''}${(opts.traits?.acc ?? []).join('+')}|${opts.traits?.pelage ? opts.traits.pelage.kind + opts.traits.pelage.colors.join('') + '|' : ''}${opts.crop ? 'c|' : ''}${opts.size ? opts.size + '|' : ''}${opts.noBase ? 'nb|' : ''}${hex}|${eyes}|${opts.silhouette ? 1 : 0}|${opts.traits?.coat ?? ''}|${opts.traits?.face ?? ''}|${opts.traits?.body ?? ''}`;
  const hit = cache.get(key) ?? stored(key);
  if (hit) { cache.set(key, hit); return hit; }
  if (opts.cachedOnly) return null;
  if (tr === undefined) {
    try {
      const canvas = document.createElement('canvas');
      tr = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
      tr.setSize(SIZE, SIZE, false); tr.setPixelRatio(1); tr.setClearColor(0x000000, 0); tr.debug.checkShaderErrors = false;
    } catch { tr = null; }
  }
  if (!tr) return null;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc8bfae, 1.9));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.4); sun.position.set(1.5, 3, 2.5); scene.add(sun);
  const rig = buildCat(hex, eyes, opts.traits);
  animateCat(rig, 0, 0, 0, 0, 'sit', 2);
  rig.tail.forEach((s, i) => { s.rotation.z = (i - 1) * 0.1; });
  if (opts.yaw) rig.group.rotation.y = opts.yaw;
  scene.add(rig.group); if (!opts.silhouette) scene.add(softShadow());
  if (opts.silhouette) scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { if (m.userData.decal) m.visible = false; else m.material = new THREE.MeshBasicMaterial({ color: mix(hex, '#ffffff', 0.15) }); } });
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  cam.position.set(0.85, 0.95, 2.2); cam.lookAt(0, 0.31, 0);
  if (opts.size) tr.setSize(opts.size, opts.size, false);
  tr.render(scene, cam);
  let url = tr.domElement.toDataURL('image/png');
  if (opts.crop) {   // recadre au plus juste sur le chat (image non carrée, sans marges vides)
    const src = tr.domElement, w = src.width, h = src.height, c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d')!; x.drawImage(src, 0, 0);
    const d = x.getImageData(0, 0, w, h).data; let x0 = w, x1 = 0, y0 = h, y1 = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (d[(j * w + i) * 4 + 3] > 12) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
    if (x1 > x0 && y1 > y0) {
      const p = 4; x0 = Math.max(0, x0 - p); y0 = Math.max(0, y0 - p); x1 = Math.min(w - 1, x1 + p); y1 = Math.min(h - 1, y1 + p);
      const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
      o.getContext('2d')!.drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height); url = o.toDataURL('image/png');
    }
  }
  if (opts.size) tr.setSize(SIZE, SIZE, false);
  scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); } });
  cache.set(key, url); if (!opts.size) keep(key, url);   // les petits essais ne sont pas enregistrés
  return url;
}

/**
 * Chat 3D vivant pour l'écran Personnaliser : se tourne librement au doigt (avec un peu d'élan), respire, cligne des yeux,
 * remue la queue et change de petite occupation (regarde autour, se lave, s'étire, s'assoit). Son propre rendu WebGL, libéré
 * dès que l'élément n'est plus dans la page. null si WebGL est indisponible.
 */
export function liveCat(hex: string, eyes: string, tr: Traits): { el: HTMLElement; set: (hex: string, eyes: string, tr: Traits) => void; dispose: () => void } | null {
  let ren: THREE.WebGLRenderer;
  try { ren = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); } catch { return null; }
  ren.debug.checkShaderErrors = false;
  const el = document.createElement('div'); el.className = 'live3d'; el.style.cssText = 'position:absolute;inset:0;touch-action:none;cursor:grab';
  ren.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); ren.setClearColor(0x000000, 0); el.appendChild(ren.domElement);
  ren.domElement.style.cssText = 'width:100%;height:100%;display:block';
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc8bfae, 1.9));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.4); sun.position.set(1.5, 3, 2.5); scene.add(sun);
  scene.add(softShadow());
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20), pivot = new THREE.Group(); scene.add(pivot);
  let rig = buildCat(hex, eyes, tr); pivot.add(rig.group);
  let yaw = 0.5, pitch = 0.42, vy = 0, drag: { x: number; y: number } | null = null, alive = true, t = 0, last = performance.now(), act: Act = 'sit', actUntil = 2, W = 0, H = 0;
  const ACTS: Act[] = ['sit', 'look', 'wash', '', 'stretch', 'look', 'sit'];
  const place = () => { const d = 2.45; cam.position.set(0, 0.3 + d * Math.sin(pitch), d * Math.cos(pitch)); cam.lookAt(0, 0.33, 0); };
  el.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; vy = 0; el.style.cursor = 'grabbing'; try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ } });
  el.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY };
    yaw += dx * 0.012; vy = dx * 0.012 * 60; pitch = Math.max(0.12, Math.min(1.05, pitch + dy * 0.008));
    if (act !== 'look') { act = 'look'; actUntil = t + 2.5; }
  });
  const up = () => { drag = null; el.style.cursor = 'grab'; };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  const dispose = () => {
    if (!alive) return; alive = false;
    scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); } });
    ren.dispose(); ren.forceContextLoss(); el.remove();
  };
  const loop = () => {
    if (!alive) return;
    if (!el.isConnected) { dispose(); return; }
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    const w = el.clientWidth, h = el.clientHeight;
    if (w && h && (w !== W || h !== H)) { W = w; H = h; ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    if (!drag) { yaw += vy * dt; vy *= Math.exp(-dt * 3); }
    if (t > actUntil && !drag) { act = ACTS[Math.floor(Math.random() * ACTS.length)]; actUntil = t + 2.5 + Math.random() * 3; }
    pivot.rotation.y = yaw; place();
    animateCat(rig, t, 0, 0, 1.3, act, dt);
    ren.render(scene, cam);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return {
    el, dispose,
    set: (h2, e2, t2) => { pivot.remove(rig.group); rig.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); } }); rig = buildCat(h2, e2, t2); pivot.add(rig.group); },
  };
}
