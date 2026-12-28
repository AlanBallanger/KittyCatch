import * as THREE from 'three';
import { mix, lum } from './color';

export interface CatRig {
  group: THREE.Group; body: THREE.Group; torso: THREE.Mesh; head: THREE.Group;
  legs: THREE.Group[]; tail: THREE.Group[]; eyes: THREE.Group[]; nape: THREE.Vector3;
  pose: Record<'sit' | 'wash' | 'stretch' | 'sleep' | 'look' | 'scruff' | 'eat' | 'reach', number>;
  /** élan de chaque pose (mouvements souples), et temps restant du bâillement au réveil */
  vel?: Partial<Record<keyof CatRig['pose'], number>>; wake?: number;
}

/** Petit chat debout façon dessin (grosse tête, petits bras et jambes). Avant du chat = +Z, sol = Y 0. */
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
  { id: 'fleur', label: 'Fleur', slot: 'tete', price: 30 },
  { id: 'casquette', label: 'Casquette', slot: 'tete', price: 60 },
  { id: 'beret', label: 'Béret', slot: 'tete', price: 60 },
  { id: 'paille', label: 'Chapeau de paille', slot: 'tete', price: 80 },
  { id: 'casque', label: 'Casque audio', slot: 'tete', price: 100 },
  { id: 'hautforme', label: 'Haut-de-forme', slot: 'tete', price: 120 },
  { id: 'sorcier', label: 'Chapeau de sorcier', slot: 'tete', price: 130 },
  { id: 'coeurs', label: 'Lunettes cœur', slot: 'visage', price: 70 },
  { id: 'moustache', label: 'Grosse moustache', slot: 'visage', price: 50 },
  { id: 'bandana', label: 'Bandana', slot: 'cou', price: 40 },
  { id: 'echarpe', label: 'Écharpe', slot: 'cou', price: 60 },
  { id: 'cravate', label: 'Cravate', slot: 'cou', price: 50 },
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

// ---------- style « dessin » : petit chat debout, contour brun, visage peint à plat ----------
const INK = '#5b3b3a', ROOT = 0.82;
const FLAT = (() => { const t = new THREE.DataTexture(new Uint8Array([108, 126, 131, 131]), 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
const flat = (color: string, map?: THREE.Texture) => new THREE.MeshToonMaterial({ color: map ? '#ffffff' : color, gradientMap: FLAT, map: map ?? null });
const geoCache = new Map<string, THREE.BufferGeometry>();
const cached = (key: string, make: () => THREE.BufferGeometry) => { let g = geoCache.get(key); if (!g) { g = make(); geoCache.set(key, g); } return g; };

/** La même forme gonflée le long de ses normales : vue de l'intérieur, elle dessine le contour. */
function hull(geo: THREE.BufferGeometry, w: number) {
  w *= 0.78;
  const g = geo.clone(), p = g.getAttribute('position') as THREE.BufferAttribute, n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * w, p.getY(i) + n.getY(i) * w, p.getZ(i) + n.getZ(i) * w);
  return g;
}
const inkMat = () => new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
/** forme colorée et son contour */
function part(key: string, make: () => THREE.BufferGeometry, mat: THREE.Material, w = 0.01) {
  const geo = cached(key, make), m = new THREE.Mesh(geo, mat);
  if (w) { const o = new THREE.Mesh(cached(`${key}|o${w}`, () => hull(geo, w)), inkMat()); o.userData.line = true; m.add(o); }
  return m;
}

// Une seule silhouette, coupée au cou : le haut (tête) peut tourner et se pencher, les deux morceaux se recouvrent.
const Y0 = 0.13, HT = 0.655, NECK = 0.4;
const TORSO: [number, number][] = [[0, 0.13], [0.13, 0.145], [0.185, 0.215], [0.185, 0.3], [0.153, 0.385], [0.11, 0.44], [0, 0.465]];
const HEAD: [number, number][] = [[0, 0.355], [0.1, 0.368], [0.152, 0.4], [0.17, 0.45], [0.232, 0.535], [0.245, 0.61], [0.215, 0.7], [0.13, 0.765], [0, 0.785]];
const profile = (pts: [number, number][]) => new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(60).map((v) => new THREE.Vector2(Math.max(0.0001, v.x), v.y));
const HEAD_PROF = profile(HEAD);
/** rayon de la tête à la hauteur y */
function radiusAt(y: number) {
  let best = 0;
  for (let i = 1; i < HEAD_PROF.length; i++) { const a = HEAD_PROF[i - 1], b = HEAD_PROF[i]; if ((y - a.y) * (y - b.y) <= 0 && a.y !== b.y) best = Math.max(best, a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y)); }
  return best;
}
/** forme tournée autour de l'axe ; la texture suit la hauteur (commune aux deux morceaux), l'avant à u = 0,25 */
function lathe(pts: [number, number][], chin = 0) {
  const g = new THREE.LatheGeometry(profile(pts), 64), p = g.getAttribute('position') as THREE.BufferAttribute, uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = chin && y > 0.45 ? 1 - chin * Math.max(0, 1 - Math.abs(y - 0.51) / 0.09) : 1;   // tête triangulaire : menton affiné
    p.setXYZ(i, p.getX(i) * k, y, p.getZ(i) * 0.9 * k);
    uv.setXY(i, uv.getX(i) + 0.25, (y - Y0) / HT);
  }
  g.computeVertexNormals(); return g;
}

