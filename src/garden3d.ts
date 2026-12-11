import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildCat, animateCat, type CatRig, type Act } from './cat3d';
import { meow, unlockAudio } from './meow';
import { GRID, buildFurniture, footprint, SURF, type Placed, type Kind } from './furniture';
import type { Cat } from './store';

export const BASE_SIZE = 5; // 5 m × 5 m au départ
const LIM = [-9, 14]; // limites d'extension (cases)
export const key = (x: number, z: number) => `${x},${z}`;
const parse = (k: string): [number, number] => { const [x, z] = k.split(',').map(Number); return [x, z]; };
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Prix de la (extra+1)-ième case ajoutée. */
export const cellCost = (extra: number) => Math.min(80, 10 + extra);
export const totalCost = (extra: number, n: number) => { let s = 0; for (let i = 0; i < n; i++) s += cellCost(extra + i); return s; };

const hash = (x: number, z: number, s = 0) => {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
let parquet: THREE.CanvasTexture | null = null;
/** Parquet : lames de 20 cm, décalées d'une rangée à l'autre, tons de bois légèrement variés. */
function parquetTexture(): THREE.CanvasTexture {
  if (parquet) return parquet;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!, rows = 5, ph = S / rows;
  const r = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  g.fillStyle = '#c99a62'; g.fillRect(0, 0, S, S);
  for (let row = 0; row < rows; row++) {
    let x = -((row * 83) % 150), i = 0;
    while (x < S) {
      const len = 110 + Math.floor(r(row * 31 + i) * 70);
      g.fillStyle = `hsl(${30 + r(row * 7 + i + 3) * 5}, ${46 + r(row + i) * 8}%, ${57 + r(row * 13 + i * 5) * 8}%)`;
      g.fillRect(x, row * ph, len, ph);
      g.fillStyle = 'rgba(95,58,28,0.34)'; g.fillRect(x, row * ph, 1.5, ph); // joint de bout
      g.fillStyle = 'rgba(255,235,200,0.10)'; g.fillRect(x + 2, row * ph + ph * (0.3 + r(row * 5 + i) * 0.4), len - 4, 1.2); // veine
      x += len; i++;
    }
    g.fillStyle = 'rgba(95,58,28,0.34)'; g.fillRect(0, row * ph, S, 1.5); // joint long
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (parquet = t);
}
const mat = (c: string) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 1 });

interface Agent {
  id: string; rig: CatRig; x: number; z: number; yaw: number; tx: number; tz: number;
  wait: number; walk: number; phase: number; seed: number; born: number; shadow: THREE.Mesh; sig: string; pitch: number;
  act: Act; lift: number; zz: THREE.Sprite; faceYaw?: number; y: number; perched: boolean;
}
export interface GardenOpts {
  container: HTMLElement; cats: Cat[]; extra: string[]; arriving?: string; furniture: Placed[]; onFurniture: (l: Placed[]) => void;
  onCat: (id: string) => void; onSelect: () => void; home?: string;
}

/** Halo vert doux autour d'un rectangle w × d (m) : le halo dépasse le meuble de ~12 cm, flou compris. */
function haloTexture(w: number, d: number) {
  const S = 80, c = document.createElement('canvas'); c.width = Math.ceil(w * S); c.height = Math.ceil(d * S);
  const x = c.getContext('2d')!, inset = 0.2 * S;
  x.shadowColor = '#3ddc84'; x.shadowBlur = 0.16 * S; x.fillStyle = '#6fe6a0';
  for (let i = 0; i < 2; i++) { x.beginPath(); x.roundRect(inset, inset, c.width - inset * 2, c.height - inset * 2, 0.1 * S); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const cardboard = (c: string) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 1 });
/** Boîte en carton 75 × 50 × 60 cm, rabats mobiles. */
function makeBox() {
  const W = 0.75, H = 0.5, D = 0.6, T = 0.03;
  const g = new THREE.Group(), body = cardboard('#cf9f66'), inner = cardboard('#8a6238');
  const part = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, par: THREE.Object3D = g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); par.add(o); return o; };
  part(W, T, D, inner, 0, T / 2, 0);
  part(W, H, T, body, 0, H / 2, D / 2 - T / 2); part(W, H, T, body, 0, H / 2, -D / 2 + T / 2);
  part(T, H, D, body, -W / 2 + T / 2, H / 2, 0); part(T, H, D, body, W / 2 - T / 2, H / 2, 0);
  const flaps: THREE.Group[] = [];
  const flap = (px: number, pz: number, ox: number, oz: number, w: number, d: number, y: number, col: string) => {
    const pv = new THREE.Group(); pv.position.set(px, H, pz); part(w, 0.02, d, cardboard(col), ox, y, oz, pv); g.add(pv); flaps.push(pv); return pv;
  };
  flap(0, D / 2, 0, -D / 4, W, D / 2, 0.01, '#dcae72');   // 0 : avant
  flap(0, -D / 2, 0, D / 4, W, D / 2, 0.01, '#dcae72');   // 1 : arrière
  flap(-W / 2, 0, W / 4, 0, W / 2, D, 0.035, '#e2b87e');   // 2 : gauche
  flap(W / 2, 0, -W / 4, 0, W / 2, D, 0.035, '#e2b87e');   // 3 : droite
  part(0.1, 0.006, D, cardboard('#f1e2bd'), 0, H + 0.07, 0, flaps[2]);                            // ruban (suit le rabat gauche, invisible une fois ouvert)
  flaps[2].children[1].position.set(W / 2, 0.07, 0);
  return { g, flaps };
}

