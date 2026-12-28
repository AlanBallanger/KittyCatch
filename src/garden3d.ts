import * as THREE from 'three';
import { look } from './style3d';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildCat, animateCat, dangleCat, newDangle, type CatRig, type Act, type Dangle } from './cat3d';
import { meow, sfx, unlockAudio } from './meow';
import { ambience, clockText, isNight } from './daycycle';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GRID, LINE, buildFurniture, setFridge, setFridgeDoor, snack, footprint, SURF, type Placed, type Kind } from './furniture';
import type { Cat } from './store';
import { LOW, SEEK } from './needs';
import { BASE_SIZE, LIM, key, parse, edge, edgeCells, doorZone, SIDES, PAINTS, type House, type RoomId } from './rooms';

export { BASE_SIZE, key };
/** Petit cadeau laissé par terre par un chat. */
export interface Gift { id: string; k: 'pelote' | 'plume' | 'souris' | 'tresor'; x: number; z: number }

/** Modèles des cadeaux (petits, posés au sol). */
function giftModel(k: Gift['k']): THREE.Group {
  const g = new THREE.Group(), M = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
  if (k === 'pelote') {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), M('#e07a9a')); b.position.y = 0.075; g.add(b);
    for (const r of [0, 1.1, 2.2]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.007, 6, 24), M('#f5a8c0')); t.position.y = 0.075; t.rotation.set(r, r * 0.7, 0); g.add(t); }
    const fil = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.006, 6, 20, Math.PI * 0.8), M('#e07a9a')); fil.rotation.x = Math.PI / 2; fil.position.set(0.08, 0.006, 0.02); g.add(fil);
  } else if (k === 'plume') {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), M('#8fc3e8')); f.scale.set(0.45, 0.12, 1.7); f.position.y = 0.012; f.rotation.y = 0.6; g.add(f);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.2, 5), M('#f4f0e8')); c.rotation.set(Math.PI / 2, 0, 0.6); c.position.y = 0.02; g.add(c);
  } else if (k === 'souris') {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), M('#a9a2b5')); b.scale.set(0.8, 0.7, 1.2); b.position.y = 0.045; g.add(b);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), M('#f19ab0')); e.position.set(s * 0.03, 0.085, 0.045); e.scale.z = 0.4; g.add(e); }
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.005, 5, 16, Math.PI), M('#f19ab0')); t.rotation.x = Math.PI / 2; t.position.set(0.05, 0.01, -0.08); g.add(t);
  } else {
    [[0, 0], [0.05, 0.03], [-0.04, 0.035]].forEach(([x, z], i) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.018, 16), M('#ffc83d')); c.position.set(x, 0.01 + i * 0.018, z); g.add(c); });
  }
  return g;
}
let glowTex: THREE.CanvasTexture | null = null, starTex: THREE.CanvasTexture | null = null;
/** Halo doré au sol et petite étoile scintillante, autour des cadeaux. */
function giftTextures() {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(255,214,110,.85)'); gr.addColorStop(0.45, 'rgba(255,196,80,.35)'); gr.addColorStop(1, 'rgba(255,190,70,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  }
  if (!starTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
    g.translate(32, 32); g.fillStyle = '#fff6c8'; g.shadowColor = '#ffcf4a'; g.shadowBlur = 10; g.beginPath();
    for (let i = 0; i < 8; i++) { const r = i % 2 ? 6 : 24, a = (i / 8) * Math.PI * 2; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); }
    g.closePath(); g.fill(); starTex = new THREE.CanvasTexture(c); starTex.colorSpace = THREE.SRGBColorSpace;
  }
  return { glow: glowTex, star: starTex };
}
/** Texture de la petite pièce qui flotte au-dessus d'un chat (même dessin que l'icône de pièce). */
function coinTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(48, 48, 46, 0, 7); g.fill();
  g.fillStyle = '#ffc83d'; g.strokeStyle = '#e09a1a'; g.lineWidth = 6; g.beginPath(); g.arc(48, 48, 36, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#d98a12'; g.beginPath(); g.ellipse(48, 58, 13, 11, 0, 0, 7); g.fill();
  for (const [x, y, r] of [[32, 43, 5.5], [41.5, 33.5, 5.8], [54.5, 33.5, 5.8], [64, 43, 5.5]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** Identifiant d'un bord entre deux cases voisines (sans ordre). */
/** Hauteur (m) du plan sur lequel le doigt fait glisser un chat tenu (celle du chat soulevé). */
const HOLD_Y = 1.1;      // hauteur de la nuque d'un chat tenu
const HOLD_GROW = 0.3;    // il grossit un peu quand on le tient
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Prix de la (extra+1)-ième case ajoutée : 20 pièces pour les 10 premières, puis +10 pièces tous les 10 m² (30, 40, 50…). */
export const cellCost = (extra: number) => 20 + 10 * Math.floor(extra / 10);
export const totalCost = (extra: number, n: number) => { let s = 0; for (let i = 0; i < n; i++) s += cellCost(extra + i); return s; };

let parquet: THREE.CanvasTexture | null = null;
/** Parquet : larges lames aux bouts arrondis, tons de bois chauds. */
function parquetTexture(): THREE.CanvasTexture {
  if (parquet) return parquet;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!, rows = 4, ph = S / rows, cols = ['#e9b47b', '#e2a96f', '#ecbc84', '#e5ae74'];
  g.fillStyle = '#cf9a66'; g.fillRect(0, 0, S, S);
  for (let row = 0; row < rows; row++) {
    const cut = [40, 168, 104, 224][row];   // une longue lame par rangée, raccord parfait d'une case à l'autre
    for (let x = cut - S; x < S; x += S) {
      g.fillStyle = cols[row]; g.beginPath(); g.roundRect(x + 1, row * ph + 1, S - 2, ph - 2, 8); g.fill();
      g.strokeStyle = 'rgba(150,90,45,.18)'; g.lineWidth = 2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x + 40, row * ph + ph * 0.62); g.quadraticCurveTo(x + 110, row * ph + ph * 0.42, x + 190, row * ph + ph * 0.56); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return (parquet = t);
}
const texCache = new Map<string, THREE.CanvasTexture>();
const canvasTex = (id: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  let t = texCache.get(id); if (t) return t;
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(id, t); return t;
};
/** Cuisine : carrelage en damier de 25 cm, crème et menthe. */
const kitchenFloor = () => canvasTex('kfloor', 256, 256, (g) => {
  const n = 4, s = 256 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = (i + j) % 2 ? '#a9d3cc' : '#f6f0e4'; g.fillRect(i * s, j * s, s, s); }
  g.strokeStyle = 'rgba(120,110,95,.28)'; g.lineWidth = 2;
  for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, 256); g.moveTo(0, i * s); g.lineTo(256, i * s); g.stroke(); }
});
/** Chambre : moquette douce, rose poudré moucheté. */
const bedroomFloor = () => canvasTex('bfloor', 256, 256, (g) => {
  g.fillStyle = '#e9cdd8'; g.fillRect(0, 0, 256, 256);
  const r = (i: number) => { const x = Math.sin(i * 91.7 + 17.3) * 43758.5453; return x - Math.floor(x); };
  for (let i = 0; i < 1400; i++) { g.fillStyle = r(i * 3) < 0.5 ? 'rgba(255,255,255,.22)' : 'rgba(170,110,140,.14)'; g.fillRect(r(i) * 256, r(i * 7 + 1) * 256, 2 + r(i * 5) * 3, 2 + r(i * 11) * 3); }
});
/** Cuisine : faïence blanche à mi-hauteur. */
const kitchenTiles = () => canvasTex('ktiles', 128, 140, (g) => {
  g.fillStyle = '#eaf5f3'; g.fillRect(0, 0, 128, 140);
  g.strokeStyle = 'rgba(110,150,150,.35)'; g.lineWidth = 2;
  for (let x = 0; x <= 128; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 140); g.stroke(); }
  for (let y = 140; y >= 0; y -= 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
});
/** Papier peint à petites fleurs ; il prend la couleur de la peinture choisie. */
const wallpaper = () => {
  const t = canvasTex('paper', 256, 256, (g) => {
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, 256, 256);
    for (const [x, y] of [[64, 64], [192, 192]]) {
      g.fillStyle = '#ffffff'; for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; g.beginPath(); g.arc(x + Math.cos(a) * 15, y + Math.sin(a) * 15, 12, 0, 7); g.fill(); }
      g.fillStyle = '#ffe28a'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 3); return t;
};
/** Lambris : lames verticales sous la moulure. */
const boards = () => canvasTex('boards', 128, 128, (g) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#dcd3c6'; for (let x = 0; x < 128; x += 32) g.fillRect(x, 0, 3, 128);
});
/** Pelouse à petits motifs en triangle. */
const lawnTexture = () => {
  const t = canvasTex('lawn', 256, 256, (g) => {
    g.fillStyle = '#93d474'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#89cc6b';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const px = x * 32 + (y % 2) * 16, py = y * 32; g.beginPath(); g.moveTo(px + 6, py + 24); g.lineTo(px + 16, py + 7); g.lineTo(px + 26, py + 24); g.closePath(); g.fill(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40); return t;
};
const floorTexture = (f: string) => (f === 'carrelage' ? kitchenFloor() : f === 'moquette' ? bedroomFloor() : parquetTexture());
/** Le « clic » que le navigateur envoie juste après un toucher tomberait sur le fond de la fenêtre qui vient de s'ouvrir
 *  et la refermerait aussitôt (sauf si le doigt était sous la fenêtre) : on l'avale. */
function swallowClick() {
  const stop = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); off(); };
  const off = () => { window.removeEventListener('click', stop, true); clearTimeout(tm); };
  window.addEventListener('click', stop, true);
  const tm = setTimeout(off, 450);
}
export type BuildTool = 'wall' | 'door' | 'floor' | 'paint';
/** Le moteur 3D du salon est créé une seule fois : ses programmes graphiques ne sont préparés qu'à la première visite. */
let shared: THREE.WebGLRenderer | null = null;
function salonRenderer() {
  if (shared && !shared.getContext().isContextLost()) return shared;
  shared = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  shared.debug.checkShaderErrors = false;   // la vérification bloque l'affichage pendant la préparation
  return shared;
}
type UseKind = 'frigo' | 'radio' | 'maison';
const isUsable = (k: Kind): k is UseKind => k === 'frigo' || k === 'radio' || k === 'maison';
const USE_COLOR: Record<UseKind, string> = { frigo: '#4f9fb4', radio: '#8f74cf', maison: '#f27d55' };

interface Agent {
  id: string; rig: CatRig; x: number; z: number; yaw: number; tx: number; tz: number;
  wait: number; walk: number; phase: number; seed: number; born: number; shadow: THREE.Mesh; sig: string; pitch: number;
  act: Act; lift: number; zz: THREE.Sprite; faceYaw?: number; y: number; perched: boolean;
  /** étapes avant d'atteindre la cible (portes à franchir pour changer de pièce) */
  path: [number, number][];
  /** anti-blocage : meilleure distance à l'étape en cours, temps sans progrès, côté de contournement préféré */
  best: number; stuck: number; side: number;
  /** pas de repas avant cet instant (frigo inaccessible ou occupé) */
  noNeedUntil?: number;
  /** va manger (f) ou boire (w) : le frigo visé, et vers où il regarde */
  need?: 'f' | 'w'; eatAt?: [number, number]; fridge?: string;
  /** en train d'ouvrir le frigo (temps écoulé), puis le bol qu'il en a sorti */
  fetch?: { t: number; k: 'f' | 'w' }; snack?: THREE.Group;
}
export interface GardenOpts {
  container: HTMLElement; cats: Cat[]; house: House; arriving?: string; furniture: Placed[]; onFurniture: (l: Placed[]) => void;
  onCat: (id: string) => void; onSelect: () => void; home?: string;
  /** meubles qui n'ont plus de place après un changement de pièce : rendus au stock */
  onRemoved?: (k: Kind[]) => void;
  /** gestes du joueur, pour les quêtes du jour */
  onEvent?: (t: 'pet' | 'sleep' | 'grab' | 'perch' | 'drop' | 'move', arg?: string) => void;
  /** la pièce au centre de l'écran a changé (on a fait glisser la vue) */
  onRoom?: (r: RoomId) => void;
  /** pièces gagnées par un chat touchées (ramassées), et cadeau ramassé ; x, y : position à l'écran */
  onCoins?: (catId: string, x: number, y: number) => void;
  onGift?: (id: string, x: number, y: number) => void;
  /** réduction refusée : il n'y a plus de place pour les chats */
  onLimit?: () => void;
  /** un chat s'est servi à manger (f) ou à boire (w) dans le frigo */
  onEat?: (catId: string, k: 'f' | 'w') => void;
  /** toucher le frigo (hors mode Agencer) */
  onFridge?: () => void;
  /** toucher une radio : la pièce où elle se trouve */
  onRadio?: (radioId: string) => void;
  /** Construire : un outil appliqué à une case (sol), un bord (mur, porte, gomme) ou un côté de mur (peinture) ; true si appliqué */
  onBuild?: (tool: BuildTool, k: string, del: boolean, gesture: number) => boolean;
  /** toucher la maison à chats */
  onVault?: () => void;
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

/** Enseigne (nom du salon) et horloge : largeurs, écart, hauteur du centre (au-dessus de la fenêtre, qui monte à 2,17 m ; mur de 2,6 m). */
const SIGN_W = 0.96, CLOCK_W = 0.54, GAP_SC = 0.08, PLAQUE_Y = 2.4;
/** Haut de l'écran (coordonnées normalisées) que le haut du mur du fond ne doit jamais dépasser : 1 = pile au bord, aucun vide visible (l'en-tête est transparent). */
const FIT_TOP = 1.002;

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
  private roomOf = new Map<string, RoomId>();
  private doors: ReturnType<typeof doorZone>[] = [];
  private doorEdges = new Set<string>();
  private walls = new Set<string>();
  private floorOf = new Map<string, string>();
  private paint: Record<string, string> = {};
  /** passages entre pièces : [pièce, pièce, porte] */
  private links: [RoomId, RoomId, ReturnType<typeof doorZone>][] = [];
  /** pièce principale : la plus grande */
  private home: RoomId = '';
  private walkable: [number, number][] = [];
  private blocks: { x0: number; x1: number; z0: number; z1: number }[] = [];
  private selected = new Set<string>();
  /** cases achetées (retirables), et cases choisies pour être retirées */
  private bought = new Set<string>();
  private removing = new Set<string>();
  private removeLimit = 0;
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
  private arrive: { a: Agent; box: THREE.Group; flaps: THREE.Group[]; t0: number; px: number; pz: number; ex: number; ez: number; meowed: boolean; placed: boolean } | null = null;
  private ids = new Set<number>();
  private pending: { a: Agent; x: number; y: number } | null = null;
  private holdTimer = 0;
  private editTap: { x: number; y: number; start: () => void } | null = null;
  private lastTap: { id: string; t: number } | null = null;
  private held: Agent | null = null;
  /** chat tenu (ou qu'on vient de lâcher) : point sous le doigt, vitesse et balancier */
  private hang: { a: Agent; p: THREE.Vector3; prev: THREE.Vector3; vel: THREE.Vector3; th: number; om: number; ph: number; op: number; d: Dangle } | null = null;
  /** écart entre le doigt et le chat au moment de la prise : conservé pendant tout le déplacement */