// ---------- texture de la peau ----------
const TW = 1024, TH = 512, FX = TW * 0.25;
/** hauteur sur le chat → ligne de la texture */
const TY = (y: number) => (1 - (y - Y0) / HT) * TH;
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
/** Têtes, d'après les standards de race : largeur, hauteur, menton affiné, oreilles, écart et hauteur des yeux, bas du museau. */
const HEADS = {
  ronde: { sx: 1, sy: 1, chin: 0, ear: { s: 1, x: 0.135, y: 0.735, tilt: 0.45 }, eye: { x: 0.08, y: 0.625, s: 1 }, nose: 0.592 },
  plate: { sx: 1.1, sy: 0.93, chin: 0, ear: { s: 0.72, x: 0.172, y: 0.73, tilt: 0.7 }, eye: { x: 0.1, y: 0.614, s: 1.18 }, nose: 0.601 },
  triangle: { sx: 0.99, sy: 0.98, chin: 0.13, ear: { s: 1.3, x: 0.142, y: 0.732, tilt: 0.58 }, eye: { x: 0.078, y: 0.628, s: 1.02 }, nose: 0.584 },
};
function skinTex(r: Robe, face: Face, nu: boolean) {
  const key = `skin|${face}|${nu}|${r.kind}|${r.base}${r.light}${r.m1}${r.m2}`, hit = patCache.get(key); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = TW; c.height = TH; const g = c.getContext('2d')!;
  const el = (x: number, y: number, rx: number, ry: number, col: string, rot = 0) => { g.fillStyle = col; for (const o of [-TW, 0, TW]) { g.beginPath(); g.ellipse(x + o, y, rx, ry, rot, 0, 7); g.fill(); } };
  const F = HEADS[face], ny = TY(F.nose), ey = TY(F.eye.y), ex = F.eye.x * 700;
  g.fillStyle = r.base; g.fillRect(0, 0, TW, TH);
  if (r.kind === 'tigre') {
    for (const dx of [-30, 0, 30]) el(FX + dx, ey - 92, 8, dx ? 26 : 40, r.m1);
    for (const s of [-1, 1]) for (const [x, y] of [[200, ey - 14], [215, ey + 22], [190, 330], [190, 385]]) el(FX + s * x, y, 50, 10, r.m1, s * 0.2);
    for (const y of [70, 130, 200, 300, 360, 420]) el(FX + 512, y, 110, 13, r.m1);
  }
  if (r.kind === 'taches') for (const [x, y, s] of [[-115, 55, 55], [60, 20, 34], [150, 130, 42], [-230, 200, 30], [190, 330, 52], [-175, 385, 46], [470, 90, 75], [560, 300, 70], [430, 380, 50]]) el(FX + x, y, s, s * 0.82, r.m1, x / 200);
  if (r.kind === 'ecaille') { el(FX - 120, 60, 105, 95, r.m1, 0.3); el(FX + 125, 45, 95, 85, r.m2, -0.4); el(FX + 205, 330, 75, 90, r.m1); el(FX - 200, 370, 70, 70, r.m2); el(FX + 420, 130, 120, 100, r.m1); el(FX + 600, 290, 120, 110, r.m2); }
  if (r.kind === 'bicolore') {   // museau clair qui remonte en pointe entre les yeux
    g.fillStyle = r.light; g.beginPath(); g.moveTo(FX - 165, ny + 45);
    g.bezierCurveTo(FX - 110, ny - 15, FX - 25, ny, FX, ey - 75); g.bezierCurveTo(FX + 25, ny, FX + 110, ny - 15, FX + 165, ny + 45);
    g.bezierCurveTo(FX + 90, ny + 95, FX - 90, ny + 95, FX - 165, ny + 45); g.fill();
  } else el(FX, ny + 8, face === 'plate' ? 72 : 56, face === 'plate' ? 34 : 32, r.light);
  el(FX, TY(0.27), r.kind === 'unie' ? 100 : 130, 100, r.light);   // poitrail
  if (nu) for (const [dy, w] of [[-95, 44], [-75, 28]]) { g.strokeStyle = mix(r.base, INK, 0.3); g.lineWidth = 4; g.beginPath(); g.moveTo(FX - w, ey + dy); g.quadraticCurveTo(FX, ey + dy - 14, FX + w, ey + dy); g.stroke(); }
  for (const s of [-1, 1]) el(FX + s * (ex + 40), ny + 2, 22, 12, 'rgba(240,100,120,.55)');
  const line = lum(r.light) < 0.2 ? '#f3e9dc' : INK, fur = lum(r.base) < 0.22 ? '#c9b8b0' : INK;
  const stroke = (col: string, w: number, pts: number[][]) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i += 2) g.quadraticCurveTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]); g.stroke(); };
  for (const s of [-1, 1]) for (const [dy, t] of [[-4, -9], [12, 5]]) stroke(fur, 3.2, [[FX + s * (ex + 62), ny + dy], [FX + s * (ex + 80), ny + dy + t * 0.3], [FX + s * (ex + 98), ny + dy + t]]);   // moustaches
  const by = TY(0.345);   // jabot : trois pointes de poils
  stroke(mix(r.light, INK, 0.45), 4, [[FX - 52, by - 4], [FX - 40, by + 22], [FX - 30, by + 30], [FX - 20, by + 12], [FX - 14, by + 8], [FX - 6, by + 30], [FX + 2, by + 42], [FX + 10, by + 22], [FX + 16, by + 10], [FX + 24, by + 24], [FX + 32, by + 28], [FX + 42, by + 14], [FX + 52, by - 4]]);
  g.fillStyle = '#e8707f'; g.beginPath(); g.ellipse(FX, ny - 7, face === 'plate' ? 10 : 8, 5.5, 0, 0, 7); g.fill();
  g.strokeStyle = line; g.lineWidth = 5.5; g.lineCap = 'round'; g.beginPath();
  if (face === 'plate') { g.moveTo(FX - 24, ny + 6); g.quadraticCurveTo(FX - 12, ny + 13, FX, ny + 5); g.quadraticCurveTo(FX + 12, ny + 13, FX + 24, ny + 6); }
  else { g.moveTo(FX - 21, ny + 5); g.quadraticCurveTo(FX - 10, ny + 18, FX, ny + 5); g.quadraticCurveTo(FX + 10, ny + 18, FX + 21, ny + 5); }
  g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = THREE.RepeatWrapping; patCache.set(key, t); return t;
}
/** œil : petit, sombre, avec la couleur choisie en croissant et deux reflets */
function eyeTex(col: string) {
  const key = `eye|${col}`, hit = patCache.get(key); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
  const disc = (x: number, y: number, r: number, f: string) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  disc(64, 64, 63, '#33201f'); g.strokeStyle = col; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.arc(64, 64, 45, Math.PI * 0.22, Math.PI * 0.78); g.stroke(); disc(46, 40, 17, '#ffffff');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; patCache.set(key, t); return t;
}
function earShape() {
  const s = new THREE.Shape(); s.moveTo(-0.08, -0.03); s.quadraticCurveTo(-0.05, 0.09, -0.01, 0.135); s.quadraticCurveTo(0.004, 0.148, 0.018, 0.134); s.quadraticCurveTo(0.07, 0.07, 0.08, -0.03); s.closePath(); return s;
}
/** boudin arrondi de l'origine au point (x, y, z) : bras et jambes, mobiles autour de leur attache */
function limb(key: string, to: THREE.Vector3, r: number, mat: THREE.Material) {
  return part(`limb${key}`, () => {
    const g = new THREE.CapsuleGeometry(r, to.length(), 6, 16); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, to.clone().normalize()));
    g.translate(to.x / 2, to.y / 2, to.z / 2); return g;
  }, mat);
}

