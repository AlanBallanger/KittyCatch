import * as THREE from 'three';
import { look, GRAD } from './style3d';
import { mix, lum } from './color';

export interface CatRig {
  group: THREE.Group; body: THREE.Group; torso: THREE.Mesh; head: THREE.Group;
  legs: THREE.Group[]; tail: THREE.Group[]; eyes: THREE.Group[];
  pose: Record<'sit' | 'wash' | 'stretch' | 'sleep' | 'look' | 'scruff' | 'eat', number>;
}

/** Ombrage « dessin animé » : dégradé à 3 paliers, avec un fin contour sombre autour de chaque forme. */
const soft = (c: string) => new THREE.MeshToonMaterial({ color: c, gradientMap: GRAD });
// formes arrondies : assez de faces pour être lisses, assez peu pour rester légères (~3 000 triangles par chat)
const ball = (r: number, w = 32, h = 20) => new THREE.SphereGeometry(r, Math.max(w, 28), Math.max(h, 18));
const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, Math.max(0.005, len), 8, 20);
/** Oreille douce : un cône dont la pointe et les bords sont arrondis (profil tourné), aplati d'avant en arrière. */
const earGeo = (r: number, h: number) => {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 18; i++) { const t = Math.min(0.975, i / 18); pts.push(new THREE.Vector2(Math.max(0.0006, r * Math.pow(Math.max(0, 1 - Math.pow(t, 1.45)), 0.9)), t * h)); }
  const g = new THREE.LatheGeometry(pts, 28); g.scale(1, 1, 0.6); return g;
};

/** Chat chibi tout rond (≈ 45 cm de long, grosse tête, touffes de poils). Avant du chat = +Z, sol = Y 0. */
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