  private frame = 0;
  private off = new AbortController();
  private surfs: { x0: number; x1: number; z0: number; z1: number; h: number }[] = [];
  private candMat = new THREE.MeshBasicMaterial({ color: '#4fb6f0', transparent: true, opacity: 0.5, depthWrite: false });
  private remCandMat = new THREE.MeshBasicMaterial({ color: '#ff4d3d', transparent: true, opacity: 0.55, depthWrite: false });
  private remMat = new THREE.MeshBasicMaterial({ color: '#d9382c', transparent: true, opacity: 0.8, depthWrite: false });
  private selMat = new THREE.MeshBasicMaterial({ color: '#6fdc9a', transparent: true, opacity: 0.75, depthWrite: false });
  private shadowMat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.2, depthWrite: false });
  private shadowGeo = new THREE.CircleGeometry(0.2, 14);

  constructor(o: GardenOpts) {
    this.o = o;
    const w = o.container.clientWidth || 360, h = o.container.clientHeight || 420;
    this.renderer = salonRenderer();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
    o.container.prepend(this.renderer.domElement);
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false;

    this.camera = new THREE.PerspectiveCamera(55, w / h, 0.05, 160);
    this.hemi = new THREE.HemisphereLight(0xe4f2ff, 0x9fb27a, 1.9); this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xfff1d8, 2.3); sun.position.set(6, 12, 4); this.scene.add(sun, sun.target); this.sun = sun;
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 4; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    this.scene.add(this.ground, this.decor, this.overlay, this.furn, this.fOverlay);
    this.items = o.furniture.map((p) => ({ ...p }));

    this.setHouse(o.house, undefined, true);
    if (this.items.some((p) => p.k === 'frigo' && !this.valid(p))) this.fixFurniture();   // le frigo qui a remplacé les gamelles est plus gros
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
    const signal = this.off.signal;
    el.addEventListener('pointerdown', (e) => this.onDown(e), { capture: true, signal });
    el.addEventListener('pointermove', (e) => this.onMove(e), { signal });
    el.addEventListener('pointerup', (e) => this.onUp(e), { signal });
    el.addEventListener('pointercancel', (e) => this.onUp(e, true), { signal });
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(o.container);
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  // ---------- cases ----------
  /** Rectangle englobant de toute la maison, ou d'une seule pièce. */
  private bounds(room?: RoomId): { x0: number; x1: number; z0: number; z1: number; cx: number; cz: number } {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    this.cells.forEach((k) => { if (room && this.roomOf.get(k) !== room) return; const [x, z] = parse(k); x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z0 = Math.min(z0, z); z1 = Math.max(z1, z + 1); });
    if (x0 > x1) return this.bounds();
    return { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
  }
  private place(cam: THREE.PerspectiveCamera, cx: number, cz: number, d: number) {
    const sp = Math.sin(this.polar);
    cam.position.set(cx + d * sp * Math.sin(this.az), d * Math.cos(this.polar), cz + d * sp * Math.cos(this.az));
    cam.lookAt(cx, 0, cz); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  }
  /** Recul maximal : on voit le bas du sol (bord avant) et le haut du mur du fond, pas plus. La largeur peut déborder (on se déplace). */
  private roomFit(): number {
    const b = this.bounds(), t = new THREE.PerspectiveCamera(this.camera.fov, this.camera.aspect, 0.05, 160);
    const front = [[b.x0, 0, b.z1], [b.x1, 0, b.z1]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const top = [[b.x0, 2.6, b.z0], [b.x1, 2.6, b.z0]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    let last = 3; const fb = this.fitBot();
    for (let d = 3; d < 90; d += 0.1) {
      this.place(t, b.cx, b.cz, d);
      // tant que le bord avant est derrière la caméra (pièce très profonde), la projection n'a pas de sens : on recule encore
      if (front.some((p) => p.clone().applyMatrix4(t.matrixWorldInverse).z > -0.05)) { last = d; continue; }
      // vue posée sur le bord avant (sol pile sous la barre du bas) : le haut du mur doit encore dépasser le haut de l'écran
      // cible entre « caméra juste au-dessus du bord avant » (bord tout en bas) et « bord avant au centre » : le bord monte quand la cible avance
      let lo = b.z1 - d * Math.sin(this.polar) + 0.05, hi = b.z1;
      for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; this.place(t, b.cx, m, d); if (Math.max(...front.map((p) => p.clone().project(t).y)) <= fb) lo = m; else hi = m; }
      this.place(t, b.cx, lo, d);
      if (front.some((p) => p.clone().applyMatrix4(t.matrixWorldInverse).z > -0.05)) { last = d; continue; }
      if (Math.min(...top.map((p) => p.clone().project(t).y)) < FIT_TOP) return last;   // plus loin, on verrait du vide au-dessus du mur
      last = d;
    }
    return 90;
  }
  private tcam: THREE.PerspectiveCamera | null = null;
  /** Bas utile de l'écran (coordonnées normalisées) : le bord avant du sol passe sous la barre d'onglets (coins arrondis compris), jamais au-dessus. */
  private fitBot() {
    const cr = this.o.container.getBoundingClientRect(), tb = document.querySelector('.tabs')?.getBoundingClientRect();
    if (!tb || !cr.height || tb.top >= cr.bottom) return -1.002;
    const y = Math.min(cr.bottom, tb.top + 24) - cr.top;   // 24 px : sous l'arrondi des coins de la barre
    return 1 - 2 * y / cr.height;
  }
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
    const W = Math.max(b.x1 - b.x0, b.z1 - b.z0) + 8, fb = this.fitBot();
    // bord droit de la pièce ≥ bord droit de l'écran  ⇒  cible.x ≤ x1max
    const x1 = maxOk(b.cx - W, b.cx + W, (s) => ndc(s, b.cz, R, 'x', Math.max, -9) >= 1);
    // bord gauche ≤ bord gauche de l'écran  ⇒  cible.x ≥ x0min  (on teste l'opposé)
    const x0 = b.cx + W - maxOk(0, 2 * W, (s) => ndc(b.cx + W - s, b.cz, L, 'x', Math.min, 9) <= -1);
    // bord avant du sol sous la ligne basse de l'écran  ⇒  cible.z ≤ z1max
    const z1 = maxOk(b.cz - W, b.cz + W, (s) => ndc(b.cx, s, FR, 'y', Math.max, -9) <= fb);
    // haut du mur du fond au-dessus de la ligne haute  ⇒  cible.z ≥ z0min
    const z0 = b.cz + W - maxOk(0, 2 * W, (s) => ndc(b.cx, b.cz + W - s, TOP, 'y', Math.min, -9) >= FIT_TOP);
    const rx = x0 > x1 ? [b.cx, b.cx] : [x0, x1], rz = z0 > z1 ? [(z0 + z1) / 2, (z0 + z1) / 2] : [z0, z1];
    return { x0: rx[0], x1: rx[1], z0: rz[0], z1: rz[1] };
  }
  /** reset : on recentre et on remet le zoom au maximum de recul ; sinon on met juste à jour la limite. */
  private refit(reset: boolean) {
    const b = this.bounds();
    const d = this.roomFit();
    this.controls.maxDistance = d;
    // plus la maison est grande, plus un glissement fait parcourir de distance (×1 jusqu'à ~8 m de large, puis proportionnel, ×3 max)
    this.controls.panSpeed = Math.min(3, Math.max(1, Math.max(b.x1 - b.x0, b.z1 - b.z0) / 8));
    // on démarre centré sur le salon ; les autres pièces sont à côté, on y va en glissant
    const s = this.bounds(this.home);
    if (reset) { this.place(this.camera, s.cx, b.cz, d); this.controls.target.set(s.cx, 0, b.cz); }
    this.controls.update();
  }

  /** Met à jour les pièces (et, si fourni, tout le mobilier). Les meubles qui gênent (porte, cloison) sont déplacés. */
  setHouse(h: House, furniture?: Placed[], first = false, keepView = false) {
    this.cells = new Set<string>(h.land); this.roomOf.clear(); this.doors = []; this.doorEdges.clear(); this.links = [];
    const both = (e: string) => edgeCells(e).every((c) => this.cells.has(c));
    this.walls = new Set(h.walls.filter(both));
    const doors = h.doors.filter((e) => this.walls.has(e));
    this.floorOf = new Map(h.land.map((k) => [k, h.floors[k] ?? 'parquet']));
    this.paint = h.paint;
    // pièces : cases reliées sans cloison (les portes comptent comme cloison pour désigner la pièce)
    const rooms: string[][] = [];
    const sorted = [...this.cells].sort((a, b) => { const [ax, az] = parse(a), [bx, bz] = parse(b); return ax - bx || az - bz; });
    for (const k of sorted) {
      if (this.roomOf.has(k)) continue;
      const id = k, list = [k]; this.roomOf.set(k, id);
      for (let i = 0; i < list.length; i++) {
        const [x, z] = parse(list[i]);
        for (const [, dx, dz] of SIDES) { const n = key(x + dx, z + dz); if (this.cells.has(n) && !this.roomOf.has(n) && !this.walls.has(edge(list[i], n))) { this.roomOf.set(n, id); list.push(n); } }
      }
      rooms.push(list);
    }
    this.home = rooms.length ? rooms.reduce((a, b) => (b.length > a.length ? b : a))[0] : '';
    doors.forEach((e) => { const d = doorZone(e); this.doors.push(d); this.doorEdges.add(e); const ra = this.roomOf.get(d.a), rb = this.roomOf.get(d.b); if (ra && rb && ra !== rb) this.links.push([ra, rb, d]); });
    this.bought = new Set<string>([...this.cells].filter((k) => { const [x, z] = parse(k); return x < 0 || z < 0 || x >= BASE_SIZE || z >= BASE_SIZE; }));
    if (furniture) this.items = furniture.map((p) => ({ ...p }));
    this.selected.clear(); this.removing.clear();
    this.buildGround(first);
    this.buildOverlay();
    if (!first) this.fixFurniture();
    if (!first && !keepView && this.controls) this.refit(true);
  }
  /** Pièce visible au centre de l'écran. */
  currentRoom(): RoomId { const t = this.controls.target; return this.nearestRoom(t.x, t.z); }
  /** Pièce sous un point, ou la plus proche si le point tombe dans le vide (pièces moins profondes que le salon). */
  private nearestRoom(x: number, z: number): RoomId {
    const r = this.roomAt(x, z); if (r) return r;
    let best: RoomId = this.lastRoom || this.home, d = 1e9;
    this.roomOf.forEach((room, k) => { const [cx, cz] = parse(k), dd = (cx + 0.5 - x) ** 2 + (cz + 0.5 - z) ** 2; if (dd < d) { d = dd; best = room; } });
    return best;
  }
  private lastRoom: RoomId = '';
  private heldFrom: RoomId | undefined;
  /** Fait glisser la vue jusqu'à une pièce. */
  focusRoom(r: RoomId) {
    const b = this.bounds(r), t = this.controls.target, dx = b.cx - t.x, dz = b.cz - t.z;
    t.x += dx; t.z += dz; this.camera.position.x += dx; this.camera.position.z += dz; this.controls.update();
  }
  /** Meubles qui ne sont plus à un endroit valide : on les décale au plus près, sinon ils retournent au stock. */
  private fixFurniture() {
    let changed = false; const gone: Kind[] = [];
    for (const it of [...this.items]) {
      if (it.k === 'fenetre' || this.valid(it)) continue;
      changed = true;
      let ok = false;
      for (let r = 1; r < 40 && !ok; r++) for (let dx = -r; dx <= r && !ok; dx++) for (let dz = -r; dz <= r && !ok; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const t: Placed = { ...it, gx: it.gx + dx, gz: it.gz + dz };
        if (this.valid(t)) { it.gx = t.gx; it.gz = t.gz; ok = true; }
      }
      if (!ok) { this.items = this.items.filter((p) => p !== it); gone.push(it.k); }
    }
    if (!changed) return;
    this.buildFurn(); this.emitFurn();
    if (gone.length) this.o.onRemoved?.(gone);
  }

  private buildGround(first: boolean) {
    const clear = (g: THREE.Group) => { g.children.slice().forEach((c) => { g.remove(c); (c as THREE.Mesh).geometry?.dispose?.(); }); };
    clear(this.ground); clear(this.decor);
    const cells = [...this.cells].map(parse);
    const m4 = new THREE.Matrix4();
    // un sol par revêtement : parquet, carrelage ou moquette, choisi case par case
    const byFloor = new Map<string, [number, number][]>();
    cells.forEach((c) => { const f = this.floorOf.get(key(c[0], c[1])) ?? 'parquet'; if (!byFloor.has(f)) byFloor.set(f, []); byFloor.get(f)!.push(c); });
    this.hit = [];
    byFloor.forEach((list, f) => {
      const floor = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.12, 1), new THREE.MeshStandardMaterial({ map: floorTexture(f), flatShading: !look.ac, roughness: 0.75 }), list.length);
      list.forEach(([x, z], i) => { m4.makeTranslation(x + 0.5, -0.06, z + 0.5); floor.setMatrixAt(i, m4); });
      floor.receiveShadow = true;
      this.ground.add(floor); this.hit.push(floor);
    });
    const plinth = new THREE.InstancedMesh(new RoundedBoxGeometry(1.14, 0.12, 1.14, 3, 0.05), new THREE.MeshStandardMaterial({ color: '#b97b4c', roughness: 0.9 }), cells.length);
    cells.forEach(([x, z], i) => { m4.makeTranslation(x + 0.5, -0.085, z + 0.5); plinth.setMatrixAt(i, m4); });
    this.ground.add(plinth);
    this.buildOutside(cells);

    // murs extérieurs visibles uniquement de l'intérieur (face avant seule) : vus de dehors ils disparaissent.
    // Entre deux pièces : un mur de même hauteur, avec une porte.
    const H = 2.6, LO = 1.1, DOOR_H = 2.2;
    const glasses = new Map<THREE.Material, THREE.Material>();
    const glass = (m: THREE.Material) => { let g = glasses.get(m); if (!g) { g = m.clone(); g.transparent = true; g.opacity = 0.45; g.depthWrite = false; glasses.set(m, g); } return g; };
    const lo: Record<string, THREE.Material> = {}, hi: Record<string, THREE.Material> = {};
    Object.keys(PAINTS).forEach((r) => {
      lo[r] = new THREE.MeshStandardMaterial({ color: PAINTS[r].c[0], roughness: 1, map: r === 'blanc' ? kitchenTiles() : boards(), emissive: PAINTS[r].c[0], emissiveIntensity: 0.27 });
      hi[r] = new THREE.MeshStandardMaterial({ color: PAINTS[r].c[1], roughness: 1, ...(r === 'blanc' ? {} : { map: wallpaper() }), emissive: PAINTS[r].c[1], emissiveIntensity: 0.27 });
    });
    const trim = new THREE.MeshStandardMaterial({ color: '#fff6e4', roughness: 1 });
    const timber = new THREE.MeshStandardMaterial({ color: '#c98a58', roughness: 0.9 });
    const plane = (h: number, m: THREE.Material, px: number, py: number, pz: number, ry: number, inX: number, inZ: number, off: number, hits: boolean) => {
      const o = new THREE.Mesh(new THREE.PlaneGeometry(1, h), m);
      o.position.set(px + inX * off, py, pz + inZ * off); o.rotation.y = ry; o.receiveShadow = true; this.decor.add(o); if (hits) this.hit.push(o);
    };
    const solid = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material = trim) => { const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.45), m); o.position.set(x, y, z); o.receiveShadow = true; this.decor.add(o); };
    cells.forEach(([x, z]) => {
      const k = key(x, z);
      SIDES.forEach(([sd, dx, dz]) => {
        const nk = key(x + dx, z + dz), has = this.cells.has(nk), r = this.paint[`${k},${sd}`] ?? 'creme';
        if (has && !this.walls.has(edge(k, nk))) return;
        const px = dx === 0 ? x + 0.5 : dx < 0 ? x : x + 1, pz = dz === 0 ? z + 0.5 : dz < 0 ? z : z + 1;
        const ry = dx < 0 ? Math.PI / 2 : dx > 0 ? -Math.PI / 2 : dz < 0 ? 0 : Math.PI, inX = -dx, inZ = -dz;
        if (has) { // mur entre deux cases, à pleine hauteur ; face à la caméra, il est translucide pour ne rien cacher
          const facing = Math.abs(dx * Math.sin(this.az) + dz * Math.cos(this.az)) > 0.7, see = (m: THREE.Material) => (facing ? glass(m) : m);
          const top = (dx > 0 || dz > 0) ? () => solid(dx ? 0.14 : 1.04, 0.1, dx ? 1.04 : 0.14, px, H, pz, see(timber)) : null; // dessus du mur
          top?.();
          if (this.doorEdges.has(edge(k, nk))) { plane(H - DOOR_H, see(hi[r] ?? hi.creme), px, (H + DOOR_H) / 2, pz, ry, inX, inZ, 0.05, false); return; }
          plane(LO, see(lo[r] ?? lo.creme), px, LO / 2, pz, ry, inX, inZ, 0.05, false);
          plane(H - LO, see(hi[r] ?? hi.creme), px, LO + (H - LO) / 2, pz, ry, inX, inZ, 0.05, false);
          plane(0.14, see(trim), px, 0.07, pz, ry, inX, inZ, 0.062, false);
          plane(0.08, see(timber), px, LO, pz, ry, inX, inZ, 0.062, false);
          return;
        }
        plane(LO, lo[r] ?? lo.creme, px, LO / 2, pz, ry, inX, inZ, 0, true);
        plane(H - LO, hi[r] ?? hi.creme, px, LO + (H - LO) / 2, pz, ry, inX, inZ, 0, true);
        // boiseries (plinthe, moulure, poutre du haut) : seulement sur les murs qu'on voit de face, les autres gêneraient la vue
        if (inX * Math.sin(this.az) + inZ * Math.cos(this.az) < -0.01) return;
        const along = (h: number, t: number, y: number, o: number, len: number) => solid(dx ? t : len, h, dx ? len : t, px + inX * o, y, pz + inZ * o, timber);
        along(0.14, 0.05, 0.07, 0.015, 1.02);
        along(0.08, 0.07, LO, 0.02, 1.02);
        along(0.12, 0.2, H + 0.02, -0.07, 1.16);
      });
    });
    // portes : encadrement blanc, linteau et panneau en bois ouvert contre la cloison, côté nouvelle pièce
    const wood = new THREE.MeshStandardMaterial({ color: '#d99f66', roughness: 0.9 });
    this.doors.forEach((d) => {
      const g = new THREE.Group(); g.position.set(d.cx, 0, d.cz); g.rotation.y = d.nx ? (d.nx > 0 ? 0 : Math.PI) : (d.nz > 0 ? -Math.PI / 2 : Math.PI / 2);
      const box = (w: number, h: number, dd: number, x: number, y: number, z: number) => { const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, dd, 3, Math.min(w, h, dd) * 0.45), timber); o.position.set(x, y, z); g.add(o); };
      box(0.14, 2.1, 0.08, 0, 1.05, -0.46); box(0.14, 2.1, 0.08, 0, 1.05, 0.46); box(0.14, 0.1, 1.0, 0, 2.15, 0);
      const leaf = new THREE.Group(); leaf.position.set(0.07, 0, -0.42);
      const panel = new THREE.Mesh(new RoundedBoxGeometry(0.06, 2.0, 0.84, 3, 0.028), wood); panel.position.set(0, 1.01, 0.42);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), trim); knob.position.set(0.04, 1.0, 0.76);
      leaf.add(panel, knob); leaf.rotation.y = Math.PI * 0.42; g.add(leaf); this.decor.add(g);
    });

    this.buildSign();
    this.buildClock();
    this.buildFurn();

    this.walkable = cells;
    if (!first) this.agents.forEach((a) => {
      if (!this.cells.has(key(Math.floor(a.x), Math.floor(a.z)))) { const [x, z] = this.freePoint(); a.x = x; a.z = z; a.y = 0; a.perched = false; }   // sa case a été retirée : il réapparaît dans la maison
      this.retarget(a);
    });
  }

  /** Le jardin autour de la maison : pelouse, arbres et buissons derrière les murs, fleurs partout. */
  private buildOutside(cells: [number, number][]) {
    const Y = -0.145, M = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 });
    const x0 = Math.min(...cells.map(([x]) => x)), x1 = Math.max(...cells.map(([x]) => x)) + 1;
    const z0 = Math.min(...cells.map(([, z]) => z)), z1 = Math.max(...cells.map(([, z]) => z)) + 1;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, half = Math.max(x1 - x0, z1 - z0) / 2 + 2.5;
    // le soleil et la zone d'ombre suivent la taille de la maison
    this.sun.position.set(cx + 6, 12, cz + 4); this.sun.target.position.set(cx, 0, cz);
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.far = 40; sc.updateProjectionMatrix();

    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ map: lawnTexture(), roughness: 1 }));
    lawn.rotation.x = -Math.PI / 2; lawn.position.set(cx, Y, cz); lawn.receiveShadow = true; this.ground.add(lawn);

    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const dist = (x: number, z: number) => Math.min(...cells.map(([a, b]) => Math.hypot(Math.max(a - x, 0, x - a - 1), Math.max(b - z, 0, z - b - 1))));
    const front = (x: number, z: number) => (x - cx) * Math.sin(this.az) + (z - cz) * Math.cos(this.az) > 0.5;
    const leaf = [M('#5fbb55'), M('#72c862')], trunk = M('#a86a42'), fruit = M('#ff6b57');
    const ball = new THREE.SphereGeometry(1, 20, 14), stem = new THREE.CylinderGeometry(0.7, 1, 1, 14);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sx: number, sy = sx) => {
      const o = new THREE.Mesh(geo, m); o.position.set(x, Y + y, z); o.scale.set(sx, sy, sx); o.castShadow = true; this.ground.add(o);
    };
    // arbres et buissons : répartis tout autour, mais rien de haut entre la caméra et la maison
    const spots: [number, number][] = [];
    for (let i = 0; i < 260 && spots.length < 22; i++) {
      const x = x0 - 6 + rnd() * (x1 - x0 + 12), z = z0 - 8 + rnd() * (z1 - z0 + 13), d = dist(x, z);
      if (d < 0.8 || spots.some(([a, b]) => Math.hypot(a - x, b - z) < 1.5)) continue;
      spots.push([x, z]);
      const k = 0.85 + rnd() * 0.4;
      if (!front(x, z) && d > 1.1 && rnd() < 0.65) {
        add(stem, trunk, x, 0.4 * k, z, 0.16 * k, 0.8 * k);
        for (const [dx, dy, dz, r] of [[0, 1.2, 0, 0.62], [0.4, 0.95, 0.1, 0.4], [-0.4, 0.98, 0.04, 0.44], [0.03, 1.65, 0, 0.4]]) add(ball, leaf[dy > 1.5 ? 1 : 0], x + dx * k, dy * k, z + dz * k, r * k);
        for (const [dx, dy, dz] of [[0.3, 1.4, 0.49], [-0.45, 1.05, 0.41], [0.51, 0.9, 0.4]]) add(ball, fruit, x + dx * k, dy * k, z + dz * k, 0.09 * k);
      } else for (const [dx, dz, r] of [[0, 0, 0.3], [0.26, 0.08, 0.2], [-0.23, 0.12, 0.22]]) add(ball, leaf[1], x + dx * k, 0.12 * k, z + dz * k, r * k);
    }
    // fleurs : cinq pétales et un cœur, dessinées d'un seul coup
    const tints = ['#fff6e4', '#ff8fb0', '#ffd666', '#c9a8ff'].map((c) => new THREE.Color(c)), N = 110, v = new THREE.Object3D();
    const petals = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 10, 8), M('#ffffff'), N * 5), hearts = new THREE.InstancedMesh(new THREE.SphereGeometry(0.034, 10, 8), M('#ffb22e'), N);
    let n = 0;
    for (let i = 0; i < 600 && n < N; i++) {
      const x = x0 - 6 + rnd() * (x1 - x0 + 12), z = z0 - 8 + rnd() * (z1 - z0 + 14);
      if (dist(x, z) < 0.3) continue;
      for (let k = 0; k < 5; k++) { v.position.set(x + Math.cos(k * 1.2566) * 0.052, Y + 0.03, z + Math.sin(k * 1.2566) * 0.052); v.updateMatrix(); petals.setMatrixAt(n * 5 + k, v.matrix); petals.setColorAt(n * 5 + k, tints[n % 4]); }
      v.position.set(x, Y + 0.055, z); v.updateMatrix(); hearts.setMatrixAt(n, v.matrix); n++;
    }
    petals.count = n * 5; hearts.count = n; this.ground.add(petals, hearts);
  }

  /** Enseigne en bois avec le nom du salon, sur le mur du fond (à gauche, au-dessus de la bibliothèque). */
  private buildSign() {
    this.signX = null;
    const name = (this.o.home ?? '').trim();
    if (!name) return;
    const cells = [...this.cells].filter((k) => this.roomOf.get(k) === this.home).map(parse);
    const zMin = Math.min(...cells.map(([, z]) => z));
    const back = cells.filter(([x, z]) => z === zMin && !this.cells.has(key(x, z - 1)));
    if (!back.length) return;
    const bz = back[0][1];
    const W = 640, H = 180, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#b98a5a'; c.beginPath(); c.roundRect(4, 4, W - 8, H - 8, 26); c.fill();
    c.strokeStyle = '#8f6a42'; c.lineWidth = 8; c.stroke();
    c.fillStyle = 'rgba(255,255,255,.12)'; for (let y = 28; y < H - 20; y += 38) c.fillRect(22, y, W - 44, 3);
    let fs = 130; c.font = `900 ${fs}px ui-rounded, 'Nunito', system-ui, sans-serif`;
    while (c.measureText(name).width > W - 70 && fs > 28) { fs -= 4; c.font = `900 ${fs}px ui-rounded, 'Nunito', system-ui, sans-serif`; }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = 'rgba(80,50,25,.45)'; c.fillText(name, W / 2 + 3, H / 2 + 6);
    c.fillStyle = '#fff4e2'; c.fillText(name, W / 2, H / 2 + 3);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(SIGN_W, SIGN_W * H / W), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    // enseigne et horloge côte à côte, centrées sur le mur du fond du salon, au-dessus de la fenêtre
    const sx = this.wallMid(back) - (SIGN_W + GAP_SC + CLOCK_W) / 2 + SIGN_W / 2;
    m.position.set(sx, PLAQUE_Y, bz + 0.03); this.decor.add(m); this.signX = sx;
  }
  /** Milieu du mur du fond du salon (cases du fond données). */
  private wallMid(back: [number, number][]) { return (Math.min(...back.map(([x]) => x)) + Math.max(...back.map(([x]) => x)) + 1) / 2; }
  private signX: number | null = null;

  // ---------- horloge murale à chiffres (heure de jeu), sur le mur du fond à droite de l'enseigne ----------
  private clock: { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; shown: string; mesh: THREE.Mesh; xs: number[]; z: number; mid: number } | null = null;
  private buildClock() {
    this.clock = null;
    const cells = [...this.cells].filter((k) => this.roomOf.get(k) === this.home).map(parse);
    if (!cells.length) return;
    const zMin = Math.min(...cells.map(([, z]) => z));
    const back = cells.filter(([x, z]) => z === zMin && !this.cells.has(key(x, z - 1)));
    if (!back.length) return;
    const cv = document.createElement('canvas'); cv.width = 320; cv.height = 150;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(CLOCK_W, CLOCK_W * 150 / 320), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    this.decor.add(mesh);
    // positions possibles : le long du mur du fond, par pas de 25 cm, à 40 cm des angles
    const xs: number[] = [];
    for (const [bx] of back) for (const f of [0.25, 0.5, 0.75]) xs.push(bx + f);
    this.clock = { cv, tex, shown: '', mesh, xs: xs.sort((a, b) => b - a), z: back[0][1] + 0.03, mid: this.wallMid(back) };
    this.placeClock(); this.drawClock();
  }
  /** Centrée sur le mur du fond du salon ; à droite de l'enseigne quand le salon a un nom. */
  private placeClock() {
    const k = this.clock; if (!k) return;
    const x = this.signX === null ? k.mid : this.signX + SIGN_W / 2 + GAP_SC + CLOCK_W / 2;
    k.mesh.position.set(x, PLAQUE_Y, k.z);
  }
  private drawClock() {
    const k = this.clock; if (!k) return;
    const txt = clockText(), blink = Math.floor(performance.now() / 1000) % 2 === 0, shown = txt + blink;
    if (shown === k.shown) return; k.shown = shown;
    const { cv } = k, c = cv.getContext('2d')!, W = cv.width, H = cv.height, night = ambience().night > 0.5;
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#b98a5a'; c.beginPath(); c.roundRect(4, 4, W - 8, H - 8, 24); c.fill();           // cadre en bois, comme l'enseigne
    c.strokeStyle = '#8f6a42'; c.lineWidth = 8; c.stroke();
    c.fillStyle = '#2a2430'; c.beginPath(); c.roundRect(20, 20, W - 40, H - 40, 14); c.fill();        // écran
    c.font = `900 96px ui-monospace, 'SF Mono', Menlo, Consolas, monospace`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const t = blink ? txt : txt.replace(':', ' ');
    if (night) { c.shadowColor = '#ff9a5a'; c.shadowBlur = 22; }
    c.fillStyle = night ? '#ffb27a' : '#ff9a5a'; c.fillText(t, W / 2, H / 2 + 4);
    c.shadowBlur = 0;
    k.tex.needsUpdate = true;
  }

  // ---------- meubles (grille de 20 cm) ----------
  private buildFurn() {
    this.furn.children.slice().forEach((c) => { this.furn.remove(c); c.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); } }); });
    this.fMap.clear();
    let lamps = 0;
    this.items.forEach((p) => {
      const g = buildFurniture(p.k);
      g.position.set(p.gx * GRID, 0, p.gz * GRID); g.rotation.y = (p.rot * Math.PI) / 2; g.userData.fid = p.id;
      if (p.k !== 'fenetre') g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = p.k !== 'tapis'; o.receiveShadow = true; } });
      this.furn.add(g); this.fMap.set(p.id, g);
      // les lampadaires éclairent la nuit (3 au plus, pour rester fluide sur petit téléphone)
      const LIGHT: Partial<Record<Kind, { y: number; x: number; dist: number; gain: number }>> = {
        lampe: { x: 0, y: 1.35, dist: 4.5, gain: 3.2 }, chevet: { x: 0.06, y: 0.85, dist: 3.6, gain: 2.6 }, tablerepas: { x: 0, y: 1.45, dist: 5.2, gain: 3.8 } };
      const lt = LIGHT[p.k];
      if (lt && lamps < 6) { lamps++; const l = new THREE.PointLight(0xffcf8a, 0, lt.dist, 1.4); l.position.set(lt.x, lt.y, 0); l.userData.gain = lt.gain; g.add(l); }
    });
    this.ambT = 99; this.placeClock(); this.updateBowlFill(); this.measureUsable();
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
  // ---------- journée du salon : lumière, fenêtres et lampes suivent l'horloge de jeu ----------
  private hemi!: THREE.HemisphereLight;
  private sun!: THREE.DirectionalLight;
  private ambT = 99;
  private applyAmbience() {
    const a = ambience(), c = new THREE.Color(), dusk = new THREE.Color().setRGB(1 - 0.8 * a.night, 1 - 0.82 * a.night, 1 - 0.7 * a.night);
    this.hemi.color.setRGB(a.hemi[0], a.hemi[1], a.hemi[2], THREE.SRGBColorSpace); this.hemi.intensity = a.hemiI;
    this.sun.color.setRGB(a.sun[0], a.sun[1], a.sun[2], THREE.SRGBColorSpace); this.sun.intensity = a.sunI;
    this.o.container.style.background = `rgb(${a.sky.map((v) => Math.round(v * 255)).join(',')})`;
    c.setRGB(a.glass[0], a.glass[1], a.glass[2], THREE.SRGBColorSpace);
    this.furn.traverse((o) => {
      const m = o as THREE.Mesh;
      if (this.glowMeshes.includes(m)) return;   // meuble sélectionné : il garde sa lueur verte
      if (m.name === 'glass') { const mt = m.material as THREE.MeshStandardMaterial; mt.color.copy(c); mt.emissive.copy(c); mt.emissiveIntensity = 0.9 - 0.5 * a.night; }
      // le trait n'est pas éclairé : on l'assombrit avec la pièce, sinon il ressort en orange la nuit
      else if (m.name === 'line') (m.material as THREE.MeshBasicMaterial).color.set(LINE).multiply(dusk);
      else if (m.name === 'shade') { (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.7 + 1.3 * a.night; }
      else if ((o as THREE.PointLight).isPointLight) (o as THREE.PointLight).intensity = (o.userData.gain ?? 3.2) * a.night;
    });
  }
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
  /** Un meuble tient dans une seule pièce, et un meuble bloquant ne gêne ni un autre meuble ni le passage d'une porte. */
  private valid(p: Placed): boolean {
    const f = footprint(p), e = 0.01, r0 = this.roomAt(f.x0 + e, f.z0 + e);
    if (!r0) return false;
    const ok = (x: number, z: number) => this.roomAt(x, z) === r0;
    for (let x = f.x0 + e; x <= f.x1 - e + 1e-6; x += 0.1) for (let z = f.z0 + e; z <= f.z1 - e + 1e-6; z += 0.1) if (!ok(x, z)) return false;
    for (const [x, z] of [[f.x1 - e, f.z0 + e], [f.x0 + e, f.z1 - e], [f.x1 - e, f.z1 - e]]) if (!ok(x, z)) return false;
    if (p.k === 'radio' && this.items.some((o) => o.k === 'radio' && o.id !== p.id && this.roomAt(o.gx * GRID, o.gz * GRID) === r0)) return false;   // une seule radio par pièce
    if (!f.block) return true;
    if (this.doors.some((d) => f.x0 < d.x1 && f.x1 > d.x0 && f.z0 < d.z1 && f.z1 > d.z0)) return false;
    return !this.items.some((o) => { if (o.id === p.id) return false; const g = footprint(o); return g.block && f.x0 < g.x1 - 0.001 && f.x1 > g.x0 + 0.001 && f.z0 < g.z1 - 0.001 && f.z1 > g.z0 + 0.001; });
  }
  setLayout(on: boolean) {
    this.layout = on; if (on) { this.expand = false; this.buildOn = false; this.selected.clear(); this.buildOverlay(); } else this.selId = null;
    this.buildFOverlay(); this.o.onSelect();
  }
  /** Valide la place du meuble choisi : il n'est plus sélectionné, on reste dans « Agencer ». */
  deselectFurniture() { this.selId = null; this.buildFOverlay(); this.o.onSelect(); }
  selectedFurniture(): Placed | null { return this.items.find((p) => p.id === this.selId) ?? null; }
  furnitureCount() { return this.items.length; }
  /** Sélectionne le premier meuble de ce type et centre la caméra dessus. */
  focusKind(k: Kind): boolean {
    const it = this.items.find((p) => p.k === k); if (!it) return false;
    this.selId = it.id; this.focusAt(it);
    this.buildFurn(); this.buildFOverlay(); this.o.onSelect(); return true;
  }
  private focusAt(it: Placed) {
    const t = this.controls.target, dx = (it.gx + 0.5) * GRID - t.x, dz = (it.gz + 0.5) * GRID - t.z;
    t.x += dx; t.z += dz; this.camera.position.x += dx; this.camera.position.z += dz; this.controls.update();
  }
  /** Radios : une par pièce au plus. Identifiant du meuble de la radio d'une pièce. */
  radioIds(): string[] { return this.items.filter((p) => p.k === 'radio').map((p) => p.id); }
  radioOf(room: RoomId | undefined): string | undefined { return room ? this.items.find((p) => p.k === 'radio' && this.roomAt(p.gx * GRID, p.gz * GRID) === room)?.id : undefined; }
  /** Une radio dans la pièce affichée ? */
  hasRadioHere() { return !!this.radioOf(this.currentRoom()); }
  hasKind(k: Kind) { return this.items.some((p) => p.k === k); }
  private emitFurn() { this.o.onFurniture(this.items.map((p) => ({ ...p }))); }
  /** Ajoute un meuble à la place libre la plus proche du centre de la pièce affichée. */
  addFurniture(k: Kind): boolean {
    const b = this.bounds(this.currentRoom()), cx = Math.round(b.cx / GRID), cz = Math.round(b.cz / GRID);
    for (let r = 0; r < 60; r++) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const p: Placed = { id: `u${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`, k, gx: cx + dx, gz: cz + dz, rot: 0 };
      if (this.valid(p)) { this.items.push(p); this.selId = p.id; this.focusAt(p); this.buildFurn(); this.emitFurn(); this.o.onSelect(); return true; }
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

  // ---------- mode construire : murs, portes, sols, peintures posés d'un doigt ou en glissant ----------
  private buildOn = false;
  private tool: BuildTool = 'wall';
  private buildLast = '';
  private buildDrag = false;
  private buildMode: 'add' | 'del' | null = null;
  private buildGesture = 0;
  /** Outil du menu Agrandir : 'land' = agrandir le terrain, sinon un outil de construction (les murs et portes existants sont en rouge). */
  setMode(m: 'land' | BuildTool) {
    this.buildOn = m !== 'land'; if (m !== 'land') this.tool = m;
    this.buildDrag = false; this.expDrag = false; this.controls.enabled = true;
    this.decor.visible = this.buildOn || !this.expand;
    this.selected.clear(); this.removing.clear(); this.buildOverlay(); this.o.onSelect();
  }
  /** Ce que le doigt désigne pour l'outil : une case, un bord entre deux cases, ou un côté de mur. Les murs et portes demandent de viser près du bord. */
  private buildKey(e: { clientX: number; clientY: number }): string | null {
    const p = this.ground3(e); if (!p) return null;
    const cx = Math.floor(p.x), cz = Math.floor(p.z), cell = key(cx, cz);
    if (!this.cells.has(cell)) return null;
    if (this.tool === 'floor') return cell;
    const fx = p.x - cx, fz = p.z - cz;
    const [dist, sd, dx, dz] = ([[fz, 'n', 0, -1], [1 - fx, 'e', 1, 0], [1 - fz, 's', 0, 1], [fx, 'w', -1, 0]] as const).slice().sort((a, b) => a[0] - b[0])[0];
    if (dist > 0.3) return null;   // loin des bords : le doigt fait défiler la vue
    const nb = key(cx + dx, cz + dz), has = this.cells.has(nb);
    if (this.tool === 'paint') return !has || this.walls.has(edge(cell, nb)) ? `${cell},${sd}` : null;
    return has ? edge(cell, nb) : null;
  }
  /** Applique l'outil sous le doigt ; renvoie false si rien n'est visé (le doigt peut alors faire défiler la vue). */
  private buildAt(e: { clientX: number; clientY: number }): boolean {
    const k = this.buildKey(e); if (!k) return false;
    if (k === this.buildLast) return true;
    this.buildLast = k;
    const has = this.tool === 'wall' ? this.walls.has(k) && !this.doorEdges.has(k) : this.tool === 'door' ? this.doorEdges.has(k) : false;
    if (!this.buildMode) this.buildMode = has ? 'del' : 'add';   // le 1er bord décide : poser ou retirer
    if ((this.buildMode === 'del') !== has && (this.tool === 'wall' || this.tool === 'door')) return true;
    this.o.onBuild?.(this.tool, k, this.buildMode === 'del', this.buildGesture);
    return true;
  }

  // ---------- mode agrandir : un toucher ou un glissé de doigt choisit une ou plusieurs cases ----------
  private expDrag = false;
  private expMode: 'sel' | 'unsel' | 'rem' | 'unrem' | null = null;
  private expLast = '';
  private expAt(e: { clientX: number; clientY: number }): boolean {
    const p = this.ground3(e); if (!p) return false;
    const k = key(Math.floor(p.x), Math.floor(p.z));
    if (k === this.expLast) return true;
    this.expLast = k;
    if (!this.expMode) {   // la 1re case décide de l'action de tout le glissé
      if (this.selected.has(k)) this.expMode = 'unsel';
      else if (this.removing.has(k)) this.expMode = 'unrem';
      else if (this.removable().has(k)) this.expMode = 'rem';
      else if (this.candidates().has(k)) this.expMode = 'sel';
      else return false;
    }
    if (this.expMode === 'unsel') { if (!this.selected.delete(k)) return true; this.prune(); }
    else if (this.expMode === 'unrem') { if (!this.removing.delete(k)) return true; }
    else if (this.expMode === 'rem') { if (this.removing.has(k) || !this.removable().has(k)) return true; if (this.removing.size >= this.removeLimit) { this.o.onLimit?.(); return true; } this.removing.add(k); }
    else { if (!this.candidates().has(k)) return true; this.selected.add(k); }
    this.buildOverlay(); this.o.onSelect(); return true;
  }

  // ---------- mode agrandir ----------
  /** Agrandir : on cache les murs et on dézoome pour voir la pièce et les cases voisines. */
  private expandView() {
    const b = this.bounds(), pad = 1.3, t = new THREE.PerspectiveCamera(this.camera.fov, this.camera.aspect, 0.05, 160);
    // zone libre de l'écran (hors en-tête et panneau du bas, plus court sans les onglets de pièces) : on y recentre la pièce
    const W = this.o.container.clientWidth, H = this.o.container.clientHeight, off = 0.12 * H / 2;
    t.setViewOffset(W, H, 0, off, W, H); this.camera.setViewOffset(W, H, 0, off, W, H);
    const corners = [[b.x0 - pad, b.z0 - pad], [b.x1 + pad, b.z0 - pad], [b.x0 - pad, b.z1 + pad], [b.x1 + pad, b.z1 + pad]];
    let d = 3;
    for (; d < 80; d += 0.25) {
      this.place(t, b.cx, b.cz, d);
      if (corners.every(([x, z]) => { const v = new THREE.Vector3(x, 0, z).project(t); return Math.abs(v.x) < 0.92 && Math.abs(v.y) < 0.68; })) break;
    }
    this.controls.maxDistance = Math.max(d, this.controls.maxDistance);
    this.place(this.camera, b.cx, b.cz, d); this.controls.target.set(b.cx, 0, b.cz); this.controls.update();
  }
  /** Mode agrandir : les cases voisines de la maison sont proposées. */
  setExpand(on: boolean) { this.buildOn = false; this.decor.visible = !on; if (on) this.expandView(); else { this.camera.clearViewOffset(); this.refit(true); } this.expand = on; if (on) { this.layout = false; this.selId = null; this.buildFOverlay(); } if (!on) { this.selected.clear(); this.removing.clear(); } this.buildOverlay(); this.o.onSelect(); }
  /** nombre maximal de cases qu'on peut retirer (les chats doivent garder 4 m² chacun) */
  setRemoveLimit(n: number) { this.removeLimit = Math.max(0, n); }
  removal(): string[] { return [...this.removing]; }
  removalCount() { return this.removing.size; }
  /** Cases achetées qu'on peut retirer : au bord, sans couper la maison en deux. */
  private removable(): Set<string> {
    const out = new Set<string>();
    if (this.selected.size) return out;
    const room = [...this.cells].filter((k) => !this.removing.has(k));
    const set = new Set(room);
    for (const k of room) {
      if (!this.bought.has(k)) continue;
      const [x, z] = parse(k);
      if (!DIRS.some(([dx, dz]) => !set.has(key(x + dx, z + dz)))) continue;      // bord seulement : pas de trou au milieu
      const rest = new Set(set); rest.delete(k);
      const start = rest.values().next().value as string | undefined; if (!start) continue;
      const seen = new Set<string>([start]), q = [start];
      while (q.length) { const [cx, cz] = parse(q.pop()!); DIRS.forEach(([dx, dz]) => { const nk = key(cx + dx, cz + dz); if (rest.has(nk) && !seen.has(nk)) { seen.add(nk); q.push(nk); } }); }
      if (seen.size === rest.size) out.add(k);
    }
    return out;
  }
  selection(): string[] { return [...this.selected]; }
  selectionCount() { return this.selected.size; }
  clearSelection() { this.selected.clear(); this.removing.clear(); this.buildOverlay(); this.o.onSelect(); }

  private candidates(): Set<string> {
    const out = new Set<string>();
    if (this.removing.size) return out;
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
    // une case choisie doit rester reliée à la maison (directement ou par d'autres cases choisies)
    const ok = new Set<string>(), q: string[] = [];
    this.selected.forEach((k) => { const [x, z] = parse(k); if (DIRS.some(([dx, dz]) => this.cells.has(key(x + dx, z + dz)))) { ok.add(k); q.push(k); } });
    while (q.length) { const [x, z] = parse(q.pop()!); DIRS.forEach(([dx, dz]) => { const nk = key(x + dx, z + dz); if (this.selected.has(nk) && !ok.has(nk)) { ok.add(nk); q.push(nk); } }); }
    this.selected = ok;
  }
  private buildOverlay() {
    this.overlay.children.slice().forEach((c) => { this.overlay.remove(c); (c as THREE.Mesh).geometry?.dispose?.(); });
    if (!this.expand) return;
    if (this.buildOn) {   // murs (outil Mur) ou portes (outil Porte) déjà posés : en rouge, un toucher les retire
      if (this.tool !== 'wall' && this.tool !== 'door') return;
      const list = this.tool === 'door' ? [...this.doorEdges] : [...this.walls].filter((e) => !this.doorEdges.has(e));
      list.forEach((e) => {
        const d = doorZone(e), m = new THREE.Mesh(new THREE.BoxGeometry(d.nx ? 0.22 : 0.96, 0.1, d.nx ? 0.96 : 0.22), this.remMat);
        m.position.set(d.cx, 1.2, d.cz); this.overlay.add(m);
      });
      return;
    }
    const pg = new THREE.PlaneGeometry(0.92, 0.92); pg.rotateX(-Math.PI / 2);
    this.candidates().forEach((k) => { const [x, z] = parse(k); const m = new THREE.Mesh(pg, this.candMat); m.position.set(x + 0.5, 0.03, z + 0.5); this.overlay.add(m); });
    this.removable().forEach((k) => { const [x, z] = parse(k); const m = new THREE.Mesh(pg, this.remCandMat); m.position.set(x + 0.5, 0.03, z + 0.5); this.overlay.add(m); });
    const bg = new THREE.BoxGeometry(0.96, 0.14, 0.96);
    this.removing.forEach((k) => { const [x, z] = parse(k); const m = new THREE.Mesh(bg, this.remMat); m.position.set(x + 0.5, 0.0, z + 0.5); this.overlay.add(m); });
    this.selected.forEach((k) => { const [x, z] = parse(k); const m = new THREE.Mesh(bg, this.selMat); m.position.set(x + 0.5, 0.0, z + 0.5); this.overlay.add(m); });
  }

  // ---------- chats ----------
  setCats(cats: Cat[]) { this.syncCats(cats, false); }
  private syncCats(cats: Cat[], first: boolean) {
    const ids = new Set(cats.map((c) => c.id));
    this.agents.forEach((a, id) => { if (!ids.has(id)) { this.scene.remove(a.rig.group, a.shadow, a.zz); const b = this.bubbles.get(id); if (b) { this.scene.remove(b); this.bubbles.delete(id); } (['f', 'w'] as const).forEach((k) => { const n = this.needIcons.get(`${id}:${k}`); if (n) { this.scene.remove(n); this.needIcons.delete(`${id}:${k}`); } }); this.agents.delete(id); } });
    cats.forEach((c) => {
      const sig = `${c.coat ?? ''}|${c.face ?? ''}|${c.body ?? ''}|${c.pelage?.kind ?? ''}${c.pelage?.colors.join('') ?? ''}|${(c.acc ?? []).join('+')}|${c.eyes}`;
      const base = 0.85 + ([...c.id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 40) / 100;
      const pitch = base * ({ costaud: 0.82, trapu: 0.92, fin: 1.1, moyen: 1 }[c.body ?? 'moyen']);
      const old = this.agents.get(c.id);
      if (old) {
        if (old.sig !== sig) { // poil ou tête modifiés : on reconstruit le chat à la même place
          this.scene.remove(old.rig.group);
          old.rig = buildCat(c.hex, c.eyes, { coat: c.coat, face: c.face, body: c.body, pelage: c.pelage, acc: c.acc }); old.rig.group.userData.id = c.id; old.sig = sig;
          this.scene.add(old.rig.group);
        }
        return;
      }
      const rig = buildCat(c.hex, c.eyes, { coat: c.coat, face: c.face, body: c.body, pelage: c.pelage, acc: c.acc }); rig.group.userData.id = c.id;
      const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat); shadow.rotation.x = -Math.PI / 2; shadow.scale.set(1.5, 1, 1);
      const w = this.freePoint();
      const a: Agent = { id: c.id, rig, x: w[0], z: w[1], yaw: Math.random() * 6.28, tx: 0, tz: 0, wait: Math.random() * 2, walk: 0, phase: Math.random() * 6, seed: Math.random() * 20, born: first ? -9 : this.t, shadow, sig, pitch, act: 'sit', lift: 0, zz: this.makeZ(), y: 0, perched: false, path: [], best: 1e9, stuck: 0, side: 1 };
      this.retarget(a, true);
      this.scene.add(rig.group, shadow, a.zz); this.agents.set(c.id, a);
      if (first && this.o.arriving === c.id) this.startArrival(a);
    });
  }
  private startArrival(a: Agent) {
    const { g, flaps } = makeBox();
    g.visible = false; this.scene.add(g);
    a.rig.group.visible = false; a.shadow.visible = false;
    // l'endroit est choisi à la première image, une fois la vue cadrée : au centre de l'écran
    this.arrive = { a, box: g, flaps, t0: this.t + 0.4, px: 0, pz: 0, ex: 0, ez: 0, meowed: false, placed: false };
  }
  /** Place la caisse au point libre le plus proche du centre de l'écran ; le chat en sortira vers la caméra. */
  private placeArrival() {
    const r = this.arrive!; const t = this.controls.target;
    let px = t.x, pz = t.z, found = false;
    for (let rad = 0; rad <= 4 && !found; rad += 0.25) for (let k = 0; k < (rad ? 16 : 1); k++) {
      const an = (k / 16) * Math.PI * 2, x = t.x + Math.sin(an) * rad, z = t.z + Math.cos(an) * rad;
      if (this.free(x, z) && this.free(x, z + 0.65)) { px = x; pz = z; found = true; break; }
    }
    if (!found) [px, pz] = this.freePoint();
    let ex = px, ez = pz + 0.65;                                   // sort vers l'avant (vers la caméra)
    if (!this.free(ex, ez)) { ex = px; ez = pz; }
    r.box.position.set(px, 7, pz); r.box.rotation.y = 0;
    r.a.x = px; r.a.z = pz; r.a.yaw = 0;
    Object.assign(r, { px, pz, ex, ez, placed: true });
  }
  /** La boîte tombe, s'ouvre, le chat en sort en sautant et se met à marcher. */
  private updateArrive() {
    const r = this.arrive; if (!r) return;
    if (!r.placed) { if (!this.sized) return; this.placeArrival(); }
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

  // ---------- pièces gagnées par les chats (bulles à toucher) et cadeaux par terre ----------
  private coinTex: THREE.CanvasTexture | null = null;
  private bubbles = new Map<string, THREE.Sprite>();
  private earnings: Record<string, number> = {};
  private giftGroup = new THREE.Group();
  private gifts: Gift[] = [];
  /** Nombre de pièces à ramasser sur chaque chat (0 : pas de bulle). */
  setEarnings(m: Record<string, number>) { this.earnings = { ...m }; }
  /** Cadeaux posés par terre. */
  setGifts(list: Gift[]) {
    this.gifts = list.map((x) => ({ ...x }));
    this.giftGroup.children.slice().forEach((c) => { this.giftGroup.remove(c); c.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); });
    const tx = giftTextures();
    this.gifts.forEach((gf, i) => {
      // conteneur : le cadeau (qui gigote), un halo doré qui pulse au sol, et des étincelles qui scintillent en montant
      const box = new THREE.Group(); box.position.set(gf.x, 0, gf.z); box.userData.gift = gf.id; box.userData.seed = i * 1.7 + gf.x;
      const m = giftModel(gf.k); m.scale.setScalar(2); m.rotation.y = (gf.x * 7 + gf.z * 3) % 6.28; m.name = 'model';
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), new THREE.MeshBasicMaterial({ map: tx.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.rotation.x = -Math.PI / 2; glow.position.y = 0.006; glow.name = 'glow';
      box.add(glow, m);
      for (let k = 0; k < 3; k++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx.star, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        sp.userData.k = k; sp.name = 'star'; box.add(sp);
      }
      this.giftGroup.add(box);
    });
    if (!this.giftGroup.parent) this.scene.add(this.giftGroup);
  }
  /** Endroit libre près d'un chat au hasard, pour y poser un cadeau. */
  giftSpot(): [number, number] | null {
    const list = [...this.agents.values()].filter((a) => !a.perched && a !== this.held); if (!list.length) return null;
    const a = list[Math.floor(Math.random() * list.length)];
    for (let i = 0; i < 24; i++) {
      const an = Math.random() * Math.PI * 2, r = 0.35 + Math.random() * 0.6, x = a.x + Math.sin(an) * r, z = a.z + Math.cos(an) * r;
      if (this.free(x, z) && !this.gifts.some((g) => Math.hypot(g.x - x, g.z - z) < 0.4)) return [x, z];
    }
    return null;
  }
  // ---------- faim et soif : icône au-dessus des chats presque à sec, gamelles qui se vident, chats qui vont manger ----------
  private needs: Record<string, { f: number; w: number }> = {};
  private bowlStock = { f: 0, w: 0, cf: 6, cw: 6 };
  private needTex: Partial<Record<'f' | 'w', THREE.CanvasTexture>> = {};
  private needIcons = new Map<string, THREE.Sprite>();
  private pendBowl: { k: 'f' | 'r' | 'v'; id: string; room?: RoomId; x: number; y: number; t: number } | null = null;
  /** Niveau de faim (f) et de soif (w) de chaque chat, de 0 (vide) à 1 (plein). */
  setNeeds(m: Record<string, { f: number; w: number }>) { this.needs = { ...m }; }
  /** Portions restantes (f, w) et capacité (cf, cw) des gamelles. */
  setBowls(b: { f: number; w: number; cf: number; cw: number }) { this.bowlStock = { ...b }; this.updateBowlFill(); }
  private updateBowlFill() {
    const s = this.bowlStock;
    for (const p of this.items) {
      if (p.k !== 'frigo') continue;
      const g = this.fMap.get(p.id); if (g) setFridge(g, s.f / Math.max(1, s.cf), s.w / Math.max(1, s.cw));
    }
  }
  private needTexture(k: 'f' | 'w') {
    let t = this.needTex[k];
    if (!t) {
      const c = document.createElement('canvas'); c.width = c.height = 96;
      const x = c.getContext('2d')!;
      x.fillStyle = '#ffffff'; x.strokeStyle = '#ff9a76'; x.lineWidth = 7; x.beginPath(); x.arc(48, 48, 41, 0, Math.PI * 2); x.fill(); x.stroke();
      if (k === 'f') {   // poisson
        x.fillStyle = '#f08a3c'; x.beginPath(); x.moveTo(20, 48); x.quadraticCurveTo(36, 24, 58, 38); x.lineTo(76, 30); x.lineTo(76, 66); x.lineTo(58, 58); x.quadraticCurveTo(36, 72, 20, 48); x.fill();
        x.fillStyle = '#ffffff'; x.beginPath(); x.arc(33, 45, 4.5, 0, Math.PI * 2); x.fill();
      } else {           // goutte d'eau
        x.fillStyle = '#5aa9bd'; x.beginPath(); x.moveTo(48, 18); x.bezierCurveTo(48, 18, 28, 44, 28, 58); x.arc(48, 58, 20, Math.PI, 0, true); x.bezierCurveTo(68, 44, 48, 18, 48, 18); x.fill();
        x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.arc(41, 58, 5, 0, Math.PI * 2); x.fill();
      }
      t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.needTex[k] = t;
    }
    return t;
  }
  private needIcon(id: string, k: 'f' | 'w') {
    const key = `${id}:${k}`; let sp = this.needIcons.get(key);
    if (!sp) { sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.needTexture(k), transparent: true, depthWrite: false })); sp.renderOrder = 5; this.needIcons.set(key, sp); this.scene.add(sp); }
    return sp;
  }
  /** Le frigo à rejoindre pour le besoin le plus urgent qu'il peut satisfaire, avec un point libre, devant la porte de préférence. */
  private pickNeed(a: Agent): { k: 'f' | 'w'; x: number; z: number; cx: number; cz: number; fridge: string; path: [number, number][] } | null {
    const lv = this.needs[a.id]; if (!lv || a.perched || this.t < (a.noNeedUntil ?? 0)) return null;
    const k = (['f', 'w'] as const).filter((n) => lv[n] < SEEK && (n === 'f' ? this.bowlStock.f : this.bowlStock.w) > 0).sort((p, q) => lv[p] - lv[q])[0];
    if (!k) return null;
    for (const it of this.items) {
      if (it.k !== 'frigo' || [...this.agents.values()].some((o) => o !== a && o.fridge === it.id)) continue;   // un chat à la fois
      const cx = it.gx * GRID, cz = it.gz * GRID, front = (it.rot * Math.PI) / 2;
      let best: [number, number] | null = null, bd = 1e9;
      for (const r of [0.66, 0.78, 0.9]) for (let i = 0; i < 16; i++) {
        const an = front + (i / 16) * Math.PI * 2, x = cx + Math.sin(an) * r, z = cz + Math.cos(an) * r;
        if (!this.free(x, z)) continue;
        const d = (1 - Math.cos(an - front)) * 10 + r; if (d < bd) { bd = d; best = [x, z]; }
      }
      if (best) return { k, x: best[0], z: best[1], cx, cz, fridge: it.id, path: this.route(this.roomAt(a.x, a.z), this.roomAt(best[0], best[1])) };
    }
    return null;
  }
  /** Devant le frigo : la porte s'ouvre, le bol sort et se pose devant lui, la porte se referme, il mange. */
  private fetching(a: Agent, dt: number) {
    const f = a.fetch!, it = this.items.find((p) => p.id === a.fridge);
    if (!it || a === this.held) { this.endSnack(a); return; }
    f.t += dt; a.walk = Math.max(0, a.walk - dt * 4); a.wait = 1;
    const cx = it.gx * GRID, cz = it.gz * GRID, front = (it.rot * Math.PI) / 2;
    let dy = Math.atan2(cx - a.x, cz - a.z) - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); a.yaw += dy * Math.min(1, dt * 7);
    if (f.t > 0.8 && !a.snack) {
      a.snack = snack(f.k); this.scene.add(a.snack); sfx('tap', { gain: 0.4 });
      if (f.k === 'f') this.bowlStock.f--; else this.bowlStock.w--;
      this.updateBowlFill(); this.o.onEat?.(a.id, f.k);
    }
    if (a.snack) {   // de l'étagère jusqu'au sol, juste devant ses pattes
      const u = Math.min(1, (f.t - 0.8) / 0.8), e = u * u * (3 - 2 * u), y0 = f.k === 'f' ? 0.75 : 0.44;
      const x0 = cx + Math.sin(front) * 0.24, z0 = cz + Math.cos(front) * 0.24, x1 = a.x + Math.sin(a.yaw) * 0.27, z1 = a.z + Math.cos(a.yaw) * 0.27;
      a.snack.position.set(x0 + (x1 - x0) * e, y0 * (1 - e) + Math.sin(u * Math.PI) * 0.12, z0 + (z1 - z0) * e);
    }
    if (f.t > 1.9) { a.fetch = undefined; a.fridge = undefined; a.act = 'eat'; a.wait = 3.2 + Math.random(); }
  }
  private endSnack(a: Agent) {
    a.fetch = undefined; a.fridge = undefined;
    if (a.snack) { this.scene.remove(a.snack); a.snack = undefined; }
  }
  private tapped?: { id: string; t: number };
  /** Frigo touché : la porte s'ouvre, puis la fiche arrive ; elle reste ouverte tant que la fiche est là. */
  private tapFridge(id: string) {
    this.tapped = { id, t: this.t }; sfx('tap', { gain: 0.4 });
    window.setTimeout(() => this.o.onFridge?.(), 420);
  }
  /** Les portes des frigos s'ouvrent pour les chats qui s'y servent, et quand on les touche. */
  private fridgeDoors(dt: number) {
    for (const p of this.items) {
      if (p.k !== 'frigo') continue;
      const g = this.fMap.get(p.id); if (!g) continue;
      const open = [...this.agents.values()].some((a) => a.fridge === p.id && a.fetch && a.fetch.t > 0.25 && a.fetch.t < 1.55)
        || (this.tapped?.id === p.id && (this.t - this.tapped.t < 0.8 || !!document.querySelector('.sheet.fridge'))) ? 1 : 0;
      const v = (g.userData.open ?? 0) as number, n = v + (open - v) * Math.min(1, dt * 8);
      g.userData.open = n; setFridgeDoor(g, n);
    }
  }
  private bubbleFor(a: Agent): THREE.Sprite {
    let b = this.bubbles.get(a.id);
    if (!b) {
      this.coinTex ??= coinTexture();
      b = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.coinTex, transparent: true, depthWrite: false }));
      b.renderOrder = 5; b.userData.cat = a.id; this.bubbles.set(a.id, b); this.scene.add(b);
    }
    return b;
  }
  /** Toucher une bulle de pièces ou un cadeau : ramassé. Renvoie vrai si on a touché quelque chose. */
  private pickLoot(e: PointerEvent): boolean {
    const ray = new THREE.Raycaster(); ray.setFromCamera(this.ndc(e), this.camera);
    const targets: THREE.Object3D[] = [...this.bubbles.values()].filter((b) => b.visible);
    targets.push(...this.giftGroup.children);
    const hit = ray.intersectObjects(targets, true)[0];
    if (!hit) return false;
    let n: THREE.Object3D | null = hit.object;
    while (n && !n.userData.cat && !n.userData.gift) n = n.parent;
    if (!n) return false;
    if (n.userData.cat) { this.earnings[n.userData.cat] = 0; n.visible = false; this.o.onCoins?.(n.userData.cat, e.clientX, e.clientY); }
    else { const id = n.userData.gift as string; this.giftGroup.remove(n); this.gifts = this.gifts.filter((g) => g.id !== id); this.o.onGift?.(id, e.clientX, e.clientY); }
    return true;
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
    // la nuit, les chats dorment presque tout le temps, et longtemps
    if (isNight() && r < 0.8) { a.act = 'sleep'; a.wait = 25 + Math.random() * 35; return; }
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
  /** Nouvelle destination ; si elle est dans une autre pièce, le chat passe par les portes (via le salon). */
  private retarget(a: Agent, quiet = false) {
    // faim ou soif : direction le frigo
    const nd = a === this.held ? null : this.pickNeed(a);
    if (nd) { a.tx = nd.x; a.tz = nd.z; a.path = nd.path; a.need = nd.k; a.fridge = nd.fridge; a.eatAt = [nd.cx, nd.cz]; a.best = 1e9; a.stuck = 0; a.side = Math.random() < 0.5 ? 1 : -1; if (!quiet) a.wait = 0; return; }
    a.need = undefined; if (!a.fetch) a.fridge = undefined;
    // on préfère une destination atteignable en ligne droite (jusqu'à la porte si elle est dans une autre pièce)
    let x = 0, z = 0, path: [number, number][] = [];
    for (let i = 0; i < 10; i++) {
      [x, z] = this.freePoint();
      path = this.route(this.roomAt(a.x, a.z), this.roomAt(x, z));
      const [fx, fz] = path[0] ?? [x, z];
      if (a.perched || this.clearLine(a.x, a.z, fx, fz)) break;
    }
    a.tx = x; a.tz = z; a.path = path;
    a.best = 1e9; a.stuck = 0; a.side = Math.random() < 0.5 ? 1 : -1;
    if (!quiet) a.wait = 0;
  }
  /** Ligne droite libre (ni meuble, ni mur, ni cloison) entre deux points. */
  private clearLine(x0: number, z0: number, x1: number, z1: number) {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.15);
    let px = x0, pz = z0;
    for (let i = 1; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * i) / n;
      if (!this.free(x, z) || !this.passable(px, pz, x, z)) return false;
      px = x; pz = z;
    }
    return true;
  }
  /** Chemin d'une pièce à l'autre : plus court enchaînement de portes, avec deux points de passage par porte. */
  private route(from?: RoomId, to?: RoomId): [number, number][] {
    if (!from || !to || from === to) return [];
    const prev = new Map<RoomId, { r: RoomId; d: ReturnType<typeof doorZone>; fwd: boolean }>(), seen = new Set<RoomId>([from]), q: RoomId[] = [from];
    while (q.length && !seen.has(to)) {
      const r = q.shift()!;
      for (const [a, b, d] of this.links) {
        const o = a === r ? b : b === r ? a : null;
        if (o && !seen.has(o)) { seen.add(o); prev.set(o, { r, d, fwd: a === r }); q.push(o); }
      }
    }
    if (!prev.has(to)) return [];
    const out: [number, number][] = [];
    for (let r = to; r !== from;) {
      const { r: pr, d, fwd } = prev.get(r)!, s = fwd ? 1 : -1;
      out.unshift([d.cx - d.nx * 0.45 * s, d.cz - d.nz * 0.45 * s], [d.cx + d.nx * 0.45 * s, d.cz + d.nz * 0.45 * s]);
      r = pr;
    }
    return out;
  }
  private roomAt(x: number, z: number) { return this.roomOf.get(key(Math.floor(x), Math.floor(z))); }
  private cellAt(x: number, z: number) { const k = key(Math.floor(x), Math.floor(z)); return this.cells.has(k) ? k : null; }
  /** On passe d'une case à sa voisine si elles sont dans la même pièce, ou par une porte. */
  private passEdge(a: string, b: string) { const e = edge(a, b); return !this.walls.has(e) || this.doorEdges.has(e); }
  private passable(ax: number, az: number, bx: number, bz: number) {
    const a = this.cellAt(ax, az), b = this.cellAt(bx, bz);
    if (!a || !b) return false;
    if (a === b) return true;
    const [x1, z1] = parse(a), [x2, z2] = parse(b);
    return Math.abs(x1 - x2) + Math.abs(z1 - z2) === 1 ? this.passEdge(a, b) : this.roomOf.get(a) === this.roomOf.get(b);
  }
  private inGarden(x: number, z: number) { return this.cells.has(key(Math.floor(x), Math.floor(z))); }
  private blocked(x: number, z: number) { return this.blocks.some((b) => x > b.x0 - 0.14 && x < b.x1 + 0.14 && z > b.z0 - 0.14 && z < b.z1 + 0.14); }
  /** Dans la maison, à au moins une demi-largeur de chat des murs et cloisons (sauf aux portes) et hors des meubles. */
  private free(x: number, z: number) {
    const m = 0.14, c = this.cellAt(x, z);
    if (!c) return false;
    for (const [sx, sz] of [[x - m, z], [x + m, z], [x, z - m], [x, z + m]]) {
      const s2 = this.cellAt(sx, sz);
      if (!s2 || (s2 !== c && !this.passEdge(c, s2))) return false;
    }
    return !this.blocked(x, z);
  }

  /** Pièces gagnées par les chats rangés : une bulle au-dessus de la maison à chats. */
  setVault(n: number) { this.vault = n; }
  private vault = 0;
  private updateVault() {
    const it = this.items.find((p) => p.k === 'maison'), id = '__vault';
    let b = this.bubbles.get(id);
    if (!it || this.vault <= 0 || this.expand || this.layout) { if (b) b.visible = false; return; }
    if (!b) { this.coinTex ??= coinTexture(); b = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.coinTex, transparent: true, depthWrite: false })); b.renderOrder = 5; b.userData.cat = id; this.bubbles.set(id, b); this.scene.add(b); }
    b.visible = true; b.scale.setScalar(0.24 + Math.min(0.1, this.vault * 0.008));
    const m = this.useBox.get(it.id), g = this.fMap.get(it.id);
    b.position.set((g?.position.x ?? it.gx * GRID) + (m?.ox ?? 0), (m ? m.top + 0.78 : 1.5) + Math.sin(this.t * 2.4) * 0.03, (g?.position.z ?? it.gz * GRID) + (m?.oz ?? 0));
  }

  // ---------- meubles utilisables (gamelles, radio, maison à chats) : une petite pastille flotte au-dessus ----------
  /** Centre (décalage par rapport à l'origine du meuble) et hauteur de chaque meuble utilisable. */
  private useBox = new Map<string, { ox: number; oz: number; top: number }>();
  private useIcons = new Map<string, THREE.Sprite>();
  private useTex: Partial<Record<UseKind, THREE.CanvasTexture>> = {};
  private measureUsable() {
    this.useBox.clear();
    for (const p of this.items) {
      if (!isUsable(p.k)) continue;
      const g = this.fMap.get(p.id); if (!g) continue;
      g.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3());
      this.useBox.set(p.id, { ox: c.x - g.position.x, oz: c.z - g.position.z, top: b.max.y });
    }
    for (const [id, sp] of this.useIcons) if (!this.useBox.has(id)) { this.scene.remove(sp); sp.material.dispose(); this.useIcons.delete(id); }
  }
  private useTexture(k: UseKind) {
    let t = this.useTex[k];
    if (!t) {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d')!, col = USE_COLOR[k];
      x.fillStyle = 'rgba(74,58,61,.22)'; x.beginPath(); x.arc(64, 70, 54, 0, Math.PI * 2); x.fill();     // petite ombre
      x.fillStyle = '#ffffff'; x.strokeStyle = col; x.lineWidth = 9; x.beginPath(); x.arc(64, 62, 52, 0, Math.PI * 2); x.fill(); x.stroke();
      x.fillStyle = col; x.strokeStyle = col; x.lineCap = 'round'; x.lineJoin = 'round';
      if (k === 'radio') {          // note de musique
        x.lineWidth = 8; x.beginPath(); x.moveTo(52, 82); x.lineTo(52, 38); x.lineTo(86, 30); x.lineTo(86, 74); x.stroke();
        x.beginPath(); x.ellipse(43, 84, 12, 9.5, -0.3, 0, Math.PI * 2); x.fill(); x.beginPath(); x.ellipse(77, 76, 12, 9.5, -0.3, 0, Math.PI * 2); x.fill();
        x.lineWidth = 12; x.beginPath(); x.moveTo(52, 41); x.lineTo(86, 33); x.stroke();
      } else if (k === 'maison') {  // maisonnette avec un chat dans l'entrée
        x.beginPath(); x.moveTo(26, 60); x.lineTo(64, 26); x.lineTo(102, 60); x.closePath(); x.fill();
        x.fillRect(36, 56, 56, 38);
        x.fillStyle = '#ffffff'; x.beginPath(); x.arc(64, 84, 15, Math.PI, 0); x.lineTo(79, 94); x.lineTo(49, 94); x.closePath(); x.fill();
        x.fillStyle = col; x.beginPath(); x.moveTo(54, 86); x.lineTo(55, 72); x.lineTo(61, 79); x.lineTo(67, 79); x.lineTo(73, 72); x.lineTo(74, 86); x.closePath(); x.fill();
      } else {                      // frigo
        x.beginPath(); x.roundRect(42, 28, 44, 72, 10); x.fill();
        x.strokeStyle = '#ffffff'; x.lineWidth = 6; x.beginPath(); x.moveTo(42, 58); x.lineTo(86, 58); x.moveTo(52, 40); x.lineTo(52, 48); x.moveTo(52, 68); x.lineTo(52, 84); x.stroke();
      }
      t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.useTex[k] = t;
    }
    return t;
  }
  private updateUsable() {
    const show = !this.expand && !this.layout;
    for (const p of this.items) {
      const m = this.useBox.get(p.id); if (!m || !isUsable(p.k)) continue;
      let sp = this.useIcons.get(p.id);
      if (!sp) { sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.useTexture(p.k), transparent: true, depthWrite: false })); sp.renderOrder = 6; sp.userData.use = p.id; this.useIcons.set(p.id, sp); this.scene.add(sp); }
      sp.visible = show;
      if (!show) continue;
      const g = this.fMap.get(p.id), ph = (p.gx * 7 + p.gz * 3) % 6.28, big = true;
      const s = (big ? 0.3 : 0.24) * (1 + Math.sin(this.t * 3 + ph) * 0.04);
      sp.scale.set(s, s, 1);
      sp.position.set((g?.position.x ?? 0) + m.ox, m.top + (big ? 0.32 : 0.2) + Math.sin(this.t * 2 + ph) * 0.025, (g?.position.z ?? 0) + m.oz);
    }
  }
  /** Pastille touchée : le meuble utilisable correspondant. */
  private pickUseIcon(e: PointerEvent): Placed | null {
    const ray = new THREE.Raycaster(); ray.setFromCamera(this.ndc(e), this.camera);
    const hit = ray.intersectObjects([...this.useIcons.values()].filter((s) => s.visible), false)[0];
    const id = hit?.object.userData.use as string | undefined;
    if (id) return this.items.find((p) => p.id === id) ?? null;
    // la pastille est petite : on tolère un doigt à côté (30 px)
    const r = this.renderer.domElement.getBoundingClientRect(); let best: Placed | null = null, bd = 30;
    for (const [uid, sp] of this.useIcons) {
      if (!sp.visible) continue;
      const v = sp.position.clone().project(this.camera); if (v.z > 1) continue;
      const d = Math.hypot(r.left + (v.x + 1) / 2 * r.width - e.clientX, r.top + (1 - v.y) / 2 * r.height - e.clientY);
      if (d < bd) { bd = d; best = this.items.find((p) => p.id === uid) ?? null; }
    }
    return best;
  }
  private update(dt: number) {
    this.updateArrive(); this.updateVault(); this.updateUsable(); this.fridgeDoors(dt);
    const list = [...this.agents.values()];
    for (const a of list) {
      if (this.arrive?.a === a) continue;
      if (a === this.held) { this.endSnack(a); a.walk = Math.max(0, a.walk - dt * 6); continue; }
      if (a.fetch) { this.fetching(a, dt); continue; }
      if (a.snack && (a.wait <= 0 || a.act !== 'eat')) this.endSnack(a);
      if (a.wait > 0) {
        a.wait -= dt; a.walk = Math.max(0, a.walk - dt * 4);
        if (a.faceYaw !== undefined) { let dy = a.faceYaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); a.yaw += dy * Math.min(1, dt * 7); }
      }
      else {
        a.faceYaw = undefined;
        // couché ou en plein bâillement : il se relève d'abord, sinon il glisserait sur le sol
        if (a.rig.pose.sleep > 0.08 || (a.rig.wake ?? 0) > 0.4) { a.walk = 0; a.act = ''; continue; }
        const [gx, gz] = a.path[0] ?? [a.tx, a.tz];
        const dx = gx - a.x, dz = gz - a.z, d = Math.hypot(dx, dz);
        if (d < 0.1 && a.path.length) { a.path.shift(); a.best = 1e9; a.stuck = 0; }   // étape franchie (porte) : on continue
        else if (d < 0.1) {
          const k = a.need, stock = k === 'f' ? this.bowlStock.f : this.bowlStock.w;
          if (k && stock > 0 && a.fridge) {     // arrivé au frigo : il se sert
            a.need = undefined; a.act = 'sit'; a.wait = 1; a.fetch = { t: 0, k };
          } else { this.idle(a); this.retarget(a, true); }
          a.walk = Math.max(0, a.walk - dt * 4);
        }
        else {
          const speed = 0.34, step = speed * dt;
          const ok = (x: number, z: number) => (a.perched ? this.inGarden(x, z) : this.free(x, z)) && this.passable(a.x, a.z, x, z);
          // contournement : tout droit si possible, sinon on tourne de plus en plus (du côté préféré d'abord)
          const base = Math.atan2(dx, dz);
          let moved = false, heading = base;
          for (const off of [0, 0.45, 0.9, 1.35, 1.8]) {
            for (const sgn of off ? [a.side, -a.side] : [1]) {
              const h = base + off * sgn, nx = a.x + Math.sin(h) * step, nz = a.z + Math.cos(h) * step;
              if (ok(nx, nz)) { a.x = nx; a.z = nz; heading = h; moved = true; if (off) a.side = sgn; break; }
            }
            if (moved) break;
          }
          // pas de progrès vers l'étape depuis un moment (coincé contre un meuble, un mur, un autre chat) : il renonce
          if (d < a.best - 0.04) { a.best = d; a.stuck = 0; } else a.stuck += dt;
          if (!moved || a.stuck > 1.6) { if (a.need) { a.noNeedUntil = this.t + 45; a.fridge = undefined; } this.retarget(a, true); a.wait = 0.5 + Math.random() * 0.8; a.act = 'sit'; continue; }
          // il regarde là où il marche (et non l'objectif derrière l'obstacle)
          let dy = heading - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          a.yaw += dy * Math.min(1, dt * 7);
          a.walk = Math.min(1, a.walk + dt * 4); a.phase += dt * speed * 34; // cadence calée sur la vitesse : la patte posée ne glisse pas sur le sol
        }
      }
    }
    // les chats ne se traversent pas
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const A = list[i], B = list[j];
      if (this.arrive && (A === this.arrive.a || B === this.arrive.a)) continue;
      const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz);
      if (d < 0.38 && d > 0.001) { const p = ((0.38 - d) / d) * 0.5 * Math.min(1, dt * 8); [[A, -1], [B, 1]].forEach(([c, s]) => { const nx = (c as Agent).x + dx * p * (s as number), nz = (c as Agent).z + dz * p * (s as number); if (((c as Agent).perched ? this.inGarden(nx, nz) : this.free(nx, nz)) && this.passable((c as Agent).x, (c as Agent).z, nx, nz)) { (c as Agent).x = nx; (c as Agent).z = nz; } }); }
    }
    for (const a of list) {
      if (this.arrive?.a === a) continue;
      const age = Math.min(1, (this.t - a.born) / 0.6), k = age >= 1 ? 1 : 1 + 2.2 * Math.pow(age - 1, 3) + 1.6 * Math.pow(age - 1, 2);
      a.lift += ((a === this.held ? 1 : 0) - a.lift) * Math.min(1, dt * (a === this.held ? 16 : 11));       // tenu par la peau du cou : soulevé et agrandi
      const sh = this.surfAt(a.x, a.z);
      if (a.perched && sh === 0 && this.free(a.x, a.z)) a.perched = false;   // redescendu sur le sol
      a.y += ((a.perched ? sh : 0) - a.y) * Math.min(1, dt * 10);
      let y = a.y;
      a.rig.group.position.set(a.x, y, a.z); a.rig.group.rotation.set(0, a.yaw, 0); a.rig.group.scale.setScalar(Math.max(0.01, k) * (1 + HOLD_GROW * a.lift));
      if (this.hang?.a === a) y = this.placeHang(a, dt);
      a.shadow.position.set(a.x, a.y + 0.012, a.z); a.shadow.rotation.z = -a.yaw; a.shadow.scale.set(1.5 * (1 - 0.35 * a.lift), 1 - 0.35 * a.lift, 1);
      // bulle de pièces au-dessus du chat (elle grossit un peu quand il y en a beaucoup)
      const earned = this.earnings[a.id] ?? 0;
      if (earned > 0 || this.bubbles.has(a.id)) {
        const b = this.bubbleFor(a), show = earned > 0 && a !== this.held && !this.expand && !this.layout;
        b.visible = show;
        if (show) { b.scale.setScalar(0.2 + Math.min(0.08, earned * 0.01)); b.position.set(a.x, y + 0.86 + Math.sin(this.t * 2.4 + a.seed) * 0.03, a.z); }
      }
      // icône de faim / soif, seulement quand la jauge est presque vide
      const lv = this.needs[a.id], low = (['f', 'w'] as const).filter((k) => lv && lv[k] < LOW);
      (['f', 'w'] as const).forEach((k) => {
        const key = `${a.id}:${k}`, on = low.includes(k) && a !== this.held && !this.expand && !this.layout;
        if (!on && !this.needIcons.has(key)) return;
        const sp = this.needIcon(a.id, k); sp.visible = on;
        if (on) { const side = low.length > 1 ? (k === 'f' ? -0.11 : 0.11) : 0; sp.scale.setScalar(0.19); sp.position.set(a.x + side, y + 0.86 + (earned > 0 ? 0.2 : 0) + Math.sin(this.t * 3 + a.seed) * 0.02, a.z); }
      });
      const act: Act = a === this.held ? 'held' : a.fetch ? (a.fetch.t < 1.7 ? 'reach' : '') : a.wait > 0 ? a.act : '';
      animateCat(a.rig, this.t, a.walk, a.phase, a.seed, act, dt);
      if (this.hang?.a === a) this.swingLimbs(a, dt);
      // « z » au-dessus d'un chat endormi
      const z = a.rig.pose.sleep > 0.7 && a.lift < 0.1, ph = (this.t * 0.35 + a.seed) % 1;
      a.zz.visible = z; if (z) { a.zz.position.set(a.x + 0.12 * Math.sin(ph * 6), a.y + 0.45 + ph * 0.4, a.z); a.zz.material.opacity = Math.sin(ph * Math.PI); }
    }
  }

  // ---------- tenu par la peau du cou ----------
  /** Le chat pivote autour de sa nuque, placée sous le doigt, comme un balancier entraîné par les mouvements de la main. */
  private placeHang(a: Agent, dt: number): number {
    const h = this.hang!, step = Math.max(dt, 1 / 240);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion).setY(0).normalize();
    const fwd = new THREE.Vector3(right.z, 0, -right.x);   // horizontale, s'éloignant de la caméra
    // vitesse lissée du point tenu, puis son accélération
    const raw = h.p.clone().sub(h.prev).divideScalar(step); h.prev.copy(h.p);
    const before = h.vel.clone(); h.vel.lerp(raw, 1 - Math.exp(-step * 22));
    const acc = h.vel.clone().sub(before).divideScalar(step).clampLength(0, 28);
    const ax = acc.dot(right), af = acc.dot(fwd);
    for (let i = 0; i < 4; i++) {
      const s = step / 4;
      h.om += (-70 * Math.sin(h.th) - 6 * h.om - ax * 1.6 * Math.cos(h.th)) * s; h.th = THREE.MathUtils.clamp(h.th + h.om * s, -0.55, 0.55);
      h.op += (-70 * Math.sin(h.ph) - 7 * h.op - af * 1 * Math.cos(h.ph)) * s; h.ph = THREE.MathUtils.clamp(h.ph + h.op * s, -0.4, 0.4);
    }
    (h as { ax?: number; af?: number }).ax = ax; (h as { ax?: number; af?: number }).af = af;
    // il se tourne vers nous
    if (a === this.held) { const goal = Math.atan2(this.camera.position.x - h.p.x, this.camera.position.z - h.p.z); const d = goal - a.yaw; a.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 10); }
    const k = THREE.MathUtils.smoothstep(a.lift, 0, 1), scale = 1 + HOLD_GROW * a.lift;
    const toCam = fwd.clone().negate();
    const q = new THREE.Quaternion().setFromAxisAngle(toCam, h.th * k).multiply(new THREE.Quaternion().setFromAxisAngle(right, h.ph * k)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a.yaw));
    const hung = h.p.clone().sub(a.rig.nape.clone().multiplyScalar(scale).applyQuaternion(q));
    a.rig.group.quaternion.copy(q);
    a.rig.group.position.lerpVectors(new THREE.Vector3(a.x, a.y, a.z), hung, a === this.held ? Math.min(1, a.lift * 1.6) : k);
    if (a !== this.held && a.lift < 0.02) this.hang = null;
    return a.rig.group.position.y;
  }
  private swingLimbs(a: Agent, dt: number) {
    const h = this.hang; if (!h) return;
    const { ax = 0, af = 0 } = h as { ax?: number; af?: number };
    // axes du chat : il nous fait face, sa droite locale suit celle de l'écran et son avant vient vers nous
    dangleCat(a.rig, h.d, Math.min(dt, 0.04), ax / 9, -af / 9, h.ph, h.th, Math.min(1, a.lift));
  }
  /** Point sous le doigt, à la hauteur où l'on tient la nuque. */
  private holdPoint(e: { clientX: number; clientY: number }): THREE.Vector3 | null { return this.ground3(e, HOLD_Y); }

  // ---------- interaction ----------
  private ndc(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }
  private ground3(e: { clientX: number; clientY: number }, h = 0): THREE.Vector3 | null {
    const ray = new THREE.Raycaster(); ray.setFromCamera(this.ndc(e as PointerEvent), this.camera);
    const p = new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), p) ? p : null;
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
    if (this.ids.size > 1) { this.cancelEdit(); this.cancelGrab(); return; } // deux doigts : zoom / déplacement de la vue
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
    // construction et terrain : un toucher pose un élément, glisser fait défiler la vue,
    // et il faut garder le doigt appuyé avant de glisser pour en poser plusieurs d'affilée
    if (this.buildOn) {
      this.buildLast = ''; this.buildMode = null; this.buildGesture++;
      if (this.buildKey(e)) this.armEdit(e, () => { this.buildDrag = true; this.buildAt(e); });
      return;
    }
    if (this.expand) {
      this.expMode = null; this.expLast = '';
      this.armEdit(e, () => { if (this.expAt(e)) this.expDrag = true; });
      return;
    }
    if (this.pickLoot(e)) return;
    // meuble utilisable : sa pastille d'abord, puis le meuble lui-même s'il est plus près que le chat touché
    // (avant, un chat caché derrière la maison ou à côté d'une gamelle « volait » le toucher)
    const useHit = this.pickUseIcon(e) ?? this.pickUsable(e);
    if (useHit) { this.pendBowl = this.useTarget(useHit, e); return; }
    const a = this.pickAgent(e);
    if (a) {
      unlockAudio();
      this.pending = { a, x: e.clientX, y: e.clientY };
      // appui long : le chat est saisi par la peau du cou ; avant, la vue peut encore bouger (toucher bref = pas de saisie)
      clearTimeout(this.holdTimer);
      this.holdTimer = window.setTimeout(() => this.grab(e.pointerId), 380);
    } else {
      const it = this.nearSmall(e);   // radio et maison : on tolère un doigt à côté
      if (it) this.pendBowl = this.useTarget(it, e);
    }
  }
  private armEdit(e: PointerEvent, start: () => void) {
    clearTimeout(this.holdTimer);
    this.editTap = { x: e.clientX, y: e.clientY, start };
    this.holdTimer = window.setTimeout(() => {
      if (!this.editTap) return;
      this.editTap = null; this.controls.enabled = false;
      try { this.renderer.domElement.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      if (navigator.vibrate) navigator.vibrate(15);
      start();
    }, 350);
  }
  private cancelEdit() { if (this.editTap) { clearTimeout(this.holdTimer); this.editTap = null; } }
  private useTarget(it: Placed, e: PointerEvent) {
    return { k: it.k === 'frigo' ? 'f' as const : it.k === 'maison' ? 'v' as const : 'r' as const, id: it.id, room: this.roomAt(it.gx * GRID, it.gz * GRID), x: e.clientX, y: e.clientY, t: performance.now() };
  }
  /** Meuble utilisable touché directement, s'il n'y a pas de chat devant lui. */
  private pickUsable(e: PointerEvent): Placed | null {
    const ray = new THREE.Raycaster(); ray.setFromCamera(this.ndc(e), this.camera);
    const gs = this.items.filter((p) => isUsable(p.k)).map((p) => this.fMap.get(p.id)!).filter(Boolean);
    const f = ray.intersectObjects(gs, true)[0]; if (!f) return null;
    const c = ray.intersectObjects([...this.agents.values()].map((a) => a.rig.group), true)[0];
    if (c && c.distance < f.distance) return null;
    let n: THREE.Object3D | null = f.object;
    while (n && !n.userData.fid) n = n.parent;
    return n ? this.items.find((p) => p.id === n!.userData.fid) ?? null : null;
  }
  /** Petit meuble utilisable dont le centre est à moins de 40 px du doigt (le plus proche). */
  private nearSmall(e: PointerEvent): Placed | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    let best: Placed | null = null, bd = 40;
    for (const it of this.items) {
      if (it.k !== 'radio' && it.k !== 'maison') continue;
      const v = new THREE.Vector3((it.gx + 0.5) * GRID, 0.06, (it.gz + 0.5) * GRID).project(this.camera);
      if (v.z > 1) continue;
      const d = Math.hypot(r.left + (v.x + 1) / 2 * r.width - e.clientX, r.top + (1 - v.y) / 2 * r.height - e.clientY);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }
  private grab(pointerId: number) {
    const pd = this.pending;
    if (!pd || this.held) return;
    this.heldFrom = this.roomAt(pd.a.x, pd.a.z); this.held = pd.a; pd.a.walk = 0; pd.a.faceYaw = undefined; pd.a.need = undefined; this.endSnack(pd.a);
    const h0 = this.holdPoint({ clientX: pd.x, clientY: pd.y }) ?? new THREE.Vector3(pd.a.x, HOLD_Y, pd.a.z);
    this.hang = { a: pd.a, p: h0.clone(), prev: h0.clone(), vel: new THREE.Vector3(), th: 0, om: 0, ph: 0, op: 0, d: newDangle() };
    this.moveHeld(h0);
    this.controls.enabled = false;
    try { this.renderer.domElement.setPointerCapture(pointerId); } catch { /* ignore */ }
    meow(pd.a.pitch);
    if (navigator.vibrate) navigator.vibrate(15);
    this.o.onEvent?.('grab');
  }
  /** Toucher simple : le chat s'arrête et se tourne vers la caméra. */
  private faceCamera(a: Agent) {
    a.faceYaw = Math.atan2(this.camera.position.x - a.x, this.camera.position.z - a.z);
    a.act = 'sit'; a.wait = Math.max(a.wait, 4);
  }
  private onMove(e: PointerEvent) {
    const et = this.editTap;
    if (et) { if (Math.hypot(e.clientX - et.x, e.clientY - et.y) > 10) this.cancelEdit(); return; }   // il fait défiler : rien n'est posé
    if (this.expDrag) { if (this.ids.size > 1) { this.expDrag = false; this.controls.enabled = true; } else this.expAt(e); return; }
    if (this.buildDrag) { if (this.ids.size > 1) { this.buildDrag = false; this.controls.enabled = true; } else this.buildAt(e); return; }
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
    // la nuque reste sous le doigt
    const h = this.holdPoint(e);
    if (h) { this.hang?.p.copy(h); this.moveHeld(h); }
  }
  /** Là où le chat retombera si on le lâche : sous la main, tant que c'est dans le terrain. */
  private moveHeld(p: THREE.Vector3) {
    const a = this.held; if (!a) return;
    if (this.inGarden(p.x - 0.14, p.z) && this.inGarden(p.x + 0.14, p.z) && this.inGarden(p.x, p.z - 0.14) && this.inGarden(p.x, p.z + 0.14)) { a.x = p.x; a.z = p.z; }
  }
  private cancelGrab() {
    clearTimeout(this.holdTimer);
    if (this.held) { this.drop(this.held); }
    this.pending = null; this.controls.enabled = true;
  }
  private drop(a: Agent) {
    this.held = null; a.act = 'sit';
    const room = this.roomAt(a.x, a.z);
    if (this.surfAt(a.x, a.z) > 0) { a.perched = true; a.wait = 6 + Math.random() * 6; this.o.onEvent?.('perch'); }       // posé sur un meuble : il y reste un moment
    else if (!this.free(a.x, a.z)) { const [x, z] = this.freePoint(); a.x = x; a.z = z; a.wait = 1.2; } // sur un meuble sans surface : il se retrouve à côté
    else a.wait = 1.2;
    a.tx = a.x; a.tz = a.z; this.retarget(a, true);
    if (room && this.heldFrom && room !== this.heldFrom) this.o.onEvent?.('drop', room);
  }
  private onUp(e: PointerEvent, cancelled = false) {
    this.ids.delete(e.pointerId);
    const et = this.editTap;
    if (et) { this.cancelEdit(); if (!cancelled && Math.hypot(e.clientX - et.x, e.clientY - et.y) <= 10) et.start(); this.expDrag = false; this.buildDrag = false; this.controls.enabled = true; return; }
    if (this.expDrag) { this.expDrag = false; this.controls.enabled = true; return; }
    if (this.buildDrag) { this.buildDrag = false; this.controls.enabled = true; return; }
    if (this.pendF) { const moved = this.pendF.moved; this.pendF = null; this.controls.enabled = true; if (moved) { this.ejectCats(); this.emitFurn(); this.o.onEvent?.('move'); } return; }
    const pd = this.pending, d = this.down; this.down = null;
    const pb = this.pendBowl; this.pendBowl = null;
    if (pb && !pd && !cancelled && Math.hypot(e.clientX - pb.x, e.clientY - pb.y) < 10 && performance.now() - pb.t < 450) { swallowClick(); if (pb.k === 'r') { { const rid = this.radioOf(pb.room); if (rid) this.o.onRadio?.(rid); } } else if (pb.k === 'v') this.o.onVault?.(); else this.tapFridge(pb.id); return; }
    if (this.layout && !pd && d && !cancelled && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8 && this.selId) { this.selId = null; this.buildFOverlay(); this.o.onSelect(); return; } // toucher le sol : désélectionner
    if (pd) {
      clearTimeout(this.holdTimer);
      const wasHeld = !!this.held;
      if (this.held) this.drop(this.held);
      this.pending = null; this.controls.enabled = true;
      if (!wasHeld && !cancelled) {
        const now = performance.now(), lt = this.lastTap;
        if (lt && lt.id === pd.a.id && now - lt.t < 400) { this.lastTap = null; swallowClick(); this.o.onCat(pd.a.id); } // double toucher : la fiche
        else {                                                                                          // toucher : il se tourne vers toi
          const asleep = pd.a.wait > 0 && pd.a.act === 'sleep';
          this.lastTap = { id: pd.a.id, t: now }; this.faceCamera(pd.a);
          this.o.onEvent?.('pet'); if (asleep) this.o.onEvent?.('sleep');
        }
      }
      return;
    }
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
    this.ambT += dt; if (this.ambT > 0.5) { this.ambT = 0; this.applyAmbience(); this.drawClock(); }
    this.update(dt);
    this.candMat.opacity = 0.5 + 0.18 * Math.sin(this.t * 3.2);
    this.remCandMat.opacity = 0.5 + 0.15 * Math.sin(this.t * 3.2);
    // cadeaux : ils gigotent par à-coups (secousse + petit saut), le halo pulse, les étincelles montent en scintillant
    this.giftGroup.children.forEach((box) => {
      const sd = box.userData.seed as number, ph = (this.t * 0.8 + sd) % 2.6, shake = ph < 0.55 ? 1 - ph / 0.55 : 0;
      const m = box.getObjectByName('model'); if (m) { m.rotation.z = Math.sin(this.t * 28) * 0.28 * shake; m.rotation.x = Math.cos(this.t * 23) * 0.12 * shake; m.position.y = Math.sin(Math.min(1, ph / 0.35) * Math.PI) * 0.07 * (ph < 0.35 ? 1 : 0); }
      const gl = box.getObjectByName('glow') as THREE.Mesh | undefined;
      if (gl) { const p = 0.5 + 0.5 * Math.sin(this.t * 3 + sd); gl.scale.setScalar(0.85 + 0.25 * p); (gl.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.45 * p; }
      box.children.forEach((o) => {
        if (o.name !== 'star') return;
        const k = o.userData.k as number, u = (this.t * 0.45 + k / 3 + sd) % 1, a = k * 2.1 + sd + this.t * 0.6;
        o.position.set(Math.sin(a) * 0.2, 0.08 + u * 0.45, Math.cos(a) * 0.2);
        o.scale.setScalar(0.11 * Math.sin(u * Math.PI) * (0.75 + 0.25 * Math.sin(this.t * 9 + k)));
      });
    });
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
    // pièce au centre de l'écran : prévenir quand elle change (le catalogue d'« Agencer » en dépend)
    const cr = this.nearestRoom(t.x, t.z);
    if (cr !== this.lastRoom) { this.lastRoom = cr; this.o.onRoom?.(cr); }
    if (this.frame++ % 6 === 0) this.renderer.shadowMap.needsUpdate = true;   // seuls les murs et les meubles font de l'ombre : inutile à chaque image
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.loop);
  }
  /** Pour les tests : rooms, portes et positions des chats. */
  debug() { return { rooms: new Set(this.roomOf.values()).size, doors: this.doors.length, home: this.home, cats: [...this.agents.values()].map((a) => ({ x: +a.x.toFixed(2), z: +a.z.toFixed(2), room: this.roomAt(a.x, a.z) })) }; }
  /** Pour les tests : position à l'écran d'un point du sol. */
  screenOf(x: number, z: number) { const v = new THREE.Vector3(x, 0, z).project(this.camera), r = this.renderer.domElement.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; }
  /** Préparation en coulisses au démarrage : les programmes graphiques sont compilés avant la première visite du salon. */
  async warm() {
    cancelAnimationFrame(this.raf); this.ro.disconnect();
    try {
      await this.renderer.compileAsync(this.scene, this.camera);
      // une image pour les ombres et les textures, sauf si le vrai salon a déjà pris le moteur
      if (this.renderer.domElement.parentElement === this.o.container) { this.renderer.shadowMap.needsUpdate = true; this.renderer.render(this.scene, this.camera); }
    } catch { /* tant pis : la préparation se fera à la visite */ }
    this.dispose();
  }

  /** On quitte l'onglet : la maison reste en mémoire mais ne s'anime plus, et les modes d'édition sont refermés. */
  pause() {
    cancelAnimationFrame(this.raf); clearTimeout(this.holdTimer); this.ro.disconnect();
    if (this.expand || this.buildOn) this.setExpand(false);
    if (this.layout) this.setLayout(false);
  }
  /** Retour sur l'onglet (le conteneur est de nouveau à l'écran). */
  resume() {
    this.last = performance.now(); this.ambT = 99;
    this.ro.observe(this.o.container); this.resize(); this.renderer.shadowMap.needsUpdate = true;
    this.raf = requestAnimationFrame(this.loop);
  }

  dispose() {
    cancelAnimationFrame(this.raf); clearTimeout(this.holdTimer); this.ro.disconnect(); this.controls.dispose();
    this.off.abort();
    if (this.renderer.domElement.parentElement === this.o.container) this.renderer.domElement.remove();
    // le moteur reste : on libère seulement les formes et les images de cette visite
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh; m.geometry?.dispose?.();
      for (const x of m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []) (x as THREE.MeshStandardMaterial).map?.dispose();
    });
    this.sun.shadow.dispose(); this.renderer.renderLists.dispose();
  }
}