export function buildCat(hex: string, eyeHex: string, tr: Traits = {}): CatRig {
  const coat = tr.coat ?? 'court', face = tr.face ?? 'ronde', long = coat === 'long', nu = coat === 'nu';
  const bd = tr.body ?? 'moyen';
  const bw = { trapu: 1.16, moyen: 1, fin: 0.84, costaud: 1.14 }[bd] * (long ? 1.07 : nu ? 0.92 : 1);   // largeur du corps
  const ll = { trapu: 0.7, moyen: 1, fin: 1.4, costaud: 1.15 }[bd];                                       // longueur des jambes
  const pw = { trapu: 1.1, moyen: 1, fin: 0.84, costaud: 1.14 }[bd] * (nu ? 0.88 : long ? 1.08 : 1);       // grosseur des pattes
  const lift = 0.1 * (ll - 1);
  const r = robeOf(hex, tr), F = HEADS[face];
  const baseM = flat(r.base), lightM = flat(r.light);
  const tabby = r.kind === 'tigre' || r.kind === 'ecaille' || r.kind === 'taches';
  const ringM = tabby && tr.pelage ? flat('#ffffff', patternTex(tr.pelage, true)) : baseM;
  const skin = flat('#ffffff', skinTex(r, face, nu));

  const group = new THREE.Group(); group.rotation.order = 'YXZ';
  const root = new THREE.Group(); root.scale.setScalar(ROOT); group.add(root);
  const body = new THREE.Group(); root.add(body);
  const torso = part('torso', () => lathe(TORSO), skin);
  torso.scale.set(bw, 1, bw); torso.userData.sx = bw;
  const chest = new THREE.Group(); chest.position.y = lift; chest.add(torso); body.add(chest);

  // tête, pivot au cou
  const head = new THREE.Group(); head.position.set(0, NECK + lift, 0); head.userData.hy = NECK + lift;
  const skull = new THREE.Group(); skull.position.y = -NECK; head.add(skull);   // repère : hauteurs comptées depuis le sol
  const wide = F.sx * (bd === 'fin' ? 0.95 : bd === 'costaud' || bd === 'trapu' ? 1.03 : 1);
  const mesh = part(`head${F.chin}`, () => lathe(HEAD, F.chin), skin);
  mesh.scale.set(wide, F.sy, wide); mesh.position.y = NECK * (1 - F.sy); skull.add(mesh);
  const HY = (y: number) => NECK + (y - NECK) * F.sy;
  const frontZ = (x: number, y: number) => { const R = radiusAt(NECK + (y - NECK) / F.sy) * wide; return 0.9 * Math.sqrt(Math.max(0, R * R - x * x)); };

  const ek = F.ear.s * (nu ? (face === 'triangle' ? 1.08 : 1.25) : 1);
  for (const s of [-1, 1]) {
    const col = r.kind === 'ecaille' ? (s < 0 ? r.m1 : r.m2) : r.kind === 'taches' && s < 0 ? r.m1 : r.base;
    const e = part('ear', () => { const g = new THREE.ExtrudeGeometry(earShape(), { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.016, bevelSegments: 3 }); g.translate(0, 0, -0.015); return g; }, flat(col), 0.009);
    e.position.set(s * F.ear.x * wide, HY(F.ear.y), -0.005); e.rotation.z = -s * F.ear.tilt; e.rotation.y = s * 0.2; e.scale.setScalar(ek); skull.add(e);
    const inner = new THREE.Mesh(cached('earin', () => new THREE.ShapeGeometry(earShape())), new THREE.MeshBasicMaterial({ color: '#f7a9b0' }));
    inner.scale.setScalar(0.55); inner.position.set(0, 0.018, 0.033); inner.userData.decal = true; e.add(inner);
    if (!nu) for (const [y, a, x] of [[0.578, 1.7, 0.25], [0.54, 2.05, 0.232]]) {   // mèches de joues
      const t = part('tuft', () => new THREE.ConeGeometry(0.038, 0.095, 10), baseM, 0.008); t.position.set(s * x * wide, HY(y), 0.05); t.rotation.z = -s * a; t.scale.set(1, long ? 1.45 : 1, 0.5); skull.add(t);
    }
  }
  // yeux (à part pour pouvoir cligner) : petits morceaux courbes posés sur la tête
  const eyes: THREE.Group[] = [];
  const eye = F.eye, ew = 0.034 * eye.s, eh = 0.05 * eye.s, eyeY = HY(eye.y), eyeX = eye.x * F.sx;
  const eyeM = new THREE.MeshBasicMaterial({ map: eyeTex(eyeHex), alphaTest: 0.5 });
  for (const s of [-1, 1]) {
    const eg = new THREE.Group(), z0 = frontZ(eyeX, eyeY); eg.position.set(s * eyeX, eyeY, z0); eg.userData.s = 1; eg.rotation.z = s * 0.14;
    const g = new THREE.PlaneGeometry(ew, eh, 8, 8), p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, frontZ(s * eyeX + p.getX(i), eyeY + p.getY(i)) - z0 + 0.004);
    const m = new THREE.Mesh(g, eyeM); m.userData.decal = true; eg.add(m); skull.add(eg); eyes.push(eg);
  }

  // accessoires
  const top = HY(0.785);
  for (const id of tr.acc ?? []) {
    const acc = (g: THREE.BufferGeometry, col: string, into: THREE.Object3D = skull, w = 0.006) => {
      const m = new THREE.Mesh(g, flat(col)); if (w) { const o = new THREE.Mesh(hull(g, w), inkMat()); o.userData.line = true; m.add(o); } into.add(m); return m;
    };
    if (id === 'lunettes' || id === 'soleil') {
      const sun = id === 'soleil', rr = 0.045 * eye.s, zz = frontZ(eyeX, eyeY) + 0.022, turn = Math.asin(Math.min(0.9, eyeX / (0.245 * wide)));
      for (const s of [-1, 1]) {
        const g = new THREE.Group(); g.position.set(s * eyeX, eyeY, zz); g.rotation.y = s * turn * 0.8;
        acc(new THREE.TorusGeometry(rr, 0.0075, 8, 28), sun ? '#2a2630' : '#4a3a46', g, 0);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(rr, 24), new THREE.MeshBasicMaterial(sun ? { color: '#2b2a36' } : { color: '#bfe3ff', transparent: true, opacity: 0.12, depthWrite: false })); lens.position.z = 0.002; lens.userData.decal = true; g.add(lens);
        if (sun) { const gl = new THREE.Mesh(new THREE.CircleGeometry(rr * 0.22, 12), new THREE.MeshBasicMaterial({ color: '#ffffff' })); gl.position.set(-rr * 0.35, rr * 0.35, 0.005); gl.userData.decal = true; g.add(gl); }
        skull.add(g);
      }
      const br = acc(new THREE.CylinderGeometry(0.006, 0.006, Math.max(0.02, eyeX * 2 - rr * 2 + 0.012), 8), '#4a3a46', skull, 0); br.rotation.z = Math.PI / 2; br.position.set(0, eyeY + 0.008, frontZ(0, eyeY) + 0.016);
    } else if (id === 'bonnet') {
      const g = new THREE.Group(); g.position.set(0.012, top - 0.05, -0.02); g.rotation.z = -0.22; skull.add(g);
      const cone = acc(new THREE.ConeGeometry(0.11, 0.2, 28), '#e8564f', g); cone.position.y = 0.11;
      acc(new THREE.TorusGeometry(0.098, 0.027, 12, 30), '#fff1e0', g).rotation.x = Math.PI / 2; g.children[1].position.y = 0.028;
      acc(new THREE.SphereGeometry(0.04, 16, 12), '#fff1e0', g).position.y = 0.22;
    } else if (id === 'couronne') {
      const g = new THREE.Group(); g.position.set(0, top + 0.008, 0); g.rotation.x = -0.08; skull.add(g);
      acc(new THREE.CylinderGeometry(0.08, 0.072, 0.052, 24), '#ffc83d', g);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; acc(new THREE.ConeGeometry(0.025, 0.06, 10), '#ffc83d', g).position.set(Math.sin(a) * 0.064, 0.052, Math.cos(a) * 0.064); }
      acc(new THREE.SphereGeometry(0.015, 10, 8), '#e8564f', g, 0).position.set(0, 0.002, 0.081);
    } else if (id === 'fleur') {
      const g = new THREE.Group(); g.position.set(0.13 * wide, top - 0.06, frontZ(0.13 * wide, top - 0.06) + 0.012); g.rotation.y = 0.55; g.rotation.x = -0.35; skull.add(g);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; acc(new THREE.SphereGeometry(0.03, 14, 10).scale(1, 1, 0.45), '#ff8fb8', g).position.set(Math.cos(a) * 0.033, Math.sin(a) * 0.033, 0); }
      acc(new THREE.SphereGeometry(0.022, 12, 10), '#ffd23d', g).position.z = 0.014;
    } else if (id === 'casquette' || id === 'paille' || id === 'hautforme' || id === 'sorcier' || id === 'beret') {
      const g = new THREE.Group(); g.position.set(0, top - 0.035, -0.01); g.rotation.x = -0.1; skull.add(g);
      const dome = (r: number, col: string) => acc(new THREE.SphereGeometry(r, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), col, g);
      if (id === 'casquette') {
        dome(0.14, '#3f7fe0').scale.set(1, 0.62, 1);
        const v = acc(new THREE.CylinderGeometry(0.095, 0.095, 0.014, 28), '#2f62b8', g); v.scale.set(1, 1, 0.9); v.position.set(0, 0.012, 0.13); v.rotation.x = 0.12;
        acc(new THREE.SphereGeometry(0.016, 10, 8), '#2f62b8', g).position.y = 0.09;
      } else if (id === 'paille') {
        acc(new THREE.CylinderGeometry(0.21, 0.22, 0.016, 36), '#f0cd7a', g).position.y = 0.005;
        dome(0.115, '#f0cd7a').scale.set(1, 0.85, 1);
        const band = acc(new THREE.CylinderGeometry(0.117, 0.118, 0.028, 32, 1, true), '#e8564f', g, 0); band.position.y = 0.024;
      } else if (id === 'hautforme') {
        acc(new THREE.CylinderGeometry(0.15, 0.15, 0.016, 32), '#3b3040', g).position.y = 0.008;
        acc(new THREE.CylinderGeometry(0.095, 0.088, 0.17, 28), '#3b3040', g).position.y = 0.098;
        acc(new THREE.CylinderGeometry(0.092, 0.092, 0.035, 28, 1, true), '#e8564f', g, 0).position.y = 0.035;
      } else if (id === 'sorcier') {
        acc(new THREE.CylinderGeometry(0.19, 0.195, 0.016, 32), '#7a55c7', g).position.y = 0.006;
        const c1 = acc(new THREE.ConeGeometry(0.115, 0.24, 28), '#7a55c7', g); c1.position.set(0, 0.128, -0.008); c1.rotation.x = -0.08;
        const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i / 10) * Math.PI * 2, r = i % 2 ? 0.013 : 0.032; if (i) st.lineTo(Math.cos(a) * r, Math.sin(a) * r); else st.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
        const star = new THREE.Mesh(new THREE.ShapeGeometry(st), new THREE.MeshBasicMaterial({ color: '#ffd23d' })); star.position.set(0, 0.085, 0.088); star.rotation.x = -0.4; star.userData.decal = true; g.add(star);
      } else {
        g.position.x = -0.025; g.rotation.z = 0.2;
        acc(new THREE.SphereGeometry(0.155, 28, 16), '#d8485a', g).scale.set(1, 0.36, 1); g.children[0].position.y = 0.028;
        acc(new THREE.CylinderGeometry(0.008, 0.011, 0.04, 8), '#d8485a', g).position.y = 0.093;
      }
    } else if (id === 'casque') {
      const x = 0.25 * wide, y = HY(0.64);
      const arc = acc(new THREE.TorusGeometry(x, 0.018, 10, 40, Math.PI), '#4a4352'); arc.position.set(0, y, -0.02); arc.scale.y = (top + 0.02 - y) / x;
      for (const s of [-1, 1]) { const cup = acc(new THREE.CylinderGeometry(0.062, 0.062, 0.045, 24), '#ff8fb8'); cup.rotation.z = Math.PI / 2; cup.position.set(s * x, y, -0.02); }
    } else if (id === 'coeurs') {
      const h = new THREE.Shape(), k = 0.052 * eye.s; h.moveTo(0, -k); h.bezierCurveTo(-k * 1.5, 0, -k * 0.9, k * 1.2, 0, k * 0.45); h.bezierCurveTo(k * 0.9, k * 1.2, k * 1.5, 0, 0, -k);
      const zz = frontZ(eyeX, eyeY) + 0.022, turn = Math.asin(Math.min(0.9, eyeX / (0.245 * wide)));
      for (const s of [-1, 1]) {
        const g = new THREE.Group(); g.position.set(s * eyeX, eyeY, zz); g.rotation.y = s * turn * 0.8; skull.add(g);
        const rim = new THREE.Mesh(new THREE.ShapeGeometry(h), new THREE.MeshBasicMaterial({ color: '#e8456a' })); rim.scale.setScalar(1.12); g.add(rim);
        const lens = new THREE.Mesh(new THREE.ShapeGeometry(h), new THREE.MeshBasicMaterial({ color: '#ff9fbc' })); lens.scale.setScalar(0.78); lens.position.z = 0.003; lens.userData.decal = true; g.add(lens);
      }
      const br = acc(new THREE.CylinderGeometry(0.006, 0.006, Math.max(0.02, eyeX * 2 - k * 1.6), 8), '#e8456a', skull, 0); br.rotation.z = Math.PI / 2; br.position.set(0, eyeY + 0.012, frontZ(0, eyeY) + 0.018);
    } else if (id === 'moustache') {
      const y = HY(F.nose) - 0.018, z = frontZ(0, y) + 0.016;
      for (const s of [-1, 1]) { const m = acc(new THREE.SphereGeometry(0.038, 16, 10).scale(1.25, 0.55, 0.45), '#5a3a2a'); m.position.set(s * 0.04, y, z - 0.004); m.rotation.z = -s * 0.3; m.rotation.y = s * 0.2; }
    } else if (id === 'bandana' || id === 'echarpe' || id === 'cravate') {
      const col = id === 'bandana' ? '#e8564f' : id === 'echarpe' ? '#4fae8f' : '#3b5bdb', ny = NECK + 0.012, R = 0.163 * bw, fz = R * 0.9 + 0.02;
      const ring = acc(new THREE.TorusGeometry(R, id === 'echarpe' ? 0.034 : 0.014, 12, 40), col); ring.rotation.x = Math.PI / 2; ring.scale.set(1, 0.9, 1); ring.position.y = ny;
      if (id === 'bandana') { const t = acc(new THREE.ConeGeometry(0.085, 0.11, 3), col); t.rotation.x = Math.PI; t.scale.z = 0.3; t.position.set(0, ny - 0.058, fz + 0.012); }
      else if (id === 'echarpe') { const t = acc(new THREE.BoxGeometry(0.062, 0.13, 0.03), col); t.position.set(0.07, ny - 0.075, fz + 0.012); t.rotation.z = 0.12; acc(new THREE.BoxGeometry(0.064, 0.022, 0.032), '#fff1e0', skull, 0).position.set(0.077, ny - 0.127, fz + 0.014); }
      else { acc(new THREE.SphereGeometry(0.02, 12, 10), col).position.set(0, ny - 0.012, fz); const t = acc(new THREE.ConeGeometry(0.038, 0.13, 4), col); t.scale.z = 0.35; t.position.set(0, ny - 0.085, fz + 0.01); }
    } else if (id === 'noeud' || id === 'collier') {
      const col = id === 'collier' ? '#e8564f' : '#3b5bdb', ny = NECK + 0.012, R = 0.163 * bw;
      const ring = acc(new THREE.TorusGeometry(R, 0.017, 10, 40), col); ring.rotation.x = Math.PI / 2; ring.scale.set(1, 0.9, 1); ring.position.y = ny;
      const fz = R * 0.9 + 0.025;
      if (id === 'collier') acc(new THREE.SphereGeometry(0.033, 16, 12), '#ffc83d').position.set(0, ny - 0.035, fz);
      else {
        for (const s of [-1, 1]) { const w = acc(new THREE.ConeGeometry(0.045, 0.085, 4), col); w.rotation.z = s * Math.PI / 2; w.scale.set(1, 1, 0.55); w.position.set(s * 0.048, ny - 0.008, fz); }
        acc(new THREE.SphereGeometry(0.022, 12, 10), '#2f4ab8').position.set(0, ny - 0.008, fz + 0.012);
      }
    }
  }
  chest.add(head);

  // membres (0 = bras gauche, 1 = jambe droite, 2 = bras droit, 3 = jambe gauche), attachés à l'épaule et à la hanche
  const legs: THREE.Group[] = [];
  for (const [s, arm] of [[-1, true], [1, false], [1, true], [-1, false]] as const) {
    const g = new THREE.Group(), paw = new THREE.Group();
    const to = arm ? new THREE.Vector3(s * 0.085, -0.13, 0.045) : new THREE.Vector3(s * 0.01, -0.125 - lift, 0);
    if (arm) {
      g.position.set(s * 0.14 * bw, 0.385, 0.012);
      g.add(limb(`a${s}${pw}`, to, 0.042 * pw, baseM));
      paw.position.copy(to).add(new THREE.Vector3(s * 0.005, -0.012, 0.004)); paw.add(part(`hand${pw}`, () => new THREE.SphereGeometry(0.047 * pw, 18, 14), lightM, 0.009)); chest.add(g);
    } else {
      g.position.set(s * 0.085 * bw, 0.2 + lift, 0);
      g.add(limb(`l${s}${pw}${ll}`, to, 0.055 * pw, baseM));
      paw.position.set(to.x + s * 0.004, to.y - 0.03, 0.033); paw.add(part(`foot${pw}`, () => new THREE.SphereGeometry(1, 20, 14).scale(0.072 * pw, 0.045, 0.098 * pw), lightM, 0.01)); root.add(g);
    }
    const rx = arm ? 0.047 * pw : 0.072 * pw, ry = arm ? 0.047 * pw : 0.045, rz = arm ? 0.047 * pw : 0.098 * pw;
    for (const k of [-0.34, 0.34]) {
      const toe = new THREE.Mesh(cached(`toe${k}|${rx}|${ry}|${rz}`, () => {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 8; i++) { const a = -0.45 + (i / 8) * 0.95, c = Math.sqrt(1 - k * k); pts.push(new THREE.Vector3(k * rx, Math.sin(a) * c * ry, Math.cos(a) * c * rz).multiplyScalar(1.03)); }
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.0033, 5, false);
      }), new THREE.MeshBasicMaterial({ color: INK })); toe.userData.decal = true; paw.add(toe);
    }
    g.add(paw); g.userData = { s, to: to.clone(), y: g.position.y, paw };
    legs.push(g);
  }

  // queue : un tube épais et lisse, déformé par 4 os ; elle part sur le côté pour rester visible
  const tail: THREE.Group[] = [];
  const tr0 = (long ? 0.075 : nu ? 0.027 : 0.045) * (bd === 'costaud' ? 1.1 : 1), tr1 = tr0 * 0.92;
  const angles = [-1.45, 0.45, 0.6, 0.6], SEG = 0.125, TL = SEG * angles.length;
  const makeTail = (extra: number) => {
    const tg = new THREE.CylinderGeometry(tr1 + extra, tr0 + extra, TL, 14, 20, true); tg.translate(0, TL / 2, 0);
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
  const tailRoot = new THREE.Group(); tailRoot.position.set(0.01, 0.215, -0.11 * bw); tailRoot.rotation.y = -1.0;   // la racine est dans le corps
  const tailM = r.kind === 'ecaille' ? flat(r.m1) : ringM;
  const tailMesh = new THREE.SkinnedMesh(makeTail(0), tailM), tailLine = new THREE.SkinnedMesh(makeTail(0.01), inkMat()); tailLine.userData.line = true;
  tailMesh.frustumCulled = tailLine.frustumCulled = false;
  tailRoot.add(bones[0], tailMesh, tailLine); chest.add(tailRoot);
  group.updateMatrixWorld(true); const skel = new THREE.Skeleton(bones); tailMesh.bind(skel); tailLine.bind(skel);
  const tip = part(`tip${tr1}`, () => new THREE.SphereGeometry(tr1, 16, 12), r.kind === 'bicolore' || r.kind === 'tigre' ? lightM : tailM); tip.position.y = SEG; bones[bones.length - 1].add(tip);
  bones.forEach((bn, i) => { bn.rotation.x = angles[i]; tail.push(bn as unknown as THREE.Group); });

  // la peau du cou : c'est par ce point qu'on attrape le chat
  const nape = new THREE.Vector3(0, (0.52 + lift) * ROOT, -0.16 * ROOT);
  return { group, body, torso, head, legs, tail, eyes, nape, pose: { sit: 0, wash: 0, stretch: 0, sleep: 0, look: 0, scruff: 0, eat: 0, reach: 0 } };
}