export function buildCat(hex: string, eyeHex: string, tr: Traits = {}): CatRig {
  const coat = tr.coat ?? 'court', plate = tr.face === 'plate', tri = tr.face === 'triangle', long = coat === 'long', nu = coat === 'nu';
  const bd = tr.body ?? 'moyen';
  const BM = { trapu: [1.12, 1.05, 0.88], moyen: [1, 1, 1], fin: [0.88, 0.95, 1.12], costaud: [1.2, 1.15, 1.08] }[bd];
  const ll = { trapu: 0.8, moyen: 1, fin: 1.2, costaud: 1 }[bd];            // longueur des pattes
  const lw = { trapu: 1.1, moyen: 1, fin: 0.9, costaud: 1.25 }[bd];          // épaisseur des pattes
  const lift = 0.18 * (ll - 1) - 0.045;                                               // le haut du corps suit la hauteur des pattes
  const dark = lum(hex) < 0.22;
  const bodyM = soft(nu ? mix(hex, '#f2b3ab', 0.25) : hex);
  const pel = tr.pelage && tr.pelage.kind !== 'unie' && tr.pelage.colors.length > 1 ? tr.pelage : null;
  const meridM = pel ? new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: GRAD, map: patternTex(pel, false) }) : bodyM;
  const ringM = pel ? new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: GRAD, map: patternTex(pel, true) }) : bodyM;
  const lightM = soft(mix(hex, '#ffffff', dark ? 0.25 : 0.5));
  const pinkM = soft('#f19ab0');
  const inkM = new THREE.MeshBasicMaterial({ color: mix(hex, '#1c1013', dark ? 0.9 : 0.7), side: THREE.BackSide });
  /** Contour : coque légèrement agrandie (face arrière seule), d'épaisseur constante (w mètres). */
  const inked = <T extends THREE.Mesh>(m: T, w = 0.0085): T => {
    m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox!, f = (lo: number, hi: number, sc: number) => 1 + w / Math.max(1e-3, ((hi - lo) / 2) * Math.abs(sc));
    const h = new THREE.Mesh(m.geometry, inkM);
    h.scale.set(f(bb.min.x, bb.max.x, m.scale.x), f(bb.min.y, bb.max.y, m.scale.y), f(bb.min.z, bb.max.z, m.scale.z));
    h.userData.hull = true; m.add(h); return m;
  };
  const group = new THREE.Group(); group.rotation.order = 'YXZ';

  const body = new THREE.Group();
  const torso = new THREE.Mesh(ball(1, 40, 26), meridM);
  const ts = long ? [0.19, 0.18, 0.25] : nu ? [0.15, 0.14, 0.22] : [0.17, 0.16, 0.23];
  torso.scale.set(ts[0] * BM[0], ts[1] * BM[1], ts[2] * BM[2]); torso.userData.sy = ts[1] * BM[1]; torso.position.set(0, 0.24 + lift, 0);
  inked(torso, 0.011);
  const belly = new THREE.Mesh(ball(1, 24, 16), lightM);
  belly.scale.set(0.12 * BM[0], 0.07, 0.16 * BM[2]); belly.position.set(0, 0.17 + lift, 0.03);
  body.add(torso, belly);
  group.add(body);

  const lt = (long ? 1.2 : nu ? 0.85 : 1) * lw;
  const legs: THREE.Group[] = [];
  for (const [sx, z] of [[-1, 0.14], [1, -0.14], [1, 0.14], [-1, -0.14]] as const) {
    const g = new THREE.Group(); g.position.set(sx * 0.09 * BM[0], 0.2 + lift, z * 0.9 * BM[2]);
    const r = 0.05 * lt;
    const leg = new THREE.Mesh(capsule(r, 0.15 * ll - 2 * r), ringM); leg.position.y = -0.075 * ll;
    const paw = new THREE.Mesh(ball(0.058, 20, 14), lightM); paw.position.set(0, -0.145 * ll, 0.018); paw.scale.set(1, 0.62, 1.15);
    g.add(inked(leg, 0.007), inked(paw, 0.006)); group.add(g); legs.push(g);
  }

  const head = new THREE.Group(); head.position.set(0, 0.43 + lift, 0.2 * BM[2] + (BM[2] - 1) * 0.1); head.userData.hy = 0.43 + lift; if (bd === 'costaud') head.scale.setScalar(1.28); else if (look.ac) head.scale.setScalar(1.22);
  const skull = new THREE.Mesh(ball(0.17, 44, 30), meridM); skull.scale.set(plate ? 1.2 : tri ? 0.98 : 1.15, tri ? 0.92 : 0.95, plate ? 0.85 : tri ? 1.15 : 1);
  const muzzle = new THREE.Mesh(ball(0.075, 28, 18), lightM); if (plate) { muzzle.position.set(0, -0.035, 0.115); muzzle.scale.set(1.3, 0.75, 0.5); } else if (tri) { muzzle.position.set(0, -0.05, 0.16); muzzle.scale.set(0.85, 0.75, 1.1); } else { muzzle.position.set(0, -0.045, 0.14); muzzle.scale.set(1.25, 0.8, 0.9); }
  const nose = new THREE.Mesh(ball(0.02, 20, 14), pinkM); nose.position.set(0, plate ? 0.005 : -0.005, plate ? 0.16 : tri ? 0.235 : 0.208); nose.scale.set(1.2, 0.75, 0.8);
  inked(skull, 0.012);
  head.add(skull, muzzle, nose);
  // repères à la surface du crâne (yeux, joues, moustaches)
  const Rx = 0.17 * (plate ? 1.2 : tri ? 0.98 : 1.15), Ry = 0.17 * (tri ? 0.92 : 0.95), Rz = 0.17 * (plate ? 0.85 : tri ? 1.15 : 1);
  const sz = (x: number, y: number) => Rz * Math.sqrt(Math.max(0, 1 - (x / Rx) ** 2 - (y / Ry) ** 2));
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0035, 6, 12, Math.PI), soft('#7a4a52'));
  mouth.position.set(0, nose.position.y - 0.028, nose.position.z - 0.012); mouth.rotation.z = Math.PI; mouth.scale.set(1.3, 0.9, 1);
  head.add(mouth);

  const eyes: THREE.Group[] = [];
  const ex = plate ? 0.095 : tri ? 0.08 : 0.09, ey = plate ? -0.005 : 0.0;
  for (const s of [-1, 1]) {
    const k = nu ? 1.5 : tri ? 1.3 : 1;
    const ear = new THREE.Mesh(earGeo(0.082, 0.125), bodyM); ear.position.set(s * 0.105, nu ? 0.155 : 0.14, -0.01); ear.rotation.z = -s * 0.28; ear.scale.setScalar(k);
    const inner = new THREE.Mesh(earGeo(0.05, 0.082), pinkM); inner.position.set(s * 0.105, nu ? 0.152 : 0.137, 0.02); inner.rotation.z = -s * 0.28; inner.scale.setScalar(k);
    // grands yeux brillants
    const eg = new THREE.Group(); eg.position.set(s * ex, ey, sz(ex, ey) - 0.012); eg.userData.s = plate ? 1.1 : 1; eg.scale.setScalar(eg.userData.s);
    const iris = new THREE.Mesh(ball(0.052, 28, 20), look.ac ? new THREE.MeshBasicMaterial({ color: '#2b1b1e' }) : soft(eyeHex)); if (look.ac) iris.scale.set(0.85, 1.25, 0.5); else iris.scale.set(1, 1.18, 0.5);
    const pupil = look.ac ? new THREE.Group() : new THREE.Mesh(ball(0.03, 12, 10), new THREE.MeshBasicMaterial({ color: '#1a0f12' })); pupil.position.z = 0.014; pupil.scale.set(0.62, 1.2, 0.5);
    const hl = new THREE.Mesh(ball(0.016, 14, 10), new THREE.MeshBasicMaterial({ color: '#ffffff' })); hl.position.set(-0.018, 0.03, 0.033);
    const hl2 = new THREE.Mesh(ball(0.008, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' })); hl2.position.set(0.016, -0.02, 0.03);
    eg.add(iris, pupil, hl, hl2); eg.lookAt(s * ex + s * 0.15, ey, 1);
    // joues roses
    const cx = ex + 0.045, cy = ey - 0.045;
    const blush = new THREE.Mesh(new THREE.CircleGeometry(0.036, 24), new THREE.MeshBasicMaterial({ color: '#ff7f9c', transparent: true, opacity: 0.6, depthWrite: false }));
    blush.position.set(s * cx, cy, sz(cx, cy) - 0.003); blush.lookAt(s * (cx + 0.2), cy, blush.position.z + 0.12); blush.scale.set(1.25, 0.8, 1);
    // moustaches
    for (let i = 0; i < 3; i++) {
      const piv = new THREE.Group(); piv.position.set(s * 0.075, -0.052 + (i - 1) * 0.012, sz(0.075, -0.052) - 0.02);
      piv.rotation.y = s * 0.45; piv.rotation.z = -s * (i - 1) * 0.2;
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0016, 0.14, 4), soft(dark ? '#ece6dc' : mix(hex, '#3a2a2a', 0.35)));
      w.rotation.z = Math.PI / 2; w.position.x = s * 0.07; piv.add(w); head.add(piv);
    }
    head.add(inked(ear, 0.007), inner, eg, blush); eyes.push(eg);
  }
  // accessoires : placés d'après les dimensions du crâne (Rx, Ry, Rz) et la position des yeux, donc adaptés à chaque forme de tête
  for (const id of tr.acc ?? []) {
    const add = (m: THREE.Object3D) => { head.add(m); return m; };
    const mesh = (g: THREE.BufferGeometry, col: string, ink = 0) => { const m = new THREE.Mesh(g, soft(col)); return ink ? inked(m, ink) : m; };
    if (id === 'lunettes' || id === 'soleil') {
      const sun = id === 'soleil', rr = sun ? 0.052 : 0.048, zz = sz(ex, ey) + 0.012;
      for (const s of [-1, 1]) {
        const g = new THREE.Group(); g.position.set(s * ex, ey, zz); g.lookAt(s * ex + s * 0.15, ey, zz + 1);
        const rim = mesh(new THREE.TorusGeometry(rr, 0.0075, 8, 24), sun ? '#2a2630' : '#3d3a46'); g.add(rim);
        if (sun) { const lens = new THREE.Mesh(new THREE.CircleGeometry(rr, 20), new THREE.MeshBasicMaterial({ color: '#2b2a36', transparent: true, opacity: 0.92 })); lens.position.z = 0.003; g.add(lens); }
        else { const lens = new THREE.Mesh(new THREE.CircleGeometry(rr, 20), new THREE.MeshBasicMaterial({ color: '#bfe3ff', transparent: true, opacity: 0.08, depthWrite: false })); lens.position.z = 0.003; g.add(lens); }
        add(g);
        const arm = mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.1, 5), '#3d3a46'); arm.rotation.x = Math.PI / 2; arm.position.set(s * (Rx * 0.96), ey + 0.005, zz - 0.06); add(arm);
      }
      const br = mesh(new THREE.CylinderGeometry(0.005, 0.005, ex * 2 - rr * 2 + 0.014, 5), '#3d3a46'); br.rotation.z = Math.PI / 2; br.position.set(0, ey + 0.012, zz + 0.002); add(br);
    } else if (id === 'bonnet') {
      const R = Math.max(Rx, Rz) * 1.06, cap = mesh(new THREE.SphereGeometry(R, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.46), '#e8564f', 0.008);
      cap.scale.set(Rx / R * 1.05, (Ry / R) * 1.12, Rz / R * 1.05); cap.position.set(0, Ry * 0.27, -0.012); cap.rotation.x = -0.18;
      const cuff = mesh(new THREE.TorusGeometry(Rx * 0.93, 0.02, 8, 26), '#fff1e0'); cuff.rotation.x = Math.PI / 2 - 0.18; cuff.scale.set(1, Rz / Rx * 1.02, 1); cuff.position.set(0, Ry * 0.27 + 0.004, -0.012);
      const pom = mesh(new THREE.SphereGeometry(0.036, 14, 10), '#fff1e0', 0.006); pom.position.set(0, Ry * 1.18 + 0.02, -0.03);
      add(cap); add(cuff); add(pom);
    } else if (id === 'couronne') {
      const g = new THREE.Group(); g.position.set(0, Ry * 0.86, -0.012); g.rotation.x = -0.12;
      const base = mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.045, 18, 1, true), '#ffc83d'); (base.material as THREE.Material).side = THREE.DoubleSide; g.add(base);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, sp = mesh(new THREE.ConeGeometry(0.02, 0.055, 8), '#ffc83d', 0.005); sp.position.set(Math.sin(a) * 0.075, 0.05, Math.cos(a) * 0.075); g.add(sp); const gem = mesh(new THREE.SphereGeometry(0.009, 8, 6), ['#ff5d73', '#5db4ff', '#5de8a6'][i % 3]); gem.position.set(Math.sin(a) * 0.078, 0.082, Math.cos(a) * 0.078); g.add(gem); }
      add(g);
    } else if (id === 'noeud' || id === 'collier') {
      const ny = -Ry * 0.86, nz = Rz * 0.52;
      const ring = mesh(new THREE.TorusGeometry(Rx * 0.74, id === 'collier' ? 0.014 : 0.012, 8, 26), id === 'collier' ? '#e8564f' : '#3b5bdb'); ring.rotation.x = Math.PI / 2 + 0.22; ring.scale.set(1, Rz / Rx * 0.98, 1); ring.position.set(0, ny, -0.01);
      add(ring);
      if (id === 'collier') {
        const bell = mesh(new THREE.SphereGeometry(0.026, 14, 10), '#ffc83d', 0.005); bell.position.set(0, ny - 0.012, nz + 0.05); add(bell);
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.004, 0.004), new THREE.MeshBasicMaterial({ color: '#7a5a10' })); slot.position.set(0, ny - 0.016, nz + 0.074); add(slot);
      } else {
        for (const s of [-1, 1]) { const w = mesh(new THREE.ConeGeometry(0.036, 0.07, 3), '#3b5bdb', 0.005); w.rotation.z = -s * Math.PI / 2; w.position.set(s * 0.04, ny - 0.006, nz + 0.05); add(w); }
        const kn = mesh(new THREE.SphereGeometry(0.019, 10, 8), '#2f4ab8'); kn.position.set(0, ny - 0.006, nz + 0.054); add(kn);
      }
    }
  }
  group.add(head);

  // queue : un seul tube lisse et effilé, déformé par une chaîne de 4 os qui se courbent vers le haut
  const tail: THREE.Group[] = [];
  const tf = long ? 1.8 : nu ? 0.6 : 1;
  const angles = [-1.15, 0.5, 0.5, 0.45], SEG = 0.1, TL = SEG * angles.length;
  const r0 = 0.042 * tf, r1 = 0.032 * tf;
  const tg = new THREE.CylinderGeometry(r1, r0, TL, 24, 32, true); tg.translate(0, TL / 2, 0);
  const tp = tg.getAttribute('position'), idx: number[] = [], wts: number[] = [];
  for (let i = 0; i < tp.count; i++) {
    const t = Math.min(angles.length - 1 - 1e-4, Math.max(0, tp.getY(i) / SEG - 0.5)), b0 = Math.floor(t), f = t - b0;
    idx.push(b0, Math.min(b0 + 1, angles.length - 1), 0, 0); wts.push(1 - f, f, 0, 0);
  }
  tg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4)); tg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4));
  const bones: THREE.Bone[] = [];
  angles.forEach((_, i) => { const bn = new THREE.Bone(); bn.position.set(0, i === 0 ? 0 : SEG, 0); if (i) bones[i - 1].add(bn); bones.push(bn); });
  // la queue est accrochée au corps (elle suit respiration, rebond et position assise), base un peu enfoncée dedans
  const tailRoot = new THREE.Group(); tailRoot.position.set(0, 0.27 + lift, -0.19 * BM[2]);
  const tailMesh = new THREE.SkinnedMesh(tg, ringM); tailMesh.frustumCulled = false;
  const hg = tg.clone(), hp = hg.getAttribute('position');            // contour de la queue : même tube, un peu plus épais
  for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), z = hp.getZ(i), rr = Math.hypot(x, z); if (rr > 1e-5) { const f = (rr + 0.0065) / rr; hp.setX(i, x * f); hp.setZ(i, z * f); } }
  const tailHull = new THREE.SkinnedMesh(hg, inkM); tailHull.frustumCulled = false; tailHull.userData.hull = true;
  const tailBase = new THREE.Mesh(ball(r0 * 1.05, 20, 14), bodyM);   // raccord arrondi entre queue et corps
  tailRoot.add(bones[0], tailMesh, tailHull, inked(tailBase, 0.006)); body.add(tailRoot);
  group.updateMatrixWorld(true); const skel = new THREE.Skeleton(bones); tailMesh.bind(skel); tailHull.bind(skel, tailMesh.bindMatrix);
  const tipBall = new THREE.Mesh(ball(r1, 20, 14), bodyM); tipBall.position.y = SEG; bones[bones.length - 1].add(inked(tipBall, 0.006)); // bout arrondi
  bones.forEach((bn, i) => { bn.rotation.x = angles[i]; tail.push(bn as unknown as THREE.Group); });

  return { group, body, torso, head, legs, tail, eyes, pose: { sit: 0, wash: 0, stretch: 0, sleep: 0, look: 0, scruff: 0, eat: 0 } };
}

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
  const sitK = P.sit * (1 - P.sleep) * (1 - P.stretch);

  const breathe = 1 + Math.sin(t * (2.1 - P.sleep * 0.8) + seed) * (0.03 + 0.035 * P.sleep) * (1 - w * 0.6);
  r.torso.scale.y = (r.torso.userData.sy ?? 0.14) * breathe;
  const bob = Math.abs(Math.sin(phase)) * 0.018 * w;
  r.body.position.y = bob - 0.05 * sitK - 0.09 * P.sleep;
  r.body.rotation.x = -0.32 * sitK + 0.25 * P.stretch + 0.16 * P.eat;
  const hy = r.head.userData.hy ?? 0.43;
  r.head.position.y = hy + bob + Math.sin(t * 2.1 + seed) * 0.004 - 0.06 * P.wash - 0.1 * P.stretch - 0.15 * P.sleep - 0.04 * sitK - 0.1 * P.eat - 0.012 * P.eat * Math.abs(Math.sin(t * 7));
  r.head.position.z = (r.head.position.z * 0 + (r.head.userData.hz ?? (r.head.userData.hz = r.head.position.z))) + 0.04 * P.stretch - 0.04 * P.sleep;
  r.head.rotation.x = Math.sin(phase * 2) * 0.05 * w + (0.55 + Math.sin(t * 10) * 0.12) * P.wash + 0.55 * P.sleep + 0.8 * P.scruff + (0.75 + Math.sin(t * 7) * 0.09) * P.eat;
  r.head.rotation.y = Math.sin(t * 1.1 + seed) * 0.8 * P.look;

  r.legs.forEach((l, i) => {
    const front = i === 0 || i === 2;
    let rx = Math.sin(phase + (i < 2 ? 0 : Math.PI)) * 0.75 * w;
    if (!front) rx += -1.1 * sitK;                                   // assis : pattes arrière repliées
    if (front) rx += -1.0 * P.stretch;                               // étirement : pattes avant tendues
    if (i === 0) rx += -1.4 * P.wash + Math.sin(t * 10) * 0.15 * P.wash; // toilette : une patte levée
    rx += (front ? 0.7 : 1.4) * P.scruff + Math.sin(t * 6 + i) * 0.08 * P.scruff; // tenu par la peau du cou : pattes qui pendent
    l.rotation.x = rx;
    l.scale.y = 1 - 0.55 * P.sleep;
    const by = l.userData.by ?? (l.userData.by = l.position.y);        // hanches plus basses : assis / couché, les pattes touchent le sol
    l.position.y = by - (front ? 0 : 0.09) * sitK - 0.08 * P.sleep;
  });
  r.tail.forEach((s, i) => { s.rotation.z = Math.sin(t * 2.3 + seed + i * 0.6) * (0.14 + 0.12 * (1 - w)) * (1 - 0.6 * P.sleep); });
  r.group.rotation.x = -1.15 * P.scruff;                             // le chat pend, tête en haut
  r.group.rotation.z = Math.sin(t * 7) * 0.07 * P.scruff;

  const c = (t * 0.6 + seed) % 5;
  let lid = c > 4.82 ? Math.max(0.1, Math.abs((c - 4.91) / 0.09)) : 1;
  lid = Math.min(lid, 1 - 0.9 * P.sleep, 1 - 0.45 * P.scruff);       // il dort / il boude
  r.eyes.forEach((e) => { e.scale.y = Math.max(0.08, lid) * (e.userData.s ?? 1); });
}