export class Garden3D {
  private o: GardenOpts;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private ground = new THREE.Group();
  private decor = new THREE.Group();
  private overlay = new THREE.Group();
  private agents = new Map<string, Agent>();
  private cells = new Set<string>();
  private walkable: [number, number][] = [];
  private blocks: { x0: number; x1: number; z0: number; z1: number }[] = [];
  private selected = new Set<string>();
  private expand = false;
  private raf = 0;
  private last = performance.now();
  private t = 0;
  private ro: ResizeObserver;
  private down: { x: number; y: number; t: number } | null = null;
  private readonly az = 0;
  private readonly polar = 0.65;
  private hit: THREE.Object3D[] = [];
  private items: Placed[] = [];
  private furn = new THREE.Group();
  private fOverlay = new THREE.Group();
  private fMap = new Map<string, THREE.Group>();
  private layout = false;
  private selId: string | null = null;
  private pendF: { id: string; dx: number; dz: number; moved: boolean } | null = null;
  private sized = false;
  private arrive: { a: Agent; box: THREE.Group; flaps: THREE.Group[]; t0: number; px: number; pz: number; ex: number; ez: number; meowed: boolean } | null = null;
  private ids = new Set<number>();
  private pending: { a: Agent; x: number; y: number } | null = null;
  private holdTimer = 0;
  private lastTap: { id: string; t: number } | null = null;
  private held: Agent | null = null;
  private surfs: { x0: number; x1: number; z0: number; z1: number; h: number }[] = [];
  private candMat = new THREE.MeshBasicMaterial({ color: '#4fb6f0', transparent: true, opacity: 0.5, depthWrite: false });
  private selMat = new THREE.MeshBasicMaterial({ color: '#6fdc9a', transparent: true, opacity: 0.75, depthWrite: false });
  private shadowMat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.2, depthWrite: false });
  private shadowGeo = new THREE.CircleGeometry(0.2, 14);

  constructor(o: GardenOpts) {
    this.o = o;
    const w = o.container.clientWidth || 360, h = o.container.clientHeight || 420;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
    o.container.prepend(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(55, w / h, 0.05, 160);
    this.scene.add(new THREE.HemisphereLight(0xe4f2ff, 0x9fb27a, 1.9));
    const sun = new THREE.DirectionalLight(0xfff1d8, 2.3); sun.position.set(6, 12, 4); this.scene.add(sun);
    this.scene.add(this.ground, this.decor, this.overlay, this.furn, this.fOverlay);
    this.items = o.furniture.map((p) => ({ ...p }));

    this.setCells(o.extra, true);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    // angle verrouillé : pas de rotation, seulement zoom (pincer) et déplacement
    Object.assign(this.controls, {
      enableDamping: true, dampingFactor: 0.12, enableRotate: false, screenSpacePanning: false, minDistance: 3,
      minPolarAngle: this.polar, maxPolarAngle: this.polar, minAzimuthAngle: this.az, maxAzimuthAngle: this.az,
    });
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
    this.refit(true);

    this.syncCats(o.cats, true);
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => this.onDown(e), { capture: true });
    el.addEventListener('pointermove', (e) => this.onMove(e));
    el.addEventListener('pointerup', (e) => this.onUp(e));
    el.addEventListener('pointercancel', (e) => this.onUp(e, true));
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(o.container);
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  // ---------- cases ----------
  private bounds() {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    this.cells.forEach((k) => { const [x, z] = parse(k); x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z0 = Math.min(z0, z); z1 = Math.max(z1, z + 1); });
    return { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
  }
  private place(cam: THREE.PerspectiveCamera, cx: number, cz: number, d: number) {
    const sp = Math.sin(this.polar);
    cam.position.set(cx + d * sp * Math.sin(this.az), d * Math.cos(this.polar), cz + d * sp * Math.cos(this.az));
    cam.lookAt(cx, 0, cz); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  }
  /** Plus grand recul où tout l'écran montre encore le sol ou un mur : on est « dans » la pièce, sans vide autour. */
  private fitDistance(): number {
    this.scene.updateMatrixWorld(true);
    const b = this.bounds(), t = new THREE.PerspectiveCamera(this.camera.fov, this.camera.aspect, 0.05, 160), ray = new THREE.Raycaster();
    const pts: THREE.Vector2[] = [];
    for (const y of [-0.98, -0.5, 0, 0.5, 0.98]) for (const x of [-0.98, -0.5, 0, 0.5, 0.98]) pts.push(new THREE.Vector2(x, y));
    const covered = (d: number) => { this.place(t, b.cx, b.cz, d); return pts.every((p) => { ray.setFromCamera(p, t); return ray.intersectObjects(this.hit, false).length > 0; }); };
    let lo = 2.5, hi = 70;
    if (!covered(lo)) return 4;
    if (covered(hi)) return hi;
    for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (covered(m)) lo = m; else hi = m; }
    return lo;
  }
  /** Recul maximal : on voit le bas du sol (bord avant) et le haut du mur du fond, pas plus. La largeur peut déborder (on se déplace). */
  private roomFit(): number {
    const b = this.bounds(), t = new THREE.PerspectiveCamera(this.camera.fov, this.camera.aspect, 0.05, 160);
    const front = [[b.x0, 0, b.z1], [b.x1, 0, b.z1]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const top = [[b.x0, 2.6, b.z0], [b.x1, 2.6, b.z0]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    let last = 3;
    for (let d = 3; d < 90; d += 0.1) {
      this.place(t, b.cx, b.cz, d);
      const span = Math.min(...top.map((p) => p.clone().project(t).y)) - Math.max(...front.map((p) => p.clone().project(t).y));
      if (span < 0.86 + 0.76) return last;   // plus loin, on verrait du vide : bord avant du sol en bas, haut du mur en haut
      last = d;
    }
    return 90;
  }
  private tcam: THREE.PerspectiveCamera | null = null;
  /** Plage de la cible (x, z) autorisée à cette distance : les bords de la pièce ne dépassent jamais ceux de l'écran. */
  private panRange(d: number) {
    const b = this.bounds();
    const t = (this.tcam ??= new THREE.PerspectiveCamera(55, 1, 0.05, 160));
    t.fov = this.camera.fov; t.aspect = this.camera.aspect; t.updateProjectionMatrix();
    const v = new THREE.Vector3();
    const R = [[b.x1, 0, b.z1], [b.x1, 2.6, b.z1], [b.x1, 0, b.z0], [b.x1, 2.6, b.z0]], L = [[b.x0, 0, b.z1], [b.x0, 2.6, b.z1], [b.x0, 0, b.z0], [b.x0, 2.6, b.z0]];
    const FR = [[b.x0, 0, b.z1], [b.x1, 0, b.z1]], TOP = [[b.x0, 2.6, b.z0], [b.x1, 2.6, b.z0]];
    // projection d'un groupe de points ; ceux qui sont derrière la caméra sont ignorés (valeur par défaut si tous le sont)
    const ndc = (tx: number, tz: number, pts: number[][], k: 'x' | 'y', fn: (...a: number[]) => number, none: number) => {
      this.place(t, tx, tz, d);
      const vals: number[] = [];
      for (const [x, y, z] of pts) { v.set(x, y, z); if (v.clone().applyMatrix4(t.matrixWorldInverse).z > -0.05) continue; vals.push(v.project(t)[k]); }
      return vals.length ? fn(...vals) : none;
    };
    // dichotomie sur une fonction monotone : plus grande valeur de s dans [lo, hi] telle que ok(s)
    const maxOk = (lo: number, hi: number, ok: (s: number) => boolean) => { if (!ok(lo)) return lo; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; } return lo; };
    const W = Math.max(b.x1 - b.x0, b.z1 - b.z0) + 8;
    // bord droit de la pièce ≥ bord droit de l'écran  ⇒  cible.x ≤ x1max
    const x1 = maxOk(b.cx - W, b.cx + W, (s) => ndc(s, b.cz, R, 'x', Math.max, -9) >= 1);
    // bord gauche ≤ bord gauche de l'écran  ⇒  cible.x ≥ x0min  (on teste l'opposé)
    const x0 = b.cx + W - maxOk(0, 2 * W, (s) => ndc(b.cx + W - s, b.cz, L, 'x', Math.min, 9) <= -1);
    // bord avant du sol sous la ligne basse de l'écran  ⇒  cible.z ≤ z1max
    const z1 = maxOk(b.cz - W, b.cz + W, (s) => ndc(b.cx, s, FR, 'y', Math.max, -9) <= -0.76);
    // haut du mur du fond au-dessus de la ligne haute  ⇒  cible.z ≥ z0min
    const z0 = b.cz + W - maxOk(0, 2 * W, (s) => ndc(b.cx, b.cz + W - s, TOP, 'y', Math.min, -9) >= 0.86);
    const rx = x0 > x1 ? [b.cx, b.cx] : [x0, x1], rz = z0 > z1 ? [(z0 + z1) / 2, (z0 + z1) / 2] : [z0, z1];
    return { x0: rx[0], x1: rx[1], z0: rz[0], z1: rz[1] };
  }
  /** reset : on recentre et on remet le zoom au maximum de recul ; sinon on met juste à jour la limite. */
  private refit(reset: boolean) {
    const b = this.bounds();
    const d = this.roomFit();
    this.controls.maxDistance = d;
    if (reset) { this.place(this.camera, b.cx, b.cz, d); this.controls.target.set(b.cx, 0, b.cz); }
    this.controls.update();
  }

  setCells(extra: string[], first = false) {
    this.cells = new Set<string>();
    for (let x = 0; x < BASE_SIZE; x++) for (let z = 0; z < BASE_SIZE; z++) this.cells.add(key(x, z));
    extra.forEach((k) => this.cells.add(k));
    this.selected.clear();
    this.buildGround(first);
    this.buildOverlay();
    if (!first && this.controls) this.refit(true);
  }

  private buildGround(first: boolean) {
    const clear = (g: THREE.Group) => { g.children.slice().forEach((c) => { g.remove(c); (c as THREE.Mesh).geometry?.dispose?.(); }); };
    clear(this.ground); clear(this.decor);
    const cells = [...this.cells].map(parse);
    const n = cells.length;
    const floor = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.12, 1), new THREE.MeshStandardMaterial({ map: parquetTexture(), flatShading: true, roughness: 0.75 }), n);
    const plinth = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.5, 1), mat('#8f6a42'), n);
    const m4 = new THREE.Matrix4();
    cells.forEach(([x, z], i) => {
      m4.makeTranslation(x + 0.5, -0.06, z + 0.5); floor.setMatrixAt(i, m4);
      m4.makeTranslation(x + 0.5, -0.37, z + 0.5); plinth.setMatrixAt(i, m4);
    });
    this.ground.add(floor, plinth);

    // murs sur tous les côtés, visibles uniquement de l'intérieur (face avant seule) : vus de dehors ils disparaissent
    const H = 2.6, LO = 1.1;
    const wallLo = new THREE.MeshStandardMaterial({ color: '#ecdcc4', roughness: 1, flatShading: true }), wallHi = new THREE.MeshStandardMaterial({ color: '#f8eddd', roughness: 1, flatShading: true });
    const trim = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 });
    this.hit = [floor];
    const plane = (h: number, m: THREE.Material, px: number, py: number, pz: number, ry: number, inX: number, inZ: number, off: number, hits: boolean) => {
      const o = new THREE.Mesh(new THREE.PlaneGeometry(1, h), m);
      o.position.set(px + inX * off, py, pz + inZ * off); o.rotation.y = ry; this.decor.add(o); if (hits) this.hit.push(o);
    };
    cells.forEach(([x, z]) => {
      ([[-1, 0], [1, 0], [0, -1], [0, 1]] as const).forEach(([dx, dz]) => {
        if (this.cells.has(key(x + dx, z + dz))) return;
        const px = dx === 0 ? x + 0.5 : dx < 0 ? x : x + 1, pz = dz === 0 ? z + 0.5 : dz < 0 ? z : z + 1;
        const ry = dx < 0 ? Math.PI / 2 : dx > 0 ? -Math.PI / 2 : dz < 0 ? 0 : Math.PI, inX = -dx, inZ = -dz;
        plane(LO, wallLo, px, LO / 2, pz, ry, inX, inZ, 0, true);
        plane(H - LO, wallHi, px, LO + (H - LO) / 2, pz, ry, inX, inZ, 0, true);
        plane(0.14, trim, px, 0.07, pz, ry, inX, inZ, 0.012, false);
        plane(0.05, trim, px, LO, pz, ry, inX, inZ, 0.01, false);
      });
    });

    this.buildSign();
    this.buildFurn();

    this.walkable = cells;
    if (!first) this.agents.forEach((a) => this.retarget(a));
  }

  /** Enseigne en bois avec le nom du salon, sur le mur du fond (à gauche, au-dessus de la bibliothèque). */
  private buildSign() {
    const name = (this.o.home ?? '').trim();
    if (!name) return;
    const cells = [...this.cells].map(parse);
    const zMin = Math.min(...cells.map(([, z]) => z));
    const back = cells.filter(([x, z]) => z === zMin && !this.cells.has(key(x, z - 1)));
    if (!back.length) return;
    const [bx, bz] = back.sort((a, b) => Math.abs(a[0] + 0.5 - 1.6) - Math.abs(b[0] + 0.5 - 1.6))[0];
    const W = 640, H = 180, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#b98a5a'; c.beginPath(); c.roundRect(4, 4, W - 8, H - 8, 26); c.fill();
    c.strokeStyle = '#8f6a42'; c.lineWidth = 8; c.stroke();
    c.fillStyle = 'rgba(255,255,255,.12)'; for (let y = 28; y < H - 20; y += 38) c.fillRect(22, y, W - 44, 3);
    let fs = 96; c.font = `900 ${fs}px ui-rounded, 'Nunito', system-ui, sans-serif`;
    while (c.measureText(name).width > W - 90 && fs > 28) { fs -= 4; c.font = `900 ${fs}px ui-rounded, 'Nunito', system-ui, sans-serif`; }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(80,50,25,.45)'; c.fillText(name, W / 2 + 3, H / 2 + 6);
    c.fillStyle = '#fff4e2'; c.fillText(name, W / 2, H / 2 + 3);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.0 * H / W), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    m.position.set(bx + 0.5, 2.0, bz + 0.03); this.decor.add(m);
  }

  // ---------- meubles (grille de 20 cm) ----------
  private buildFurn() {
    this.furn.children.slice().forEach((c) => { this.furn.remove(c); c.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); } }); });
    this.fMap.clear();
    this.items.forEach((p) => {
      const g = buildFurniture(p.k);
      g.position.set(p.gx * GRID, 0, p.gz * GRID); g.rotation.y = (p.rot * Math.PI) / 2; g.userData.fid = p.id;
      this.furn.add(g); this.fMap.set(p.id, g);
    });
    this.updateBlocks(); this.buildFOverlay(); this.ejectCats();
  }
  private updateBlocks() {
    this.blocks = this.items.map(footprint).filter((f) => f.block);
    this.surfs = this.items.filter((p) => SURF[p.k]).map((p) => ({ ...footprint(p), h: SURF[p.k]! }));
  }
  /** Hauteur de la surface (table, canapé…) sous un point, 0 si c'est le sol. */
  private surfAt(x: number, z: number) {
    let h = 0;
    for (const s of this.surfs) if (x > s.x0 + 0.04 && x < s.x1 - 0.04 && z > s.z0 + 0.04 && z < s.z1 - 0.04) h = Math.max(h, s.h);
    return h;
  }
  private haloMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false });
  private glowMeshes: THREE.Mesh[] = [];
  private buildFOverlay() {
    this.fOverlay.children.slice().forEach((c) => { this.fOverlay.remove(c); (c as THREE.Mesh).geometry?.dispose?.(); });
    // on retire d'abord toute lueur précédente
    this.glowMeshes.forEach((m) => { const mt = m.material as THREE.MeshStandardMaterial; mt.emissive.set(m.userData.e0 ?? '#000000'); mt.emissiveIntensity = m.userData.i0 ?? 1; });
    this.glowMeshes = [];
    const it = this.items.find((p) => p.id === this.selId);
    if (!this.layout || !it) return;
    const f = footprint(it), px = 0.34;
    const w = f.x1 - f.x0 + px * 2, d = f.z1 - f.z0 + px * 2;
    this.haloMat.map?.dispose(); this.haloMat.map = haloTexture(w, d); this.haloMat.needsUpdate = true;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.haloMat);
    m.rotation.x = -Math.PI / 2; m.position.set((f.x0 + f.x1) / 2, 0.035, (f.z0 + f.z1) / 2); this.fOverlay.add(m);
    // le meuble lui-même s'illumine en vert
    this.fMap.get(it.id)?.traverse((o) => {
      const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
      const mt = mesh.material as THREE.MeshStandardMaterial; if (!mt.emissive) return;
      mesh.userData.e0 = mt.emissive.getHex(); mesh.userData.i0 = mt.emissiveIntensity;
      mt.emissive.set('#35d27a'); this.glowMeshes.push(mesh);
    });
  }
  /** Les chats qui se retrouvent dans un meuble sont repositionnés. */
  private ejectCats() { this.agents.forEach((a) => { if (!a.perched && !this.free(a.x, a.z)) { const [x, z] = this.freePoint(); a.x = x; a.z = z; this.retarget(a, true); } }); }
  private valid(p: Placed): boolean {
    const f = footprint(p), e = 0.01;
    for (let x = f.x0 + e; x <= f.x1 - e + 1e-6; x += 0.1) for (let z = f.z0 + e; z <= f.z1 - e + 1e-6; z += 0.1) if (!this.inGarden(x, z)) return false;
    for (const [x, z] of [[f.x1 - e, f.z0 + e], [f.x0 + e, f.z1 - e], [f.x1 - e, f.z1 - e]]) if (!this.inGarden(x, z)) return false;
    if (!f.block) return true;
    return !this.items.some((o) => { if (o.id === p.id) return false; const g = footprint(o); return g.block && f.x0 < g.x1 - 0.001 && f.x1 > g.x0 + 0.001 && f.z0 < g.z1 - 0.001 && f.z1 > g.z0 + 0.001; });
  }
  setLayout(on: boolean) {
    this.layout = on; if (on) { this.expand = false; this.selected.clear(); this.buildOverlay(); } else this.selId = null;
    this.buildFOverlay(); this.o.onSelect();
  }
  selectedFurniture(): Placed | null { return this.items.find((p) => p.id === this.selId) ?? null; }
  furnitureCount() { return this.items.length; }
  private emitFurn() { this.o.onFurniture(this.items.map((p) => ({ ...p }))); }
  /** Ajoute un meuble à la place libre la plus proche du centre de la pièce. */
  addFurniture(k: Kind): boolean {
    const b = this.bounds(), cx = Math.round(b.cx / GRID), cz = Math.round(b.cz / GRID);
    for (let r = 0; r < 60; r++) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const p: Placed = { id: `u${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`, k, gx: cx + dx, gz: cz + dz, rot: 0 };
      if (this.valid(p)) { this.items.push(p); this.selId = p.id; this.buildFurn(); this.emitFurn(); this.o.onSelect(); return true; }
    }
    return false;
  }
  rotateSelected() {
    const it = this.items.find((p) => p.id === this.selId); if (!it) return;
    for (let i = 1; i <= 3; i++) {
      const t: Placed = { ...it, rot: ((it.rot + i) % 4) as Placed['rot'] };
      if (this.valid(t)) { it.rot = t.rot; this.buildFurn(); this.emitFurn(); return; }
    }
  }
  removeSelected() {
    if (!this.selId) return;
    this.items = this.items.filter((p) => p.id !== this.selId); this.selId = null;
    this.buildFurn(); this.emitFurn(); this.o.onSelect();
  }
  private pickFurniture(e: PointerEvent): string | null {
    const gs = this.items.filter((p) => p.k !== 'fenetre').map((p) => this.fMap.get(p.id)!).filter(Boolean);
    const ray = new THREE.Raycaster(); ray.setFromCamera(this.ndc(e), this.camera);
    const hit = ray.intersectObjects(gs, true)[0];
    let n: THREE.Object3D | null = hit?.object ?? null;
    while (n && !n.userData.fid) n = n.parent;
    return n ? n.userData.fid : null;
  }

  // ---------- mode agrandir ----------
  /** Agrandir : on cache les murs et on dézoome pour voir la pièce et les cases voisines. */
  private expandView() {
    const b = this.bounds(), pad = 1.3, t = new THREE.PerspectiveCamera(this.camera.fov, this.camera.aspect, 0.05, 160);
    // zone libre de l'écran (hors en-tête et panneau du bas) : y de -0,22 à 0,78 ; on y recentre la pièce
    const W = this.o.container.clientWidth, H = this.o.container.clientHeight, off = 0.28 * H / 2;
    t.setViewOffset(W, H, 0, off, W, H); this.camera.setViewOffset(W, H, 0, off, W, H);
    const corners = [[b.x0 - pad, b.z0 - pad], [b.x1 + pad, b.z0 - pad], [b.x0 - pad, b.z1 + pad], [b.x1 + pad, b.z1 + pad]];
    let d = 3;
    for (; d < 80; d += 0.25) {
      this.place(t, b.cx, b.cz, d);
      if (corners.every(([x, z]) => { const v = new THREE.Vector3(x, 0, z).project(t); return Math.abs(v.x) < 0.95 && v.y > -0.2 && v.y < 0.75; })) break;
    }
    this.controls.maxDistance = Math.max(d, this.controls.maxDistance);
    this.place(this.camera, b.cx, b.cz, d); this.controls.target.set(b.cx, 0, b.cz); this.controls.update();
  }
  setExpand(on: boolean) { this.decor.visible = !on; if (on) this.expandView(); else { this.camera.clearViewOffset(); this.refit(true); } this.expand = on; if (on) { this.layout = false; this.selId = null; this.buildFOverlay(); } if (!on) this.selected.clear(); this.buildOverlay(); this.o.onSelect(); }
  selection(): string[] { return [...this.selected]; }
  selectionCount() { return this.selected.size; }
  clearSelection() { this.selected.clear(); this.buildOverlay(); this.o.onSelect(); }

  private candidates(): Set<string> {
    const out = new Set<string>();
    const add = (k: string) => {
      const [x, z] = parse(k);
      DIRS.forEach(([dx, dz]) => {
        const nx = x + dx, nz = z + dz, nk = key(nx, nz);
        if (nx < LIM[0] || nx > LIM[1] || nz < LIM[0] || nz > LIM[1]) return;
        if (!this.cells.has(nk) && !this.selected.has(nk)) out.add(nk);
      });
    };
    this.cells.forEach(add); this.selected.forEach(add);
    return out;
  }
  private prune() {
    // une case choisie doit rester reliée au jardin existant (directement ou par d'autres cases choisies)
    const ok = new Set<string>(), q: string[] = [];
    this.selected.forEach((k) => { const [x, z] = parse(k); if (DIRS.some(([dx, dz]) => this.cells.has(key(x + dx, z + dz)))) { ok.add(k); q.push(k); } });
    while (q.length) { const [x, z] = parse(q.pop()!); DIRS.forEach(([dx, dz]) => { const nk = key(x + dx, z + dz); if (this.selected.has(nk) && !ok.has(nk)) { ok.add(nk); q.push(nk); } }); }
    this.selected = ok;
  }
  private buildOverlay() {
    this.overlay.children.slice().forEach((c) => { this.overlay.remove(c); (c as THREE.Mesh).geometry?.dispose?.(); });
    if (!this.expand) return;
    const pg = new THREE.PlaneGeometry(0.92, 0.92); pg.rotateX(-Math.PI / 2);
    this.candidates().forEach((k) => { const [x, z] = parse(k); const m = new THREE.Mesh(pg, this.candMat); m.position.set(x + 0.5, 0.03, z + 0.5); this.overlay.add(m); });
    const bg = new THREE.BoxGeometry(0.96, 0.14, 0.96);
    this.selected.forEach((k) => { const [x, z] = parse(k); const m = new THREE.Mesh(bg, this.selMat); m.position.set(x + 0.5, 0.0, z + 0.5); this.overlay.add(m); });
  }

  // ---------- chats ----------
  setCats(cats: Cat[]) { this.syncCats(cats, false); }
  private syncCats(cats: Cat[], first: boolean) {
    const ids = new Set(cats.map((c) => c.id));
    this.agents.forEach((a, id) => { if (!ids.has(id)) { this.scene.remove(a.rig.group, a.shadow, a.zz); this.agents.delete(id); } });
    cats.forEach((c) => {
      const sig = `${c.coat ?? ''}|${c.face ?? ''}|${c.body ?? ''}`;
      const base = 0.85 + ([...c.id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 40) / 100;
      const pitch = base * ({ costaud: 0.82, trapu: 0.92, fin: 1.1, moyen: 1 }[c.body ?? 'moyen']);
      const old = this.agents.get(c.id);
      if (old) {
        if (old.sig !== sig) { // poil ou tête modifiés : on reconstruit le chat à la même place
          this.scene.remove(old.rig.group);
          old.rig = buildCat(c.hex, c.eyes, { coat: c.coat, face: c.face, body: c.body }); old.rig.group.userData.id = c.id; old.sig = sig;
          this.scene.add(old.rig.group);
        }
        return;
      }
      const rig = buildCat(c.hex, c.eyes, { coat: c.coat, face: c.face, body: c.body }); rig.group.userData.id = c.id;
      const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat); shadow.rotation.x = -Math.PI / 2; shadow.scale.set(1.5, 1, 1);
      const w = this.freePoint();
      const a: Agent = { id: c.id, rig, x: w[0], z: w[1], yaw: Math.random() * 6.28, tx: 0, tz: 0, wait: Math.random() * 2, walk: 0, phase: Math.random() * 6, seed: Math.random() * 20, born: first ? -9 : this.t, shadow, sig, pitch, act: 'sit', lift: 0, zz: this.makeZ(), y: 0, perched: false };
      this.retarget(a, true);
      this.scene.add(rig.group, shadow, a.zz); this.agents.set(c.id, a);
      if (first && this.o.arriving === c.id) this.startArrival(a);
    });
  }
  private startArrival(a: Agent) {
    const [px, pz] = this.freePoint(), b = this.bounds();
    const dx = b.cx - px, dz = b.cz - pz, n = Math.hypot(dx, dz) || 1;
    let ex = px + (dx / n) * 0.65, ez = pz + (dz / n) * 0.65;
    if (!this.free(ex, ez)) { ex = px; ez = pz; }
    const { g, flaps } = makeBox();
    g.position.set(px, 7, pz); g.rotation.y = Math.atan2(dx, dz); g.visible = false;
    this.scene.add(g);
    a.x = px; a.z = pz; a.yaw = Math.atan2(ex - px, ez - pz);
    a.rig.group.visible = false; a.shadow.visible = false;
    this.arrive = { a, box: g, flaps, t0: this.t + 0.4, px, pz, ex, ez, meowed: false };
  }
  /** La boîte tombe, s'ouvre, le chat en sort en sautant et se met à marcher. */
  private updateArrive() {
    const r = this.arrive; if (!r) return;
    const t = this.t - r.t0;
    if (t < 0) return;
    const { box, a } = r, ease = (x: number) => x * x * (3 - 2 * x), clamp = (x: number) => Math.min(1, Math.max(0, x));
    box.visible = true;
    const fall = clamp(t / 0.7);
    box.position.y = t < 0.7 ? 7 * (1 - fall * fall) : t < 1.05 ? 0.14 * Math.sin(((t - 0.7) / 0.35) * Math.PI) : 0;
    if (t > 0.7 && t < 1.0) box.rotation.z = Math.sin(((t - 0.7) / 0.3) * Math.PI * 2) * 0.06; else box.rotation.z = 0;
    const open = ease(clamp((t - 1.1) / 0.4)) * 1.95;
    r.flaps[0].rotation.x = open; r.flaps[1].rotation.x = -open; r.flaps[2].rotation.z = open; r.flaps[3].rotation.z = -open;
    // le chat sort
    const v = clamp((t - 1.45) / 0.65);
    if (t >= 1.45) {
      if (!r.meowed) { r.meowed = true; meow(a.pitch); }
      a.rig.group.visible = true; a.shadow.visible = v > 0.6;
      const x = r.px + (r.ex - r.px) * ease(v), z = r.pz + (r.ez - r.pz) * ease(v);
      a.x = x; a.z = z;
      a.rig.group.position.set(x, 0.12 + Math.sin(v * Math.PI) * 0.55 * (1 - v * 0.2) - (1 - v) * 0.02, z);
      a.rig.group.rotation.y = a.yaw; a.rig.group.scale.setScalar(0.45 + 0.55 * Math.min(1, v * 2));
      a.shadow.position.set(x, 0.012, z);
      animateCat(a.rig, this.t, 0, a.phase, a.seed);
    }
    if (t > 2.2) { // c'est fini : la boîte rétrécit, le chat vit sa vie
      const k = clamp((t - 2.2) / 0.5);
      box.scale.setScalar(1 - ease(k));
      if (k >= 1) {
        this.scene.remove(box);
        box.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
        this.arrive = null; a.wait = 0.5; a.act = 'sit'; a.tx = a.x; a.tz = a.z; this.retarget(a, true);
      }
    }
  }

  private zTex: THREE.CanvasTexture | null = null;
  /** Petit « z » qui monte au-dessus d'un chat endormi. */
  private makeZ(): THREE.Sprite {
    if (!this.zTex) {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d')!; g.font = '900 44px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 6; g.strokeStyle = '#ffffff'; g.strokeText('z', 32, 34); g.fillStyle = '#7a8cc8'; g.fillText('z', 32, 34);
      this.zTex = new THREE.CanvasTexture(c); this.zTex.colorSpace = THREE.SRGBColorSpace;
    }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.zTex, transparent: true, depthWrite: false }));
    sp.scale.setScalar(0.2); sp.visible = false; return sp;
  }
  /** Petite pause : le chat s'assoit, regarde autour de lui, se lave, s'étire ou fait la sieste. */
  private idle(a: Agent) {
    const r = Math.random();
    const [act, lo, hi]: [Act, number, number] = r < 0.28 ? ['sit', 3, 6] : r < 0.5 ? ['look', 2.5, 4.5] : r < 0.7 ? ['wash', 3, 5.5] : r < 0.82 ? ['stretch', 2.2, 3.2] : ['sleep', 9, 16];
    a.act = act; a.wait = lo + Math.random() * (hi - lo);
  }

  /** Point au hasard dans l'appartement, hors des meubles. */
  private freePoint(): [number, number] {
    for (let i = 0; i < 20; i++) {
      const w = this.walkable[Math.floor(Math.random() * this.walkable.length)] ?? [2, 2];
      const x = w[0] + 0.5 + (Math.random() - 0.5) * 0.8, z = w[1] + 0.5 + (Math.random() - 0.5) * 0.8;
      if (this.free(x, z)) return [x, z];
    }
    return [2.4, 1.4];
  }
  private retarget(a: Agent, quiet = false) {
    const [x, z] = this.freePoint();
    a.tx = x; a.tz = z;
    if (!quiet) a.wait = 0;
  }
  private inGarden(x: number, z: number) { return this.cells.has(key(Math.floor(x), Math.floor(z))); }
  private blocked(x: number, z: number) { return this.blocks.some((b) => x > b.x0 - 0.14 && x < b.x1 + 0.14 && z > b.z0 - 0.14 && z < b.z1 + 0.14); }
  /** Dans l'appartement, à au moins une demi-largeur de chat des murs et hors des meubles. */
  private free(x: number, z: number) {
    const m = 0.14;
    return this.inGarden(x - m, z) && this.inGarden(x + m, z) && this.inGarden(x, z - m) && this.inGarden(x, z + m) && !this.blocked(x, z);
  }

  private update(dt: number) {
    this.updateArrive();
    const list = [...this.agents.values()];
    for (const a of list) {
      if (this.arrive?.a === a) continue;
      if (a === this.held) { a.walk = Math.max(0, a.walk - dt * 6); continue; }
      if (a.wait > 0) {
        a.wait -= dt; a.walk = Math.max(0, a.walk - dt * 4);
        if (a.faceYaw !== undefined) { let dy = a.faceYaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); a.yaw += dy * Math.min(1, dt * 7); }
      }
      else {
        a.faceYaw = undefined;
        const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
        if (d < 0.1) { this.idle(a); this.retarget(a, true); a.walk = Math.max(0, a.walk - dt * 4); }
        else {
          const speed = 0.42, nx = a.x + (dx / d) * speed * dt, nz = a.z + (dz / d) * speed * dt;
          const ok = (x: number, z: number) => (a.perched ? this.inGarden(x, z) : this.free(x, z));
          if (ok(nx, nz)) { a.x = nx; a.z = nz; } else if (ok(nx, a.z)) a.x = nx; else if (ok(a.x, nz)) a.z = nz; else { this.retarget(a, true); a.wait = 0.4; a.act = 'sit'; }
          let dy = Math.atan2(dx, dz) - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          a.yaw += dy * Math.min(1, dt * 6);
          a.walk = Math.min(1, a.walk + dt * 4); a.phase += dt * speed * 20;
        }
      }
    }
    // les chats ne se traversent pas
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const A = list[i], B = list[j];
      if (this.arrive && (A === this.arrive.a || B === this.arrive.a)) continue;
      const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz);
      if (d < 0.38 && d > 0.001) { const p = ((0.38 - d) / d) * 0.5 * Math.min(1, dt * 8); [[A, -1], [B, 1]].forEach(([c, s]) => { const nx = (c as Agent).x + dx * p * (s as number), nz = (c as Agent).z + dz * p * (s as number); if ((c as Agent).perched ? this.inGarden(nx, nz) : this.free(nx, nz)) { (c as Agent).x = nx; (c as Agent).z = nz; } }); }
    }
    for (const a of list) {
      if (this.arrive?.a === a) continue;
      const age = Math.min(1, (this.t - a.born) / 0.6), k = age >= 1 ? 1 : 1 + 2.2 * Math.pow(age - 1, 3) + 1.6 * Math.pow(age - 1, 2);
      a.lift += ((a === this.held ? 1 : 0) - a.lift) * Math.min(1, dt * 9);       // tenu par la peau du cou : soulevé et agrandi
      const sh = this.surfAt(a.x, a.z);
      if (a.perched && sh === 0 && this.free(a.x, a.z)) a.perched = false;   // redescendu sur le sol
      a.y += ((a.perched ? sh : 0) - a.y) * Math.min(1, dt * 10);
      const y = a.y + a.lift * (0.55 + Math.sin(this.t * 7) * 0.015);
      a.rig.group.position.set(a.x, y, a.z); a.rig.group.rotation.y = a.yaw; a.rig.group.scale.setScalar(Math.max(0.01, k) * (1 + 0.6 * a.lift));
      a.shadow.position.set(a.x, a.y + 0.012, a.z); a.shadow.rotation.z = -a.yaw; a.shadow.scale.set(1.5 * (1 - 0.35 * a.lift), 1 - 0.35 * a.lift, 1);
      const act: Act = a === this.held ? 'held' : a.wait > 0 ? a.act : '';
      animateCat(a.rig, this.t, a.walk, a.phase, a.seed, act, dt);
      // « z » au-dessus d'un chat endormi
      const z = a.rig.pose.sleep > 0.7 && a.lift < 0.1, ph = (this.t * 0.35 + a.seed) % 1;
      a.zz.visible = z; if (z) { a.zz.position.set(a.x + 0.12 * Math.sin(ph * 6), a.y + 0.55 + ph * 0.4, a.z); a.zz.material.opacity = Math.sin(ph * Math.PI); }
    }
  }

  // ---------- interaction ----------
  private ndc(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }
  private ground3(e: PointerEvent): THREE.Vector3 | null {
    const ray = new THREE.Raycaster(); ray.setFromCamera(this.ndc(e), this.camera);
    const p = new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? p : null;
  }
  private pickAgent(e: PointerEvent): Agent | null {
    const ray = new THREE.Raycaster(); ray.setFromCamera(this.ndc(e), this.camera);
    const hit = ray.intersectObjects([...this.agents.values()].map((a) => a.rig.group), true)[0];
    let n: THREE.Object3D | null = hit?.object ?? null;
    while (n && !n.userData.id) n = n.parent;
    return n ? this.agents.get(n.userData.id) ?? null : null;
  }
  private onDown(e: PointerEvent) {
    this.ids.add(e.pointerId);
    this.down = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (this.ids.size > 1) { this.cancelGrab(); return; } // deux doigts : zoom / déplacement de la vue
    if (this.layout) {
      const id = this.pickFurniture(e);
      if (id) {
        const it = this.items.find((p) => p.id === id)!, gp = this.ground3(e);
        this.selId = id; this.buildFOverlay(); this.o.onSelect();
        this.pendF = { id, dx: gp ? gp.x - it.gx * GRID : 0, dz: gp ? gp.z - it.gz * GRID : 0, moved: false };
        this.controls.enabled = false;
        try { this.renderer.domElement.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
      return;
    }
    if (this.expand) return;
    const a = this.pickAgent(e);
    if (a) {
      unlockAudio();
      this.pending = { a, x: e.clientX, y: e.clientY };
      // appui long : le chat est saisi par la peau du cou ; avant, la vue peut encore bouger (toucher bref = pas de saisie)
      clearTimeout(this.holdTimer);
      this.holdTimer = window.setTimeout(() => this.grab(e.pointerId), 380);
    }
  }
  private grab(pointerId: number) {
    const pd = this.pending;
    if (!pd || this.held) return;
    this.held = pd.a; pd.a.walk = 0; pd.a.faceYaw = undefined;
    this.controls.enabled = false;
    try { this.renderer.domElement.setPointerCapture(pointerId); } catch { /* ignore */ }
    meow(pd.a.pitch);
    if (navigator.vibrate) navigator.vibrate(15);
  }
  /** Toucher simple : le chat s'arrête et se tourne vers la caméra. */
  private faceCamera(a: Agent) {
    a.faceYaw = Math.atan2(this.camera.position.x - a.x, this.camera.position.z - a.z);
    a.act = 'sit'; a.wait = Math.max(a.wait, 4);
  }
  private onMove(e: PointerEvent) {
    const pf = this.pendF;
    if (pf) { // déplacement d'un meuble, calé sur la grille de 20 cm
      const it = this.items.find((p) => p.id === pf.id), gp = this.ground3(e);
      if (!it || !gp) return;
      const t: Placed = { ...it, gx: Math.round((gp.x - pf.dx) / GRID), gz: Math.round((gp.z - pf.dz) / GRID) };
      if ((t.gx !== it.gx || t.gz !== it.gz) && this.valid(t)) {
        it.gx = t.gx; it.gz = t.gz; pf.moved = true;
        const g = this.fMap.get(it.id); if (g) g.position.set(it.gx * GRID, 0, it.gz * GRID);
        this.updateBlocks(); this.buildFOverlay();
      }
      return;
    }
    const pd = this.pending;
    if (!pd) return;
    if (!this.held) { if (Math.hypot(e.clientX - pd.x, e.clientY - pd.y) > 10) { clearTimeout(this.holdTimer); this.pending = null; } return; }
    const p = this.ground3(e);
    if (p && this.inGarden(p.x - 0.14, p.z) && this.inGarden(p.x + 0.14, p.z) && this.inGarden(p.x, p.z - 0.14) && this.inGarden(p.x, p.z + 0.14)) { this.held.x = p.x; this.held.z = p.z; }
  }
  private cancelGrab() {
    clearTimeout(this.holdTimer);
    if (this.held) { this.drop(this.held); }
    this.pending = null; this.controls.enabled = true;
  }
  private drop(a: Agent) {
    this.held = null; a.act = 'sit';
    if (this.surfAt(a.x, a.z) > 0) { a.perched = true; a.wait = 6 + Math.random() * 6; }       // posé sur un meuble : il y reste un moment
    else if (!this.free(a.x, a.z)) { const [x, z] = this.freePoint(); a.x = x; a.z = z; a.wait = 1.2; } // sur un meuble sans surface : il se retrouve à côté
    else a.wait = 1.2;
    a.tx = a.x; a.tz = a.z; this.retarget(a, true);
  }
  private onUp(e: PointerEvent, cancelled = false) {
    this.ids.delete(e.pointerId);
    if (this.pendF) { const moved = this.pendF.moved; this.pendF = null; this.controls.enabled = true; if (moved) { this.ejectCats(); this.emitFurn(); } return; }
    const pd = this.pending, d = this.down; this.down = null;
    if (this.layout && !pd && d && !cancelled && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8 && this.selId) { this.selId = null; this.buildFOverlay(); this.o.onSelect(); return; } // toucher le sol : désélectionner
    if (pd) {
      clearTimeout(this.holdTimer);
      const wasHeld = !!this.held;
      if (this.held) this.drop(this.held);
      this.pending = null; this.controls.enabled = true;
      if (!wasHeld && !cancelled) {
        const now = performance.now(), lt = this.lastTap;
        if (lt && lt.id === pd.a.id && now - lt.t < 400) { this.lastTap = null; this.o.onCat(pd.a.id); } // double toucher : la fiche
        else { this.lastTap = { id: pd.a.id, t: now }; this.faceCamera(pd.a); }                         // toucher : il se tourne vers toi
      }
      return;
    }
    if (cancelled || !this.expand || !d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || performance.now() - d.t > 450) return;
    const p = this.ground3(e);
    if (!p) return;
    const k = key(Math.floor(p.x), Math.floor(p.z));
    if (this.selected.has(k)) { this.selected.delete(k); this.prune(); }
    else if (this.candidates().has(k)) this.selected.add(k);
    else return;
    this.buildOverlay(); this.o.onSelect();
  }

  private resize() {
    const w = this.o.container.clientWidth, h = this.o.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (!this.sized) { this.sized = true; this.refit(true); } else this.refit(false);
  }
  private loop() {
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now; this.t += dt;
    this.update(dt);
    this.candMat.opacity = 0.5 + 0.18 * Math.sin(this.t * 3.2);
    const pu = 0.5 + 0.5 * Math.sin(this.t * 4);
    this.haloMat.opacity = 0.65 + 0.3 * pu;
    this.glowMeshes.forEach((m) => { (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.28 + 0.22 * pu; });
    this.controls.update();
    // déplacement limité à la pièce : on va jusqu'aux bords gauche/droite, sans voir sous le sol du bas ni au-dessus du mur du fond
    const t = this.controls.target;
    if (!this.expand) {
      const r = this.panRange(this.camera.position.distanceTo(t));
      const nx = Math.min(r.x1, Math.max(r.x0, t.x)), nz = Math.min(r.z1, Math.max(r.z0, t.z));
      const dx = nx - t.x, dz = nz - t.z;
      if (dx || dz || t.y) { t.x += dx; t.z += dz; this.camera.position.x += dx; this.camera.position.z += dz; this.camera.position.y -= t.y; t.y = 0; }
    }
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  }
  dispose() {
    cancelAnimationFrame(this.raf); this.ro.disconnect(); this.controls.dispose();
    this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove();
  }
}