const UP = new THREE.Vector3(0, 1, 0), AIM = new THREE.Vector3(), REST = new THREE.Vector3(), TURN = new THREE.Quaternion();
export type Act = '' | 'sit' | 'look' | 'wash' | 'stretch' | 'sleep' | 'held' | 'eat' | 'reach';
/** bras : on le fait pointer vers (x, y, z) (repère du corps), à la proportion k */
function aim(l: THREE.Group, x: number, y: number, z: number, k: number, stretch = 1) {
  if (k < 0.001) return;
  REST.copy(l.userData.to).normalize(); TURN.setFromUnitVectors(REST, AIM.set(x, y, z).normalize());
  l.quaternion.slerp(TURN, k); l.scale.setScalar(1 + (stretch - 1) * k);
}

/**
 * walk : 0 (à l'arrêt) → 1 (marche) ; phase : cycle de marche ; t : temps ; act : action en cours (poses douces) ;
 * dt : durée de l'image, pour fondre d'une pose à l'autre. Bras = 0 et 2, jambes = 1 et 3.
 */
export function animateCat(r: CatRig, t: number, walk: number, phase: number, seed = 0, act: Act = '', dt = 0.016): void {
  const P = r.pose, V = (r.vel ??= {});
  const target = { sit: act === 'sit' || act === 'wash' || act === 'look' ? 1 : 0, wash: act === 'wash' ? 1 : 0, stretch: act === 'stretch' ? 1 : 0, sleep: act === 'sleep' ? 1 : 0, look: act === 'look' ? 1 : 0, scruff: act === 'held' ? 1 : 0, eat: act === 'eat' ? 1 : 0, reach: act === 'reach' ? 1 : 0 };
  (Object.keys(target) as (keyof typeof target)[]).forEach((n) => {
    if (dt > 0.25) { P[n] = target[n]; V[n] = 0; return; }   // portrait : la pose est immédiate
    if (n === 'sleep') {   // se coucher et se relever se font à vitesse régulière, en étapes (voir plus bas)
      const was = P[n]; P[n] = target[n] > was ? Math.min(1, was + dt / 2.2) : Math.max(0, was - dt / (act === 'held' ? 0.25 : 1.3));
      if (was >= 0.6 && P[n] < 0.6 && act !== 'held') r.wake = 2.1;
      return;
    }
    // un ressort : le geste démarre doucement, dépasse un peu et se pose
    let x = P[n], v = V[n] ?? 0;
    for (let i = 0, h = dt / 3; i < 3; i++) { v += ((target[n] - x) * 52 - v * 10.5) * h; x += v * h; }
    P[n] = x; V[n] = v;
  });
  if (r.wake) r.wake = Math.max(0, r.wake - dt);
  const step = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);
  // coucher : 1. il s'assoit  2. il se laisse aller sur le côté  3. il se roule en boule
  const q = P.sleep, down1 = step(0, 0.4, q), roll = step(0.3, 0.78, q), curl = step(0.62, 1, q);
  // réveil : il bâille et s'étire en levant les bras
  const yawn = act === '' || act === 'sit' || act === 'look' ? (r.wake ? Math.sin(Math.PI * THREE.MathUtils.clamp((1.7 - r.wake) / 1.7, 0, 1)) : 0) : 0;
  const w = walk * (1 - P.scruff) * Math.max(0, 1 - P.sit) * (1 - down1) * Math.max(0, 1 - P.eat);
  const sit = Math.max(P.sit * (1 - P.stretch) * (1 - P.scruff), down1 * (1 - P.scruff)), eat = P.eat;
  // suite du mouvement : le corps se tasse en arrivant, la tête et les bras suivent avec un temps de retard
  const push = THREE.MathUtils.clamp(V.sit ?? 0, -4, 4), squash = Math.abs(push) * 0.022;
  r.body.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6);

  const breathe = 1 + Math.sin(t * (2.1 - q * 0.9) + seed) * (0.015 + 0.045 * curl) * (1 - w * 0.6);
  const sx = r.torso.userData.sx ?? 1; r.torso.scale.x = sx * breathe; r.torso.scale.z = sx * breathe;

  // couché sur le côté pour dormir : tout le chat bascule
  const root = r.group.children[0];
  root.rotation.z = -1.42 * roll; root.position.set(-0.31 * roll, 0.17 * roll + Math.sin(Math.PI * roll) * 0.04, 0);

  // le corps : se balance en marchant, s'assoit, se penche sur son bol (autour des hanches)
  const lean = 0.95 * eat + 0.08 * P.reach - 0.14 * P.stretch - 0.06 * sit + 0.34 * curl - 0.12 * yawn, HIP = 0.17;
  const down = 0.125 * sit * (1 - 0.5 * roll) + 0.1 * eat;
  const idle = (1 - w) * (1 - roll) * (1 - eat) * (1 - P.scruff);   // debout ou assis, il ne reste jamais figé
  r.body.rotation.set(lean, Math.sin(t * 0.43 + seed) * 0.07 * idle, Math.sin(phase) * 0.065 * w + Math.sin(t * 0.9 + seed * 2) * 0.03 * idle);
  r.body.position.set(0, HIP - HIP * Math.cos(lean) + Math.abs(Math.sin(phase)) * 0.022 * w - down, -HIP * Math.sin(lean));

  const hy = r.head.userData.hy ?? 0.4;
  r.head.position.y = hy - 0.012 * eat * Math.abs(Math.sin(t * 7));
  r.head.rotation.x = (0.22 + Math.sin(t * 10) * 0.08) * P.wash + 0.12 * P.scruff - (0.45 - Math.sin(t * 7) * 0.08) * eat - 0.12 * P.stretch + 0.1 * P.reach
    + 0.32 * curl - 0.32 * yawn - push * 0.05 + Math.sin(down1 * Math.PI) * 0.16 * (1 - roll) + Math.sin(phase * 2 - 0.9) * 0.035 * w;
  r.head.rotation.y = Math.sin(t * 1.1 + seed) * 0.6 * P.look + Math.sin(t * 0.37 + seed * 3) * 0.22 * idle * (1 - P.look);
  r.head.rotation.z = -Math.sin(phase - 0.5) * 0.06 * w + Math.sin(t * 0.7 + seed) * 0.07 * idle + 0.22 * curl + 0.1 * P.wash;

  r.legs.forEach((l, i) => {
    const arm = i === 0 || i === 2, s = l.userData.s as number, paw = l.userData.paw as THREE.Group;
    const u = phase + (s > 0 ? 0 : Math.PI);   // jambes en alternance, les bras à l'opposé
    l.rotation.set(0, 0, 0); l.scale.setScalar(1); paw.rotation.set(0, 0, 0);
    if (arm) {
      l.rotation.x = Math.sin(u) * 0.55 * w - 0.35 * sit + push * 0.14 + Math.sin(t * 1.3 + seed + s) * 0.05 * idle;
      l.rotation.z = s * 0.45 * Math.sin(Math.PI * step(0.25, 0.7, q));   // il écarte les bras en se couchant
      aim(l, s * 0.12, -0.9, -0.5 + 1.0 * (1 - eat), eat, 1.12);        // mains posées devant le bol
      aim(l, s * 0.6, 1, 0.15, P.stretch, 1.25);                         // bras levés : il s'étire
      aim(l, s * 0.1, 0.25, 1, P.reach, 1.35);                           // il attrape la porte du frigo
      aim(l, s * 0.55, 1, 0.25, yawn, 1.3);                             // bâillement du réveil
      // endormi : les deux mains glissent sous la joue (le bras du dessous plus haut)
      aim(l, s > 0 ? 0.25 : 0.55, s > 0 ? 0.72 : 0.5, 0.75, curl, s > 0 ? 1.35 : 1.2);
      if (i === 0) aim(l, 0.34, 0.3 + Math.sin(t * 10) * 0.05, 0.9, P.wash, 1.55);   // toilette : la patte devant le museau
    } else {
      const sitK = sit, air = Math.max(0, Math.cos(u));
      // endormi : les genoux remontent, l'un un peu plus que l'autre ; une petite ruade de temps en temps (il rêve)
      const dream = curl * (s < 0 ? Math.max(0, Math.sin(t * 0.5 + seed)) ** 12 * Math.sin(t * 16) * 0.18 : 0);
      l.rotation.x = -Math.sin(u) * 0.42 * w * (1 - sitK) - 1.5 * sitK + 1.45 * eat + (s > 0 ? -0.35 : 0.15) * curl + dream;
      l.rotation.y = s * 0.28 * sitK * (1 - curl);
      l.position.y = (l.userData.y as number) + air * 0.045 * w - (l.userData.y - 0.062) * sitK - (l.userData.y - 0.1) * eat * 0.9;
    }
  });
  r.tail.forEach((s, i) => {
    s.rotation.x = (s.userData.x ??= s.rotation.x) + (i ? 0.32 * curl : 0);   // endormi, la queue s'enroule
    s.rotation.z = Math.sin(t * 2.3 + seed + i * 0.6) * (0.13 + 0.12 * (1 - w)) * (1 - 0.85 * roll) * (1 - P.scruff);
  });

  const c = (t * 0.6 + seed) % 5;
  let lid = c > 4.82 ? Math.max(0.1, Math.abs((c - 4.91) / 0.09)) : 1;
  lid = Math.min(lid, 1 - 0.9 * step(0.35, 0.85, q), 1 - 0.8 * P.stretch, 1 - 0.85 * yawn);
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
const STORE = 'thumb9:';
try { for (const k of Object.keys(localStorage)) if (/^thumb[1-8]:/.test(k)) localStorage.removeItem(k); } catch { /* stockage indisponible */ }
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
  animateCat(rig, 0, 0, 0, 0, '', 2);
  rig.tail.forEach((s, i) => { s.rotation.z = (i - 1) * 0.1; });
  if (opts.yaw) rig.group.rotation.y = opts.yaw;
  scene.add(rig.group); if (!opts.silhouette) scene.add(softShadow());
  if (opts.silhouette) scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { if (m.userData.decal || m.userData.line) m.visible = false; else m.material = new THREE.MeshBasicMaterial({ color: mix(hex, '#ffffff', 0.15) }); } });
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  cam.position.set(0.85, 0.98, 2.35); cam.lookAt(0, 0.36, 0);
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
  let yaw = 0.5, pitch = 0.3, vy = 0, drag: { x: number; y: number } | null = null, alive = true, t = 0, last = performance.now(), act: Act = '', actUntil = 2, W = 0, H = 0;
  const ACTS: Act[] = ['sit', 'look', 'wash', '', 'stretch', 'look', ''];
  const place = () => { const d = 2.6; cam.position.set(0, 0.34 + d * Math.sin(pitch), d * Math.cos(pitch)); cam.lookAt(0, 0.36, 0); };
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
