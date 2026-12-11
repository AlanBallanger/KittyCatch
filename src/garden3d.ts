import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildCat, animateCat, type CatRig } from './cat3d';
import { meow, unlockAudio } from './meow';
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
const mat = (c: string) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 1 });

interface Agent {
  id: string; rig: CatRig; x: number; z: number; yaw: number; tx: number; tz: number;
  wait: number; walk: number; phase: number; seed: number; born: number; shadow: THREE.Mesh; sig: string; pitch: number;
}
export interface GardenOpts {
  container: HTMLElement; cats: Cat[]; extra: string[];
  onCat: (id: string) => void; onSelect: () => void;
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
  private selected = new Set<string>();
  private expand = false;
  private raf = 0;
  private last = performance.now();
  private t = 0;
  private ro: ResizeObserver;
  private down: { x: number; y: number; t: number } | null = null;
  private readonly az = Math.PI / 4;
  private readonly polar = 1.0;
  private sized = false;
  private ids = new Set<number>();
  private pending: { a: Agent; x: number; y: number } | null = null;
  private held: Agent | null = null;
  private candMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.3, depthWrite: false });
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

    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 120);
    this.scene.add(new THREE.HemisphereLight(0xe4f2ff, 0x9fb27a, 1.9));
    const sun = new THREE.DirectionalLight(0xfff1d8, 2.3); sun.position.set(6, 12, 4); this.scene.add(sun);
    this.scene.add(this.ground, this.decor, this.overlay);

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
    cam.position.set(cx + d * sp * Math.cos(this.az), d * Math.cos(this.polar), cz + d * sp * Math.sin(this.az));
    cam.lookAt(cx, 0, cz); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  }
  /** Distance où le jardin remplit l'écran en largeur (un peu de vide autour), sans déborder en hauteur. */
  private fitDistance(): number {
    const b = this.bounds(), t = new THREE.PerspectiveCamera(this.camera.fov, this.camera.aspect, 0.1, 300);
    const corners = [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    const ext = (d: number) => {
      this.place(t, b.cx, b.cz, d);
      let mx = 0, my = 0;
      corners.forEach((c) => { const p = c.clone().project(t); mx = Math.max(mx, Math.abs(p.x)); my = Math.max(my, Math.abs(p.y)); });
      return [mx, my];
    };
    const solve = (axis: 0 | 1, lim: number) => { let lo = 2, hi = 200; for (let i = 0; i < 28; i++) { const m = (lo + hi) / 2; if (ext(m)[axis] > lim) lo = m; else hi = m; } return hi; };
    return Math.max(solve(0, 0.94), solve(1, 1.08));
  }
  /** reset : on recentre et on remet le zoom au maximum de recul ; sinon on met juste à jour la limite. */
  private refit(reset: boolean) {
    const d = this.fitDistance(), b = this.bounds();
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
    const grass = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.12, 1), new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 1 }), n);
    const soil = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.5, 1), mat('#a98562'), n);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    cells.forEach(([x, z], i) => {
      m4.makeTranslation(x + 0.5, -0.06, z + 0.5); grass.setMatrixAt(i, m4);
      m4.makeTranslation(x + 0.5, -0.37, z + 0.5); soil.setMatrixAt(i, m4);
      // dalles quasi uniformes : variation de teinte minuscule
      col.set('#9bd176').offsetHSL(0, 0, (hash(x, z, 1) - 0.5) * 0.016); grass.setColorAt(i, col);
    });
    this.ground.add(grass, soil);

    this.walkable = [];
    cells.forEach(([x, z]) => {
      const r = hash(x, z, 2), edge = DIRS.some(([dx, dz]) => !this.cells.has(key(x + dx, z + dz)));
      const ox = (hash(x, z, 3) - 0.5) * 0.5, oz = (hash(x, z, 4) - 0.5) * 0.5;
      const px = x + 0.5 + ox, pz = z + 0.5 + oz;
      let blocked = false;
      let obj: THREE.Object3D | null = null;
      if (r < 0.045 && edge) { obj = this.tree(hash(x, z, 5)); blocked = true; }
      else if (r < 0.1 && edge) { obj = this.bush(); blocked = true; }
      else if (r > 0.9) obj = this.flowers(x, z);
      else if (r > 0.86) { obj = this.rock(); blocked = true; }
      if (obj) { obj.position.set(px, 0, pz); this.decor.add(obj); }
      if (!blocked) this.walkable.push([x, z]);
    });
    if (!first) this.agents.forEach((a) => this.retarget(a));
  }

  private tree(s: number) {
    const g = new THREE.Group(), k = 0.9 + s * 0.5;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.6, 5), mat('#9a6c47')); trunk.position.y = 0.3;
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.9, 6), mat('#62ad66')); c1.position.y = 0.95;
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.75, 6), mat('#6dba6f')); c2.position.y = 1.4;
    g.add(trunk, c1, c2); g.scale.setScalar(k); return g;
  }
  private bush() { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), mat('#77bf6c')); m.scale.set(1.1, 0.75, 1.1); m.position.y = 0.2; const g = new THREE.Group(); g.add(m); return g; }
  private rock() { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), mat('#b8bcc4')); m.scale.set(1.1, 0.7, 0.9); m.position.y = 0.12; const g = new THREE.Group(); g.add(m); return g; }
  private flowers(x: number, z: number) {
    const g = new THREE.Group(), cols = ['#ff93ab', '#ffd966', '#ffffff', '#c9a2ff'];
    for (let i = 0; i < 4; i++) {
      const dx = (hash(x, z, 10 + i) - 0.5) * 0.5, dz = (hash(x, z, 20 + i) - 0.5) * 0.5;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.14, 3), mat('#5aa05a')); st.position.set(dx, 0.07, dz);
      const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), mat(cols[Math.floor(hash(x, z, 30 + i) * 4)])); fl.position.set(dx, 0.16, dz);
      g.add(st, fl);
    }
    return g;
  }

  // ---------- mode agrandir ----------
  setExpand(on: boolean) { this.expand = on; if (!on) this.selected.clear(); this.buildOverlay(); this.o.onSelect(); }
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
    this.agents.forEach((a, id) => { if (!ids.has(id)) { this.scene.remove(a.rig.group, a.shadow); this.agents.delete(id); } });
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
      const w = this.walkable[Math.floor(Math.random() * this.walkable.length)] ?? [2, 2];
      const a: Agent = { id: c.id, rig, x: w[0] + 0.5 + (Math.random() - 0.5) * 0.6, z: w[1] + 0.5 + (Math.random() - 0.5) * 0.6, yaw: Math.random() * 6.28, tx: 0, tz: 0, wait: Math.random() * 2, walk: 0, phase: Math.random() * 6, seed: Math.random() * 20, born: first ? -9 : this.t, shadow, sig, pitch };
      this.retarget(a, true);
      this.scene.add(rig.group, shadow); this.agents.set(c.id, a);
    });
  }
  private retarget(a: Agent, quiet = false) {
    const w = this.walkable[Math.floor(Math.random() * this.walkable.length)];
    if (!w) return;
    a.tx = w[0] + 0.5 + (Math.random() - 0.5) * 0.6; a.tz = w[1] + 0.5 + (Math.random() - 0.5) * 0.6;
    if (!quiet) a.wait = 0;
  }
  private inGarden(x: number, z: number) { return this.cells.has(key(Math.floor(x), Math.floor(z))); }

  private update(dt: number) {
    const list = [...this.agents.values()];
    for (const a of list) {
      if (a === this.held) { a.walk = Math.max(0, a.walk - dt * 6); continue; }
      if (a.wait > 0) { a.wait -= dt; a.walk = Math.max(0, a.walk - dt * 4); }
      else {
        const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
        if (d < 0.1) { a.wait = 1.5 + Math.random() * 5; this.retarget(a, true); a.walk = Math.max(0, a.walk - dt * 4); }
        else {
          const speed = 0.42, nx = a.x + (dx / d) * speed * dt, nz = a.z + (dz / d) * speed * dt;
          if (this.inGarden(nx, nz)) { a.x = nx; a.z = nz; } else { this.retarget(a, true); a.wait = 0.4; }
          let dy = Math.atan2(dx, dz) - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          a.yaw += dy * Math.min(1, dt * 6);
          a.walk = Math.min(1, a.walk + dt * 4); a.phase += dt * speed * 20;
        }
      }
    }
    // les chats ne se traversent pas
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const A = list[i], B = list[j], dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz);
      if (d < 0.38 && d > 0.001) { const p = ((0.38 - d) / d) * 0.5 * Math.min(1, dt * 8); [[A, -1], [B, 1]].forEach(([c, s]) => { const nx = (c as Agent).x + dx * p * (s as number), nz = (c as Agent).z + dz * p * (s as number); if (this.inGarden(nx, nz)) { (c as Agent).x = nx; (c as Agent).z = nz; } }); }
    }
    for (const a of list) {
      const age = Math.min(1, (this.t - a.born) / 0.6), k = age >= 1 ? 1 : 1 + 2.2 * Math.pow(age - 1, 3) + 1.6 * Math.pow(age - 1, 2);
      a.rig.group.position.set(a.x, a === this.held ? 0.16 + Math.sin(this.t * 9) * 0.01 : 0, a.z); a.rig.group.rotation.y = a.yaw; a.rig.group.scale.setScalar(Math.max(0.01, k));
      a.shadow.position.set(a.x, 0.012, a.z); a.shadow.rotation.z = -a.yaw;
      animateCat(a.rig, this.t, a.walk, a.phase, a.seed);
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
    if (this.expand) return;
    const a = this.pickAgent(e);
    if (a) {
      unlockAudio();
      this.pending = { a, x: e.clientX, y: e.clientY };
      this.controls.enabled = false; // le doigt sur un chat saisit le chat, il ne déplace pas la vue
      try { this.renderer.domElement.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    }
  }
  private onMove(e: PointerEvent) {
    const pd = this.pending;
    if (!pd) return;
    if (!this.held) {
      if (Math.hypot(e.clientX - pd.x, e.clientY - pd.y) < 8) return;
      this.held = pd.a; pd.a.walk = 0;
      meow(pd.a.pitch);
    }
    const p = this.ground3(e);
    if (p && this.inGarden(p.x, p.z)) { this.held.x = p.x; this.held.z = p.z; }
  }
  private cancelGrab() {
    if (this.held) { this.drop(this.held); }
    this.pending = null; this.controls.enabled = true;
  }
  private drop(a: Agent) {
    this.held = null; a.wait = 1.2; a.tx = a.x; a.tz = a.z; this.retarget(a, true);
  }
  private onUp(e: PointerEvent, cancelled = false) {
    this.ids.delete(e.pointerId);
    const pd = this.pending, d = this.down; this.down = null;
    if (pd) {
      const wasDrag = !!this.held;
      if (this.held) this.drop(this.held);
      this.pending = null; this.controls.enabled = true;
      if (!wasDrag && !cancelled) this.o.onCat(pd.a.id); // simple toucher : ouvre la fiche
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
    this.candMat.opacity = 0.26 + 0.14 * Math.sin(this.t * 3.2);
    this.controls.update();
    // plus on est dézoomé, moins on peut déplacer la vue ; au zoom minimum le jardin reste centré
    const bb = this.bounds(), t = this.controls.target;
    const dist = this.camera.position.distanceTo(t), span = Math.max(0.001, this.controls.maxDistance - this.controls.minDistance);
    const f = Math.min(1, Math.max(0, (this.controls.maxDistance - dist) / span));
    const hx = ((bb.x1 - bb.x0) / 2 + 1) * f, hz = ((bb.z1 - bb.z0) / 2 + 1) * f;
    const nx = bb.cx + Math.min(hx, Math.max(-hx, t.x - bb.cx)), nz = bb.cz + Math.min(hz, Math.max(-hz, t.z - bb.cz));
    const dx = nx - t.x, dz = nz - t.z;
    if (dx || dz || t.y) { t.x += dx; t.z += dz; this.camera.position.x += dx; this.camera.position.z += dz; this.camera.position.y -= t.y; t.y = 0; }
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  }
  dispose() {
    cancelAnimationFrame(this.raf); this.ro.disconnect(); this.controls.dispose();
    this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove();
  }
}