// ---------- miniatures 3D (une seule instance WebGL partagée) ----------
const SIZE = 360;
let tr: THREE.WebGLRenderer | null | undefined;
const cache = new Map<string, string>();

/** Petite ombre douce sous le chat (plus de socle). */
function softShadow(): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(60,40,30,0.32)'); gr.addColorStop(1, 'rgba(60,40,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.002; return m;
}

/** Image (data URL) d'un chat 3D (sans socle, avec une ombre douce) ; null si WebGL est indisponible. */
export function catThumb(hex: string, eyes: string, opts: { silhouette?: boolean; traits?: Traits; noBase?: boolean; size?: number; crop?: boolean; yaw?: number } = {}): string | null {
  const key = `${opts.yaw ? 'y' + opts.yaw + '|' : ''}${(opts.traits?.acc ?? []).join('+')}|${opts.traits?.pelage ? opts.traits.pelage.kind + opts.traits.pelage.colors.join('') + '|' : ''}${opts.crop ? 'c|' : ''}${opts.size ? opts.size + '|' : ''}${opts.noBase ? 'nb|' : ''}${hex}|${eyes}|${opts.silhouette ? 1 : 0}|${opts.traits?.coat ?? ''}|${opts.traits?.face ?? ''}|${opts.traits?.body ?? ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (tr === undefined) {
    try {
      const canvas = document.createElement('canvas');
      tr = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
      tr.setSize(SIZE, SIZE, false); tr.setPixelRatio(1); tr.setClearColor(0x000000, 0);
    } catch { tr = null; }
  }
  if (!tr) return null;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc8bfae, 1.9));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.4); sun.position.set(1.5, 3, 2.5); scene.add(sun);
  const rig = buildCat(hex, eyes, opts.traits);
  rig.tail.forEach((s, i) => { s.rotation.z = (i - 1) * 0.1; });
  if (opts.yaw) rig.group.rotation.y = opts.yaw;
  scene.add(rig.group); if (!opts.silhouette) scene.add(softShadow());
  if (opts.silhouette) scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { if (m.userData.hull) m.visible = false; else m.material = new THREE.MeshBasicMaterial({ color: mix(hex, '#ffffff', 0.15) }); } });
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  cam.position.set(1.1, 0.92, 1.8); cam.lookAt(0, 0.2, 0.02);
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
  cache.set(key, url);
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
  const place = () => { const d = 2.15; cam.position.set(Math.sin(yaw) * 0 + 0, 0.2 + d * Math.sin(pitch), d * Math.cos(pitch)); cam.lookAt(0, 0.22, 0); };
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
