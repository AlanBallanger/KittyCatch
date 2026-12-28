import './style.css';
import './theme.css';
import { catSVG, randomEyes } from './cat';
import { icon } from './icons';
import { catThumb, liveCat, ACCS, accOf, type Coat, type Face, type Body, type Traits } from './cat3d';
import { Garden3D, totalCost, type Gift, type BuildTool } from './garden3d';
import { houseOf, FLOORS, PAINTS, ownedStyles, totalArea, capacity, CAT_SPACE, bought, type House } from './rooms';
import { CATALOG, PRICE, defaultLayout, type Placed, type Kind } from './furniture';
import { analyzeCoat, PATTERNS, PATTERN_LABEL, DEFAULT_OPTS, type Pelage, type CoatOpts, type Pattern } from './coat';
import { FAMILIES, familyById, sampleImage, sampleAt, mix, lum, familyOf, hexToRgb, rgbToHsl } from './color';
import { suggestName } from './names';
import { unlockAudio, setMuted, sfx } from './meow';
import { BADGES, GROUPS, BADGE_REWARD, newlyEarned, done, type Ctx } from './badges';
import { ensureToday, applyEvent, questText, doneCount, untilReset, isCapture, QUEST_REWARD, type QType } from './quests';
import * as db from './store';
import { isCat, warmCatCheck } from './catcheck';
import { shareCat } from './share';
import { PLACES, placeById } from './places';
import { salonMusic, roomMusic, configure, patch as radioPatch, step as radioStep, seek as radioSeek, status as radioStatus, subscribe as radioSub, TRACKS, trackOf, newRadio, type Room as MRoom, type RadioState } from './music';
import { settle, levelsOf, levelOf, lastFed, bowlsOf, capOf, stockOf, CAPS, UPGRADE, REFILL, type NeedKind } from './needs';
import type { Cat, Meta } from './store';

type Tab = 'capture' | 'garden' | 'profile';
let pview: 'col' | 'bad' | 'qst' = 'col';
let qOpen = false;         // liste des quêtes dépliée sur l'écran Capturer (elle passe par-dessus la photo)
let lastNudge = 0;         // dernier petit rappel de quête dans le salon
let ecoTimer = 0;          // minuterie des pièces gagnées et des cadeaux (salon ouvert)
const REWARD_CAT = 20, REWARD_FAMILY = 40;

let tab: Tab = 'capture';
let cats: Cat[] = [];
let meta: Meta;
let stream: MediaStream | null = null;
let garden: Garden3D | null = null;
let arriving: string | null = null;
let expanding = false;
let arranging = false;
/** Outil du menu Agrandir : 'land' = agrandir le terrain, sinon construire. */
let expTool: 'land' | BuildTool = 'land';
const buildStyle: Record<'floor' | 'paint', string> = { floor: 'parquet', paint: 'creme' };
const WALL_PRICE = 5, DOOR_PRICE = 15;
/** Historique de construction (annuler / rétablir) : maison et Kittycoins avant chaque geste. */
let undoStack: { house: House; coins: number }[] = [], redoStack: { house: House; coins: number }[] = [], lastGesture = -1;
const urls = new Map<string, string>();

const $ = <T extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const photoUrl = (c: Cat) => { let u = urls.get(c.id); if (!u) { u = URL.createObjectURL(c.photo); urls.set(c.id, u); } return u; };
const COATS: [Coat, string][] = [['court', 'Court'], ['long', 'Long'], ['nu', 'Sans poil']];
const FACES: [Face, string][] = [['ronde', 'Ronde'], ['triangle', 'Triangulaire'], ['plate', 'Plate']];
const BODIES: [Body, string][] = [['trapu', 'Trapu'], ['moyen', 'Moyen'], ['fin', 'Fin'], ['costaud', 'Costaud']];
const traitsOf = (c: { coat?: Coat; face?: Face; body?: Body; pelage?: Pelage; acc?: string[] }): Traits => ({ coat: c.coat, face: c.face, body: c.body, pelage: c.pelage, acc: c.acc });
/** Coupe de peau : rose, avec des poils de la couleur du chat (aucun / courts / longs). */
/** Poil : une tête de face, où le poil se voit le mieux — court (petites pointes aux joues), long (crinière), sans poil (plis). */
const coatIcon = (k: Coat, _hex: string) => {
  const face = '<g fill="#fff"><circle cx="18.5" cy="25" r="2.2"/><circle cx="29.5" cy="25" r="2.2"/><path d="M22 30 h4 l-2 2.4 z" fill="#ff9fb4"/></g>';
  let back = '', ears = '<path d="M11 19 L10 6 L21 12 Z M37 19 L38 6 L27 12 Z"/>', head = '<circle cx="24" cy="25" r="13"/>', over = '';
  if (k === 'court') {
    head += '<path d="M11.5 26 l-3.5 1.5 l3 1.5 z M36.5 26 l3.5 1.5 l-3 1.5 z M11.8 30 l-3 2.2 l3.4 0.6 z M36.2 30 l3 2.2 l-3.4 0.6 z"/>';
  } else if (k === 'long') {
    // crinière : une couronne de touffes (plus pâle) derrière la tête, et des mèches dans les oreilles
    back = '<g opacity=".5">' + Array.from({ length: 11 }, (_, i) => { const ang = -Math.PI * 0.15 + (i / 10) * Math.PI * 1.3; return `<circle cx="${(24 + Math.cos(ang) * 15.5).toFixed(1)}" cy="${(27 + Math.sin(ang) * 13).toFixed(1)}" r="5.2"/>`; }).join('') + '</g>';
    over = '<g stroke="#fff" stroke-opacity=".8" stroke-width="1.3" stroke-linecap="round" fill="none"><path d="M13 15 l-1.2 -4 M14.5 14 l0 -3.6 M35 15 l1.2 -4 M33.5 14 l0 -3.6"/></g>';
  } else {
    ears = '<path d="M12 18 L7 1 L22 11 Z M36 18 L41 1 L26 11 Z"/>';
    over = '<g stroke="#fff" stroke-opacity=".8" stroke-width="1.3" stroke-linecap="round" fill="none"><path d="M19 15.5 q5 -2.4 10 0 M20.5 18.5 q3.5 -1.8 7 0"/></g>';
  }
  return `<svg viewBox="0 0 48 44" width="60" height="44"><g fill="currentColor">${back}${ears}${head}</g>${over}${face}</svg>`;
};
/** Rubrique Accessoires : une tête de chat coiffée d'un nœud. */
const accIcon = '<svg viewBox="0 0 48 44" width="34" height="32"><g fill="currentColor"><path d="M10 22 L9 8 L21 16 Z M38 22 L39 8 L27 16 Z"/><circle cx="24" cy="28" r="13.5"/></g><g fill="#fff"><circle cx="19" cy="28" r="2.2"/><circle cx="29" cy="28" r="2.2"/></g><g fill="#ff5d5d" stroke="#3a2018" stroke-width="2.2" stroke-linejoin="round"><path d="M31 12 L21 5 Q19 12 21 19 Z M31 12 L41 5 Q43 12 41 19 Z"/><circle cx="31" cy="12" r="4"/></g></svg>';
/** Silhouettes de profil pour le corps. */
const bodyIcon = (k: Body) => {
  const P = { trapu: { rx: 11, ry: 8, lh: 4, lw: 3.4, hx: 33, hy: 13, hr: 6 }, moyen: { rx: 12, ry: 6.5, lh: 8, lw: 2.8, hx: 35, hy: 12, hr: 5.5 }, fin: { rx: 14, ry: 5, lh: 12, lw: 2.2, hx: 38, hy: 10, hr: 5 }, costaud: { rx: 14, ry: 9, lh: 6, lw: 4.4, hx: 37, hy: 11, hr: 7 } }[k];
  const by = 32 - P.lh - P.ry, cx = 24;
  const legs = [-0.6, -0.25, 0.3, 0.65].map((f) => `<rect x="${cx + f * P.rx - P.lw / 2}" y="${by + P.ry - 2}" width="${P.lw}" height="${P.lh + 2}" rx="1.2"/>`).join('');
  return `<svg viewBox="0 0 52 36" width="64" height="44" fill="currentColor"><ellipse cx="${cx}" cy="${by}" rx="${P.rx}" ry="${P.ry}"/>${legs}<circle cx="${P.hx}" cy="${by - P.ry + 3 + (P.hy - 12)}" r="${P.hr}"/><path d="M${P.hx - 4} ${by - P.ry - 1} l1.5 -6 l3.5 3 z M${P.hx + 1} ${by - P.ry - 3} l3.5 -4 l1.5 5 z"/><path d="M${cx - P.rx + 1} ${by - 1} q-8 -2 -8 -10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;
};
/** Têtes de face. */
const faceIcon = (k: Face) => {
  const shape = k === 'ronde' ? '<circle cx="24" cy="24" r="14"/>' : k === 'triangle' ? '<path d="M24 41 L9 21 Q8 15 12 13 L36 13 Q40 15 39 21 Z"/>' : '<rect x="7" y="14" width="34" height="22" rx="11"/>';
  const ears = k === 'triangle' ? '<path d="M9 22 L7 4 L21 13 Z M39 22 L41 4 L27 13 Z"/>' : '<path d="M11 18 L10 6 L21 12 Z M37 18 L38 6 L27 12 Z"/>';
  const ey = k === 'plate' ? 27 : 23, nz = k === 'plate' ? 30 : k === 'triangle' ? 33 : 29;
  return `<svg viewBox="0 0 48 44" width="60" height="44"><g fill="currentColor">${ears}${shape}</g><g fill="#fff"><circle cx="${k === 'plate' ? 16 : 18}" cy="${ey}" r="2.2"/><circle cx="${k === 'plate' ? 32 : 30}" cy="${ey}" r="2.2"/><path d="M22 ${nz} h4 l-2 2.4 z" fill="#ff9fb4"/></g></svg>`;
};
/** Poil, corps et tête : une ligne par réglage (nom + choix actuel à gauche, icônes à droite). */
const prow = <T extends string>(title: string, k: 'coat' | 'body' | 'face', list: readonly (readonly [T, string])[], cur: T, icon: (v: T) => string) => `
  <div class="prow"><div class="pl"><h4>${title}</h4><b data-cur="${k}">${list.find(([v]) => v === cur)?.[1] ?? ''}</b></div>
    <div class="ptiles">${list.map(([v, l]) => `<button type="button" class="opt ptile ${v === cur ? 'on' : ''}" data-${k}="${v}" data-label="${l}" aria-label="${l}">${icon(v)}</button>`).join('')}</div></div>`;
const picker = (coat: Coat, face: Face, body: Body, hex: string) =>
  prow('Poil', 'coat', COATS, coat, (v) => coatIcon(v, hex)) + prow('Corps', 'body', BODIES, body, bodyIcon) + prow('Tête', 'face', FACES, face, faceIcon);
function bindPicker(root: ParentNode, onChange: (v: { coat?: Coat; face?: Face; body?: Body }) => void) {
  root.querySelectorAll<HTMLButtonElement>('.opt').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.coat ? 'coat' : b.dataset.body ? 'body' : 'face';
    root.querySelectorAll<HTMLButtonElement>(`.opt[data-${k}]`).forEach((x) => x.classList.toggle('on', x === b));
    const cur = root.querySelector(`[data-cur="${k}"]`); if (cur) cur.textContent = b.dataset.label ?? '';
    onChange({ [k]: b.dataset[k] } as { coat?: Coat; face?: Face; body?: Body });
  }));
}
const trashIcon = icon('Trash2', 24, 2.2);
const shareIcon = icon('Share2', 24, 2.2);
const pad = (n: number) => String(n);
/** Chat 3D en image (miniature) ; retombe sur le chat SVG si WebGL est indisponible. */
/** Portraits pas encore calculés : l'écran s'affiche d'abord, puis ils sont rendus un par un. */
const thumbQueue: { id: number; args: Parameters<typeof catThumb> }[] = [];
let thumbSeq = 0, thumbBusy = false;
function nextThumb() {
  const job = thumbQueue.shift(); if (!job) { thumbBusy = false; return; }
  const img = document.querySelector<HTMLImageElement>(`img[data-thumb="${job.id}"]`);
  if (img) { const u = catThumb(...job.args); if (u) { img.src = u; img.removeAttribute('data-thumb'); img.classList.remove('wait'); } }
  setTimeout(nextThumb, img ? 16 : 0);
}
const TILE = 180;
function laterImg(hex: string, eyes: string, silhouette = false, traits?: Traits, size?: number) {
  const args: Parameters<typeof catThumb> = [hex, eyes, { silhouette, traits, noBase: false, crop: false, yaw: 0, size }];
  const ready = catThumb(args[0], args[1], { ...args[2], cachedOnly: true });
  if (ready) return `<img class="cat3" src="${ready}" alt="" />`;
  thumbQueue.push({ id: ++thumbSeq, args });
  if (!thumbBusy) { thumbBusy = true; requestAnimationFrame(() => setTimeout(nextThumb, 0)); }
  return `<img class="cat3 wait" data-thumb="${thumbSeq}" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" alt="" />`;
}
const catImg = (hex: string, eyes: string, size?: number, silhouette = false, traits?: Traits, noBase = false, crop = false, yaw = 0) => {
  const u = catThumb(hex, eyes, { silhouette, traits, noBase, crop, yaw });
  return u ? `<img class="cat3" src="${u}" alt=""${size && !crop ? ` width="${size}" height="${size}"` : ''} />` : catSVG(hex, eyes, { size });
};
/** Pièce : disque doré avec une empreinte de patte (gros coussinet + 4 doigts, lisible même tout petit). */
const coinIcon = '<svg class="coin" viewBox="0 0 20 20"><circle cx="10" cy="10" r="9" fill="#ffc83d" stroke="#e09a1a" stroke-width="1.5"/><g fill="#d98a12"><ellipse cx="10" cy="12.6" rx="3.4" ry="2.8"/><circle cx="5.9" cy="8.9" r="1.45"/><circle cx="8.4" cy="6.4" r="1.5"/><circle cx="11.6" cy="6.4" r="1.5"/><circle cx="14.1" cy="8.9" r="1.45"/></g></svg>';

const icons = {
  // barre du bas : icônes maison, douces et arrondies, avec des oreilles de chat
  capture: '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path class="fl" d="M7.5 9.2 7 4.8l3.6 2.6M20.5 9.2 21 4.8l-3.6 2.6" fill="currentColor"/><rect class="fl" x="3.5" y="8.5" width="21" height="15" rx="5" fill="currentColor"/><circle cx="14" cy="16" r="4.6" fill="#fff"/><circle cx="14" cy="16" r="2" fill="currentColor" stroke="none"/><circle cx="15.3" cy="14.6" r=".8" fill="#fff" stroke="none"/><circle cx="20.6" cy="11.8" r="1" fill="currentColor" stroke="none"/></svg>',
  garden: '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path class="fl" d="M4.5 13.2 9 7.6 8.6 3.8l3.4 2.1L14 3.6l2 2.3 3.4-2.1-.4 3.8 4.5 5.6V22a2.5 2.5 0 0 1-2.5 2.5h-14A2.5 2.5 0 0 1 4.5 22z" fill="currentColor"/><path d="M11 24.5v-4.2a3 3 0 0 1 6 0v4.2" fill="#fff"/><path d="M14 15.6c-.9-1.3-3-.7-2.6.9.3 1.1 2.6 2.4 2.6 2.4s2.3-1.3 2.6-2.4c.4-1.6-1.7-2.2-2.6-.9z" fill="currentColor" stroke="none"/></svg>',
  profile: '<svg viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path class="fl" d="M6 12.5 5.2 4.6l6 3.6a12 12 0 0 1 5.6 0l6-3.6-.8 7.9a9 9 0 0 1 1 4.1c0 4.8-4.3 7.9-9 7.9s-9-3.1-9-7.9a9 9 0 0 1 1-4.1z" fill="currentColor"/><circle cx="10.6" cy="15.4" r="1.4" fill="currentColor" stroke="none"/><circle cx="17.4" cy="15.4" r="1.4" fill="currentColor" stroke="none"/><path d="M13 18.6h2l-1 1.2z" fill="currentColor"/><path d="M3 17.5l4 .6M3.4 20.6l3.8-.8M25 17.5l-4 .6M24.6 20.6l-3.8-.8" stroke-width="1.5"/></svg>',
  gallery: icon('Images', 24, 2),
  dice: icon('Dices', 24, 2),
};

// ---------- cadre ----------
function renderShell() {
  $('#app').innerHTML = `
    <header class="top"><h1 class="logo" aria-label="Kittycatch"><svg class="mark" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><path d="M4 12V7a3 3 0 0 1 3-3h5M28 4h5a3 3 0 0 1 3 3v5M36 28v5a3 3 0 0 1-3 3h-5M12 36H7a3 3 0 0 1-3-3v-5" stroke="#4a3a3d" stroke-width="3.2" fill="none" stroke-linecap="round"/><path d="M10 20 L9.5 7.5 L18 13 Z M30 20 L30.5 7.5 L22 13 Z" fill="#f27d55"/><path d="M11.6 17 L11.4 11 L15.6 13.8 Z M28.4 17 L28.6 11 L24.4 13.8 Z" fill="#ffc2b0"/><circle cx="20" cy="22.5" r="10.5" fill="#ff9a76"/><circle cx="16.3" cy="21.5" r="1.8" fill="#4a3a3d"/><circle cx="23.7" cy="21.5" r="1.8" fill="#4a3a3d"/><path d="M18.8 25.2 h2.4 l-1.2 1.5 z" fill="#d9536f"/><circle cx="13.4" cy="25.6" r="1.7" fill="#ffc2b0" opacity=".9"/><circle cx="26.6" cy="25.6" r="1.7" fill="#ffc2b0" opacity=".9"/></svg></h1><div class="slot" id="slot"></div><div class="coins" id="coins"></div></header>
    <main id="screen"></main>
    <nav class="tabs">
      ${(['profile', 'capture', 'garden'] as Tab[]).map((t) => `<button data-tab="${t}" aria-label="${{ capture: 'Capturer', garden: 'Salon', profile: 'Profil' }[t]}">${icons[t]}</button>`).join('')}
    </nav>`;
  document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) => b.addEventListener('click', () => {
    const t = b.dataset.tab as Tab;
    // déjà sur Capturer : le gros bouton du milieu EST le déclencheur
    if (t === 'capture' && tab === 'capture') { (document.querySelector<HTMLElement>('.shutter input') ?? document.querySelector<HTMLElement>('.shutter'))?.click(); return; }
    go(t);
  }));
  updateHeader();
}
function updateHeader() {
  $('#coins').innerHTML = `${coinIcon}<b>${meta.coins}</b>`;
  document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
}
function go(t: Tab) { if (t !== tab) sfx('tap', { gain: 0.5 }); tab = t; syncQuests(); stopCamera(); clearInterval(ecoTimer); salonMusic(false); parkGarden(); updateHeader(); renderScreen(); }
function renderScreen() {
  $('#screen').classList.remove('full'); $('#app').classList.remove('immersive');
  // à droite du logo : les quêtes (Capturer), le bandeau du profil (Profil), ou les pièces (Salon)
  $('#slot').innerHTML = ''; $('#app').dataset.tab = tab;
  if (tab === 'capture') renderCapture();
  else if (tab === 'garden') renderGarden();
  else renderProfile();
}

// ---------- capture ----------
/** Couleurs des 3 chats de test (roux, gris, noir). */
const TEST_CATS = ['#d9823a', '#8f949c', '#2b2627'];
/** Fabrique une photo de test : un chat de la couleur demandée (légèrement variée) au centre, sur un fond de rue. */
function testPhoto(hex: string): Promise<File | null> {
  const c = document.createElement('canvas'); c.width = c.height = 640; const g = c.getContext('2d')!;
  g.fillStyle = '#7d8a74'; g.fillRect(0, 0, 640, 640); g.fillStyle = '#9aa090'; g.fillRect(0, 430, 640, 210);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},.06)`; g.fillRect(Math.random() * 640, Math.random() * 640, 14, 14); }
  const j = (v: number) => Math.max(0, Math.min(255, v + Math.round((Math.random() - 0.5) * 30)));
  const n = parseInt(hex.slice(1), 16), col = `rgb(${j(n >> 16)},${j((n >> 8) & 255)},${j(n & 255)})`;
  g.fillStyle = col;
  g.beginPath(); g.ellipse(320, 380, 150, 105, 0, 0, Math.PI * 2); g.fill();          // corps
  g.beginPath(); g.ellipse(320, 235, 95, 85, 0, 0, Math.PI * 2); g.fill();            // tête
  g.beginPath(); g.moveTo(240, 200); g.lineTo(255, 115); g.lineTo(300, 170); g.moveTo(400, 200); g.lineTo(385, 115); g.lineTo(340, 170); g.fill();   // oreilles
  g.lineWidth = 34; g.lineCap = 'round'; g.strokeStyle = col; g.beginPath(); g.moveTo(455, 410); g.quadraticCurveTo(560, 380, 520, 270); g.stroke();   // queue
  g.fillStyle = '#e9d36a'; [285, 355].forEach((x) => { g.beginPath(); g.ellipse(x, 230, 13, 16, 0, 0, Math.PI * 2); g.fill(); });
  return new Promise((res) => c.toBlob((b) => res(b ? new File([b], 'chat-test.jpg', { type: 'image/jpeg' }) : null), 'image/jpeg', 0.9));
}
function stopCamera() { stream?.getTracks().forEach((t) => t.stop()); stream = null; }

function renderCapture() {
  $('#screen').innerHTML = `
    <section class="capture">
      <div class="viewfinder" id="vf">
        <video id="video" autoplay playsinline muted></video>
        <div class="guide"></div>
        <p class="hint">Place le chat au centre</p>
      </div>
      <div class="testpills" aria-label="Chats de test">${TEST_CATS.map((t, i) => `<button class="tpill" data-test="${i}" style="--c:${t}" aria-label="Chat de test"></button>`).join('')}</div>
      <div class="controls">
        <label class="round" title="Galerie">${icons.gallery}<input id="pick" type="file" accept="image/*" hidden /></label>
        <button class="shutter" id="shutter" aria-label="Prendre la photo"></button>
        <span class="round ghosted"></span>
      </div>
    </section>`;
  $('#slot').innerHTML = '<div class="qstrip" id="qstrip"></div>';
  updateQuestStrip();
  $<HTMLInputElement>('#pick').addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) newCat(f);
  });
  // pastilles de test : une fausse photo de chat (silhouette colorée sur fond de rue) passe dans le même circuit qu'une vraie
  document.querySelectorAll<HTMLButtonElement>('[data-test]').forEach((b) => b.addEventListener('click', () => {
    void testPhoto(TEST_CATS[Number(b.dataset.test)]).then((f) => { if (f) newCat(f, true); });
  }));
  startCamera();
  warmCatCheck();
}

function cameraProblem(e: unknown): string {
  const name = (e as { name?: string })?.name ?? '';
  const ua = navigator.userAgent;
  if (!window.isSecureContext) return 'La caméra exige une connexion sécurisée (https).';
  if (/FBAN|FBAV|Instagram|Snapchat|TikTok|Line\/|MicroMessenger|; wv\)/i.test(ua)) return 'Tu es dans le navigateur intégré d’une autre app. Ouvre le lien dans Chrome.';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'L’accès à la caméra est refusé. Autorise-la : cadenas à côté de l’adresse, puis Autorisations, puis Caméra.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Aucune caméra détectée sur cet appareil.';
  if (name === 'NotReadableError' || name === 'AbortError') return 'La caméra est utilisée par une autre app. Ferme-la puis réessaie.';
  return 'Caméra indisponible dans ce navigateur.';
}

async function openStream(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no api'), { name: 'NotSupportedError' });
  const tries: MediaStreamConstraints[] = [
    { video: { facingMode: { ideal: 'environment' } }, audio: false },
    { video: true, audio: false },
  ];
  let err: unknown;
  for (const c of tries) {
    try { return await navigator.mediaDevices.getUserMedia(c); }
    catch (e) { err = e; const n = (e as { name?: string }).name; if (n === 'NotAllowedError' || n === 'SecurityError') break; }
  }
  throw err;
}

async function startCamera() {
  const vf = $('#vf');
  try {
    const s = await openStream();
    if (tab !== 'capture') { s.getTracks().forEach((t) => t.stop()); return; }
    stream = s;
    const v = $<HTMLVideoElement>('#video');
    v.srcObject = s;
    v.play().catch(() => {});
    $('#shutter').addEventListener('click', () => {
      if (!v.videoWidth) return;
      const k = Math.min(1, 1024 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas');
      c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
      c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((b) => b && newCat(b), 'image/jpeg', 0.85);
    });
  } catch (e) {
    vf.innerHTML = `<div class="nocam"><div class="nocam-cat">${catImg('#e8b27a', '#7ccf6a', 110)}</div><p>${cameraProblem(e)}</p><p class="alt">Tu peux aussi prendre la photo avec l’appareil du téléphone : touche le gros bouton.</p><button class="retry" id="retry">Réessayer la caméra</button></div>`;
    $('#retry').addEventListener('click', () => renderCapture());
    const sh = $('#shutter');
    sh.replaceWith(Object.assign(document.createElement('label'), { className: 'shutter', innerHTML: '<input type="file" accept="image/*" capture="environment" hidden />' }));
    $<HTMLInputElement>('.shutter input').addEventListener('change', (ev) => {
      const f = (ev.target as HTMLInputElement).files?.[0];
      if (f) newCat(f);
    });
  }
}

// ---------- nouvelle capture ----------
const NOCAT_ICON = '<svg viewBox="0 0 64 64" width="64" height="64" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 26 14 10l12 8h12l12-8-2 16c2 3 3 7 3 10 0 11-9 18-19 18S13 47 13 36c0-3 1-7 3-10Z"/><circle cx="25" cy="34" r="1.8" fill="currentColor"/><circle cx="39" cy="34" r="1.8" fill="currentColor"/><path d="M8 8l48 48"/></svg>';

/** Écran « pas de chat » : reprendre la photo, ou la garder quand même (le détecteur peut se tromper). */
function noCat(snap: string): Promise<boolean> {
  return new Promise((res) => {
    const m = $('#modal');
    m.innerHTML = `<div class="overlay"><img class="snap" src="${snap}" alt="" /><div class="sheet nocat"><div class="nocat-ico">${NOCAT_ICON}</div><h2>Pas de chat ?</h2>
      <div class="row growrow"><button class="opt big2" id="keep">C’est un chat</button><button class="primary go" id="again">Reprendre</button></div></div></div>`;
    $('#again').addEventListener('click', () => { m.innerHTML = ''; res(false); });
    $('#keep').addEventListener('click', () => res(true));
  });
}

async function newCat(blob: Blob, skipCheck = false) {
  stopCamera();
  const m = $('#modal');
  const snap = URL.createObjectURL(blob);   // la photo reste visible derrière la feuille (la caméra est déjà coupée)
  m.innerHTML = `<div class="overlay"><img class="snap" src="${snap}" alt="" /><div class="sheet"><p class="loading">Analyse…</p></div></div>`;
  // le contrôle « est-ce un chat ? » et la couleur du pelage se calculent en même temps
  const [verdict, sampled] = await Promise.all([
    skipCheck ? Promise.resolve(true) : isCat(blob, 3000),
    sampleImage(blob).catch(() => null),
  ]);
  const keep = verdict !== false || await noCat(snap);
  URL.revokeObjectURL(snap);
  if (!keep) { renderScreen(); return; }
  if (!sampled) { m.innerHTML = ''; toast('Image illisible, réessaie.'); renderScreen(); return; }
  const s = { ...sampled };
  let name = suggestName(s.family, cats.map((c) => c.name));
  const eyes = randomEyes();
  const url = URL.createObjectURL(s.thumb);
  let fam = familyById(s.family), fresh = !meta.families.includes(s.family);
  const num = meta.nextNum;
  m.innerHTML = `
    <div class="overlay"><div class="sheet detail">
      <div class="shot" id="shot"><img src="${url}" alt="" /><div class="guide"></div><i class="aim" id="aim" style="left:50%;top:50%"><svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"><circle cx="16" cy="16" r="9"/><path d="M16 2v6M16 24v6M2 16h6M24 16h6"/></svg></i></div>
      <div class="found big">
        <div class="mini">${catImg(s.hex, eyes, 170, false, undefined, false, true)}</div>
        <div class="finfo">
          <span class="inline"><input id="nm" maxlength="20" value="${esc(name)}" aria-label="Nom" /><button class="icon" id="dice" aria-label="Autre nom">${icons.dice}</button></span>
          <div class="fcoat" id="fcoat"><span class="swatch" style="background:${s.hex}"></span><b>Pelage ${fam.label}</b></div>
          <div class="fmeta" id="fmeta"><small>n° ${pad(num)}</small>${fresh ? '<em class="new">Nouvelle couleur !</em>' : ''}</div>
        </div>
      </div>
      ${meta.debugCoat ? '<div class="coatdbg" id="coatdbg"><p class="loading">Analyse…</p></div>' : ''}
      <div id="traits">${picker('court', 'ronde', 'moyen', s.hex)}</div>
      <div class="dbar">${outCats().length >= capacity(meta)
        ? `<button class="primary full" id="add" disabled>${HOUSE_ICON} Maison pleine · ${outCats().length}/${capacity(meta)}</button>`
        : `<button class="primary" id="add">Ajouter · +${REWARD_CAT + (fresh ? REWARD_FAMILY : 0)} ${coinIcon}</button>`}<button class="danger trash neutral" id="cancel" aria-label="Annuler"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    </div></div>`;
  const input = $<HTMLInputElement>('#nm');
  let coat: Coat = 'court', face: Face = 'ronde', body: Body = 'moyen';
  let pelage: Pelage | undefined, copts: CoatOpts = { ...DEFAULT_OPTS }, cseed = { fx: 0.5, fy: 0.5 }, cregion: { fx: number; fy: number }[] | undefined;
  const traits = (): Traits => ({ coat, face, body, pelage });
  const showMini = () => { $('.found .mini').innerHTML = catImg(s.hex, eyes, 170, false, traits(), false, true); };
  /** Lit la robe sur la photo ; en mode analyse, détaille ce que l'algorithme a vu et laisse régler les seuils. */
  const readCoat = async () => {
    const r = await analyzeCoat(s.thumb, cseed, copts, cregion); pelage = r.pelage; showMini();
    const box = document.getElementById('coatdbg'); if (!box) return;
    const sc = r.scores;
    box.innerHTML = `<canvas id="cdcv" width="${r.overlay.width}" height="${r.overlay.height}"></canvas>
      <div class="cdpal">${r.pelage.colors.map((c, i) => `<span><i style="background:${c}"></i>${Math.round(r.pelage.shares[i] * 100)}%</span>`).join('')}</div>
      <div class="cdsel">${PATTERNS.map((k) => `<button data-k="${k}" class="${r.pelage.kind === k ? 'on' : ''}">${PATTERN_LABEL[k]}</button>`).join('')}</div>
      <p class="cdinfo">${r.fallback ? 'chat non isolé (zone centrale) · ' : ''}zone ${Math.round(r.maskShare * 100)} % · couleurs ${sc.couleurs} · dominante ${Math.round(sc.dominante * 100)} % · blanc ${Math.round(sc.blanc * 100)} % · rayures ${sc.rayures.toFixed(1)} · plaques ${sc.plaques}</p>
      <label class="cdr">Fond <input type="range" id="cdtol" min="6" max="40" value="${copts.tol}" /><b>${copts.tol}</b></label>
      <label class="cdr">Couleurs <input type="range" id="cdk" min="1" max="6" value="${copts.k}" /><b>${copts.k}</b></label>`;
    (document.getElementById('cdcv') as HTMLCanvasElement).getContext('2d')!.drawImage(r.overlay, 0, 0);
    box.querySelectorAll<HTMLButtonElement>('[data-k]').forEach((b) => b.addEventListener('click', () => { pelage = { ...pelage!, kind: b.dataset.k as Pattern }; showMini(); box.querySelectorAll('[data-k]').forEach((x) => x.classList.toggle('on', x === b)); }));
    box.querySelector('#cdtol')!.addEventListener('change', (e) => { copts = { ...copts, tol: +(e.target as HTMLInputElement).value }; void readCoat(); });
    box.querySelector('#cdk')!.addEventListener('change', (e) => { copts = { ...copts, k: +(e.target as HTMLInputElement).value }; void readCoat(); });
  };
  void readCoat();
  const bindTraits = () => bindPicker($('#traits'), (v) => { coat = v.coat ?? coat; face = v.face ?? face; body = v.body ?? body; showMini(); });
  bindTraits();
  // toucher la photo : on mesure la couleur du pelage à cet endroit (le fond ne fausse plus le résultat)
  let aimBusy = false, lassoed = false;
  /** Rectangle réellement occupé par la photo (« contain » dans son cadre), pour passer des pixels aux fractions de l'image. */
  const imgRect = () => {
    const el = $<HTMLImageElement>('#shot img'), box = el.getBoundingClientRect();
    const k = Math.min(box.width / el.naturalWidth, box.height / el.naturalHeight), iw = el.naturalWidth * k, ih = el.naturalHeight * k;
    return { ix: box.left + (box.width - iw) / 2, iy: box.top + (box.height - ih) / 2, iw, ih };
  };
  /** Nouvelle couleur de pelage (toucher ou zone entourée) : nom, famille, fiche et motif suivent. */
  const applyCoat = (hex: string, family: string) => {
    const auto = input.value === name;
    s.hex = hex;
    if (family !== s.family) { s.family = family; fam = familyById(family); fresh = !meta.families.includes(family); if (auto) { name = suggestName(s.family, cats.map((c) => c.name)); input.value = name; } }
    $('#fcoat').innerHTML = `<span class="swatch" style="background:${s.hex}"></span><b>Pelage ${fam.label}</b>`;
    $('#fmeta').innerHTML = `<small>n° ${pad(num)}</small>${fresh ? '<em class="new">Nouvelle couleur !</em>' : ''}`;
    $('#traits').innerHTML = picker(coat, face, body, s.hex); bindTraits();
    const add = document.getElementById('add'); if (add && !add.hasAttribute('disabled')) add.innerHTML = `Ajouter · +${REWARD_CAT + (fresh ? REWARD_FAMILY : 0)} ${coinIcon}`;
    sfx('tap', { gain: 0.4 });
  };
  // entourer le chat au doigt : la zone dessinée remplace la devinette du fond
  const lasso = document.createElement('canvas'); lasso.className = 'lasso'; $('#shot').appendChild(lasso);
  const lctx = () => { const sh = $('#shot').getBoundingClientRect(); if (lasso.width !== Math.round(sh.width) || lasso.height !== Math.round(sh.height)) { lasso.width = Math.round(sh.width); lasso.height = Math.round(sh.height); } return lasso.getContext('2d')!; };
  const clearLasso = () => { lctx().clearRect(0, 0, lasso.width, lasso.height); };
  let path: { x: number; y: number }[] = [];
  const drawPath = (closed: boolean) => {
    const g = lctx(); g.clearRect(0, 0, lasso.width, lasso.height); if (path.length < 2) return;
    g.beginPath(); path.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); if (closed) g.closePath();
    if (closed) { g.fillStyle = 'rgba(255,255,255,.18)'; g.fill(); }
    g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = 'rgba(40,30,30,.7)'; g.lineWidth = 6; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.setLineDash(closed ? [] : [8, 6]); g.stroke(); g.setLineDash([]);
  };
  const shotEl = $('#shot'), pt = (e: PointerEvent) => { const sh = shotEl.getBoundingClientRect(); return { x: e.clientX - sh.left, y: e.clientY - sh.top }; };
  shotEl.addEventListener('dragstart', (e) => e.preventDefault());
  shotEl.addEventListener('pointerdown', (e) => { path = [pt(e)]; lassoed = false; try { shotEl.setPointerCapture(e.pointerId); } catch { /* ignore */ } });
  shotEl.addEventListener('pointermove', (e) => { if (!path.length) return; const q = pt(e), l = path[path.length - 1]; if (Math.hypot(q.x - l.x, q.y - l.y) > 3) { path.push(q); drawPath(false); } });
  const endLasso = async () => {
    const pts = path; path = [];
    const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y), span = pts.length > 5 ? Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) : 0;
    if (span < 28) { clearLasso(); return; }   // simple toucher : on laisse le clic faire
    lassoed = true; path = pts; drawPath(true); path = [];
    const { ix, iy, iw, ih } = imgRect(), sh = shotEl.getBoundingClientRect();
    cregion = pts.map((q) => ({ fx: Math.min(1, Math.max(0, (q.x + sh.left - ix) / iw)), fy: Math.min(1, Math.max(0, (q.y + sh.top - iy) / ih)) }));
    cseed = { fx: cregion.reduce((a, q) => a + q.fx, 0) / cregion.length, fy: cregion.reduce((a, q) => a + q.fy, 0) / cregion.length };
    const r = await analyzeCoat(s.thumb, cseed, copts, cregion); pelage = r.pelage;
    // famille : la couleur la plus vive parmi celles qui comptent (le blanc et les ombres grises ne décident pas)
    const cand = r.pelage.colors.map((c, i) => ({ c, sat: rgbToHsl(hexToRgb(c))[1], sh: r.pelage.shares[i] })).filter((q) => q.sh >= 0.15);
    const hx = (cand.length ? cand.reduce((a, q) => (q.sat > a.sat ? q : a)) : { c: r.pelage.colors[0] }).c;
    applyCoat(hx, familyOf(hexToRgb(hx))); void readCoat();
  };
  shotEl.addEventListener('pointerup', () => void endLasso());
  shotEl.addEventListener('pointercancel', () => { path = []; clearLasso(); });
  // toucher la photo : on mesure la couleur du pelage à cet endroit (le fond ne fausse plus le résultat)
  shotEl.addEventListener('click', async (e) => {
    if (lassoed) { lassoed = false; return; }
    const { ix, iy, iw, ih } = imgRect(), sh = shotEl.getBoundingClientRect();
    const fx = (e.clientX - ix) / iw, fy = (e.clientY - iy) / ih;
    if (aimBusy || fx < 0 || fx > 1 || fy < 0 || fy > 1) return;
    aimBusy = true; cregion = undefined; clearLasso();
    const aim = $('#aim'); aim.style.left = `${e.clientX - sh.left}px`; aim.style.top = `${e.clientY - sh.top}px`;
    try {
      const r = await sampleAt(s.thumb, fx, fy);
      cseed = { fx, fy }; applyCoat(r.hex, r.family); void readCoat();
    } finally { aimBusy = false; }
  });
  $('#dice').addEventListener('click', () => { name = suggestName(s.family, cats.map((c) => c.name), input.value); input.value = name; });
  $('#cancel').addEventListener('click', () => { URL.revokeObjectURL(url); m.innerHTML = ''; renderScreen(); });
  $('#add').addEventListener('click', async () => {
    if (outCats().length >= capacity(meta)) return;   // un chat a besoin de CAT_SPACE m² : maison pleine
    unlockAudio();
    const cat: Cat = { id: crypto.randomUUID?.() ?? String(Date.now() + Math.random()), num, name: input.value.trim() || name, hex: s.hex, family: s.family, eyes, photo: s.thumb, date: Date.now(), coat, face, body, pelage };
    const gain = REWARD_CAT + (fresh ? REWARD_FAMILY : 0);
    meta = { ...meta, coins: meta.coins + gain, nextNum: num + 1, families: fresh ? [...meta.families, s.family] : meta.families };
    cats.push(cat);
    await db.putCat(cat); await db.setMeta(meta);
    URL.revokeObjectURL(url);
    void quest([['cap'], ['fam', s.family], ['coat', coat], ['body', body]]);
    celebrate(cat, gain, fresh);
  });
}

/** Le chat tombe dans une boîte en carton, qui se ferme et file vers l'onglet Salon, où elle s'ouvre. */
async function celebrate(cat: Cat, gain: number, fresh: boolean) {
  updateHeader();
  const m = $('#modal');
  const arrive = () => { m.innerHTML = ''; arriving = cat.id; go('garden'); void awardBadges(); };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('animate' in HTMLElement.prototype)) { arrive(); return; }
  m.innerHTML = `<div class="overlay center boxfx" id="boxfx">
    <div class="bxcap" id="bxcap"><b>${esc(cat.name)}</b><span>+${gain} ${coinIcon}${fresh ? ' · nouvelle couleur !' : ''}</span></div>
    <div class="bx" id="bx">
      <div class="bx-in"></div>
      <div class="bx-cat" id="bxcat">${catImg(cat.hex, cat.eyes, 150, false, traitsOf(cat))}</div>
      <div class="bx-flap l" id="fl"></div><div class="bx-flap r" id="fr"></div>
      <div class="bx-front"><i class="tape" id="tape"></i><em>Kittycatch</em></div>
    </div></div>`;
  const A = (el: Element, k: Keyframe[], o: KeyframeAnimationOptions) => el.animate(k, { fill: 'forwards', ...o }).finished;
  try {
    const bx = $('#bx'), fl = $('#fl'), fr = $('#fr');
    await A(bx, [{ transform: 'scale(.2) translateY(60px)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 1 }], { duration: 220, easing: 'ease-out' });
    await A($('#bxcat'), [{ transform: 'translateY(0)' }, { transform: 'translateY(154px)' }], { duration: 300, easing: 'cubic-bezier(.4,0,.9,.6)' });
    await Promise.all([
      A(fl, [{ transform: 'rotate(-115deg)' }, { transform: 'rotate(0deg)' }], { duration: 160, easing: 'ease-in' }),
      A(fr, [{ transform: 'rotate(115deg)' }, { transform: 'rotate(0deg)' }], { duration: 160, easing: 'ease-in' }),
    ]);
    await A($('#tape'), [{ opacity: 0, transform: 'translateX(-50%) scaleY(0)' }, { opacity: 1, transform: 'translateX(-50%) scaleY(1)' }], { duration: 90 });
    await A(bx, [{ transform: 'rotate(0)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(4deg)' }, { transform: 'rotate(0)' }], { duration: 150 });
    A($('#bxcap'), [{ opacity: 1 }, { opacity: 0 }], { duration: 300 });
    const to = document.querySelector('.tabs button[data-tab=garden]')!.getBoundingClientRect(), from = bx.getBoundingClientRect();
    const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
    await A(bx, [{ transform: 'translate(0,0) scale(1) rotate(0)', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) scale(.16) rotate(14deg)`, opacity: 0.9 }], { duration: 380, easing: 'cubic-bezier(.5,0,.75,.35)' });
    await A($('#boxfx'), [{ opacity: 1 }, { opacity: 0 }], { duration: 100 });
  } catch { /* animation interrompue : on enchaîne quand même */ }
  arrive();
}

// ---------- jardin ----------
function renderGarden() {
  parkGarden(); expanding = false; arranging = false; expTool = 'land';
  $('#screen').classList.add('full'); $('#app').classList.add('immersive');
  // rien n'a changé depuis la dernière visite : on remet la maison à l'écran telle quelle
  if (parked) {
    if (!arriving && parked.key === salonKey()) {
      $('#screen').replaceChildren(parked.el); garden = parked.garden; parked = null;
      startSalon(); garden.resume(); finishSalon(); return;
    }
    parked.garden.dispose(); parked = null;
  }
  $('#screen').innerHTML = `
    <section class="garden-screen">
      <div class="stage3d" id="g3d"></div>
      <div class="sidetabs" id="gside"></div>
      <div class="panel" id="gpanel"></div>
    </section>`;
  const host = $('#g3d');
  host.innerHTML = '<div class="loading" role="status" aria-label="Chargement"><i></i></div>';
  // on laisse d'abord l'écran s'afficher, sinon le toucher semble ignoré
  requestAnimationFrame(() => setTimeout(() => { if (host.isConnected) buildGarden(); }, 0));
}
/** La maison mise de côté quand on change d'onglet, avec ce qu'elle montrait à ce moment-là. */
let parked: { garden: Garden3D; el: HTMLElement; key: string } | null = null;
/** Tout ce qui oblige à reconstruire la maison s'il a changé entre deux visites. */
const salonKey = () => JSON.stringify([meta.home ?? '', houseOf(meta), meta.furniture ?? defaultLayout(), outCats()]);
function parkGarden() {
  if (!garden) return;   // rien à l'écran : la maison déjà de côté (s'il y en a une) ne bouge pas
  const el = document.querySelector<HTMLElement>('.garden-screen');
  if (el) { garden.pause(); parked = { garden, el, key: salonKey() }; el.remove(); } else garden.dispose();
  garden = null;
}
/** Peu après l'ouverture de l'appli, on construit le salon hors écran : la première visite est alors rapide. */
function warmSalon() {
  if (garden || parked || tab === 'garden') return;
  const host = document.createElement('div');
  host.style.cssText = `position:fixed; left:-9999px; top:0; width:${innerWidth}px; height:${innerHeight}px; visibility:hidden;`;
  document.body.append(host);
  const none = () => {};
  try {
    void new Garden3D({ container: host, home: meta.home, cats: outCats(), house: houseOf(meta), furniture: meta.furniture ?? defaultLayout(), onCat: none, onSelect: none, onFurniture: none,
      onEvent: none, onCoins: none, onGift: none, onRoom: none, onBuild: () => false, onEat: none, onFridge: none, onRadio: none, onVault: none, onLimit: none, onRemoved: none }).warm().finally(() => host.remove());
  } catch { host.remove(); }
}
/** Ce qui se passe à chaque entrée dans le salon, maison neuve ou retrouvée. */
function startSalon() {
  setTimeout(questNudge, 4000);
  clearInterval(ecoTimer); ecoTimer = window.setInterval(tickEco, 30000); setTimeout(tickEco, 600);
  salonMusic(true);
  meta = settle(meta, outCats(), Date.now(), true); void db.setMeta(meta);   // repas pris pendant l'absence
}
function buildGarden() {
  try {
    const arr = arriving; arriving = null;
    startSalon();
    garden = new Garden3D({ container: $('#g3d'), home: meta.home, cats: outCats(), house: houseOf(meta), arriving: arr ?? undefined, onCat: openDetail, onSelect: updateGardenPanel,
      furniture: meta.furniture ?? defaultLayout(),
      onFurniture: (l: Placed[]) => { meta = { ...meta, furniture: l }; void db.setMeta(meta); void awardBadges(); queueMicrotask(syncRadios); queueMicrotask(syncVault); },
      onEvent: (t, arg) => { if (t === 'pet') sfx('purr', { gain: 0.8 }); if (t === 'move') sfx('place', { gain: 0.7 }); void quest([[t, arg]]); },
      onCoins: (id, x, y) => void collectCoins(id, x, y),
      onGift: (id, x, y) => void collectGift(id, x, y),
      onRoom: (r) => { roomMusic(garden?.radioOf(r) ?? ''); if (arranging) updateGardenPanel(); },
      onBuild: applyBuild, onEat: onEat, onFridge: openFridge, onRadio: openRadio, onVault: openVault,
      onLimit: () => toast('Les chats ont besoin de leurs 4 m²'), onRemoved: (ks: Kind[]) => { const st = { ...(meta.stock ?? {}) }; ks.forEach((k) => { st[k] = (st[k] ?? 0) + 1; }); meta = { ...meta, stock: st }; void db.setMeta(meta); toast('Un meuble gênait : rangé dans ton stock'); } });
  } catch {
    $('#g3d').innerHTML = '<div class="empty"><p>L’affichage 3D n’est pas disponible sur cet appareil.</p></div>';
  }
  $('#g3d .loading')?.remove();
  finishSalon();
}
function finishSalon() {
  if (garden && location.search.includes('dbg')) Object.assign(window, { __g: garden, __detail: openDetail, __cats: () => cats });
  syncRadios(); pushVault(); if (garden) roomMusic(garden.radioOf(garden.currentRoom()) ?? '');
  pushNeeds(); updateGardenPanel();
}

/** Fenêtre de confirmation d'un achat : nom, prix, Annuler / Acheter. Résout true si on confirme. */
function confirmBuy(label: string, price: number, art = ''): Promise<boolean> {
  return new Promise((res) => {
    const o = document.createElement('div'); o.className = 'overlay center'; o.style.zIndex = '30';
    o.innerHTML = `<div class="sheet confirm">${art ? `<span class="cart">${art}</span>` : ''}<b class="cq">${esc(label)}</b>
      <div class="cbuy"><button id="cno" aria-label="Annuler">${icon('X', 26, 3.2)}</button><button id="cyes" aria-label="Acheter pour ${price} Kittycoins"><b>${price}</b>${coinIcon}${icon('Check', 26, 3.4)}</button></div></div>`;
    const end = (v: boolean) => { o.remove(); res(v); };
    o.addEventListener('click', (e) => { if (e.target === o) end(false); });
    o.querySelector('#cno')!.addEventListener('click', () => end(false));
    o.querySelector('#cyes')!.addEventListener('click', () => end(true));
    document.body.appendChild(o);
  });
}
/** Suppression d'un chat : une fenêtre à part, « garder » en grand pour qu'un doigt qui glisse ne supprime rien. */
function confirmDelete(c: Cat): Promise<boolean> {
  return new Promise((res) => {
    const o = document.createElement('div'); o.className = 'overlay center'; o.style.zIndex = '30';
    o.innerHTML = `<div class="sheet confirm"><span class="cart">${catImg(c.hex, c.eyes, undefined, false, traitsOf(c))}</span><b class="cq">${esc(c.name)}</b>
      <div class="cbuy"><button id="dyes" aria-label="Supprimer ${esc(c.name)}">${trashIcon}</button><button id="dno" aria-label="Garder">${icon('X', 28, 3.2)}</button></div></div>`;
    const end = (v: boolean) => { o.remove(); res(v); };
    o.addEventListener('click', (e) => { if (e.target === o) end(false); });
    o.querySelector('#dno')!.addEventListener('click', () => end(false));
    o.querySelector('#dyes')!.addEventListener('click', () => end(true));
    document.body.appendChild(o);
  });
}
/** Place un meuble : d'abord depuis le stock, sinon on l'achète. */
async function buyFurniture(k: Kind) {
  if (k === 'maison' && garden?.hasKind('maison')) { garden.focusKind('maison'); toast('Une seule maison à chats'); return; }
  if (k === 'radio' && garden?.hasRadioHere()) { toast('Une seule radio par pièce'); return; }
  if (k === 'frigo' && garden?.hasKind(k)) { garden.focusKind(k); toast('Un seul frigo'); return; }
  const st = meta.stock?.[k] ?? 0, price = PRICE[k];
  if (!st && meta.coins < price) { toast('Pas assez de Kittycoins.'); return; }
  if (!st && !(await confirmBuy(CATALOG.find((c) => c.k === k)?.label ?? k, price, FURN_ICON[k] ?? ''))) return;
  if (!garden?.addFurniture(k)) { toast('Plus de place pour ce meuble.'); return; }
  meta = st ? { ...meta, stock: { ...meta.stock, [k]: st - 1 } } : { ...meta, coins: meta.coins - price };
  void db.setMeta(meta); updateHeader(); updateGardenPanel();
  sfx('place');
  if (!st) void quest([['buy']]);
}
/** Aperçus des meubles : petites versions dessinées, aux couleurs des modèles 3D. */
const fi = (d: string) => `<svg viewBox="0 0 40 40" width="34" height="34">${d}</svg>`;
const FURN_ICON: Record<string, string> = {
  maison: fi('<rect x="8" y="17" width="24" height="16" rx="1.5" fill="#e8c58f"/><path d="M5 18L20 5l15 13z" fill="#d9695a"/><circle cx="20" cy="26" r="5.5" fill="#2a1c1e"/><rect x="7" y="32" width="26" height="3" rx="1" fill="#a87b4d"/>'),
  radio: fi('<rect x="6" y="15" width="28" height="17" rx="3" fill="#e9a86a"/><rect x="6" y="13" width="28" height="3" rx="1.5" fill="#c9824a"/><circle cx="14" cy="24" r="5" fill="#4a3a3a"/><circle cx="14" cy="24" r="2" fill="#7a6a6a"/><rect x="22" y="20" width="9" height="5" rx="1" fill="#fff3d6"/><circle cx="27" cy="29" r="1.6" fill="#7a4a3a"/><path d="M13 13L9 5" stroke="#8a8a8a" stroke-width="1.4" stroke-linecap="round"/>'),
  canape: fi('<rect x="6" y="10" width="28" height="12" rx="3" fill="#d98a8a"/><rect x="4" y="18" width="7" height="12" rx="3" fill="#c97777"/><rect x="29" y="18" width="7" height="12" rx="3" fill="#c97777"/><rect x="10" y="20" width="20" height="8" rx="2" fill="#efb0b0"/><rect x="8" y="30" width="3" height="4" fill="#8a5a3c"/><rect x="29" y="30" width="3" height="4" fill="#8a5a3c"/>'),
  table: fi('<rect x="5" y="16" width="30" height="5" rx="1.5" fill="#c99a62"/><rect x="8" y="21" width="3" height="11" fill="#a87b4d"/><rect x="29" y="21" width="3" height="11" fill="#a87b4d"/><rect x="18" y="11" width="4" height="5" rx="1" fill="#e8a0b0"/>'),
  tapis: fi('<rect x="4" y="11" width="32" height="18" rx="3" fill="#9fd3c7"/><rect x="8" y="15" width="24" height="10" rx="2" fill="#c7ece2"/>'),
  arbre: fi('<rect x="18" y="8" width="4" height="26" fill="#d9c4a5"/><rect x="9" y="30" width="22" height="5" rx="2" fill="#c9b08c"/><ellipse cx="20" cy="8" rx="8" ry="3" fill="#f0b8a8"/><rect x="10" y="19" width="12" height="3" rx="1.5" fill="#c9b08c"/><circle cx="11" cy="24" r="2" fill="#e8a0b0"/>'),
  panier: fi('<ellipse cx="20" cy="26" rx="15" ry="7" fill="#c99a62"/><ellipse cx="20" cy="23" rx="12" ry="5" fill="#f4e2d0"/><path d="M5 26 Q20 36 35 26" fill="none" stroke="#a87b4d" stroke-width="2"/>'),
  plante: fi('<path d="M13 24h14l-2 11H15z" fill="#d98a5a"/><ellipse cx="20" cy="16" rx="9" ry="9" fill="#5fae6e"/><ellipse cx="14" cy="13" rx="5" ry="6" fill="#4f9a5e"/><ellipse cx="26" cy="12" rx="4" ry="6" fill="#6cc07b"/>'),
  biblio: fi('<rect x="8" y="4" width="24" height="32" rx="1.5" fill="#a87b4d"/><rect x="10" y="7" width="20" height="8" fill="#7a5638"/><rect x="10" y="18" width="20" height="8" fill="#7a5638"/><rect x="11" y="8" width="3" height="7" fill="#9a8ad6"/><rect x="15" y="8" width="3" height="7" fill="#e8a070"/><rect x="19" y="9" width="3" height="6" fill="#7fc7d9"/><rect x="11" y="19" width="3" height="7" fill="#f0c75e"/><rect x="15" y="19" width="3" height="7" fill="#8fd6a0"/><rect x="20" y="19" width="3" height="7" fill="#e07a7a"/>'),
  lampe: fi('<path d="M13 6h14l3 9H10z" fill="#ffe08a"/><rect x="19" y="15" width="2" height="17" fill="#6b5a4a"/><ellipse cx="20" cy="34" rx="7" ry="2.5" fill="#6b5a4a"/>'),
  frigo: fi('<rect x="10" y="5" width="20" height="28" rx="7" fill="#a8ddcf" stroke="#6fb3a3" stroke-width="1.5"/><path d="M10 25h20" stroke="#6fb3a3" stroke-width="1.5"/><rect x="24.5" y="13" width="2.4" height="8" rx="1.2" fill="#8d98a3"/><rect x="15" y="9" width="10" height="2" rx="1" fill="#fff"/><rect x="13" y="33" width="2.5" height="3" rx="1" fill="#8d98a3"/><rect x="24.5" y="33" width="2.5" height="3" rx="1" fill="#8d98a3"/>'),
  evier: fi('<rect x="4" y="18" width="32" height="16" rx="2" fill="#f2ece2"/><rect x="3" y="15" width="34" height="4" rx="1.5" fill="#9aa7ad"/><rect x="9" y="15.5" width="12" height="2" fill="#c9d6dc"/><path d="M15 15V9h5" fill="none" stroke="#b0bcc2" stroke-width="2" stroke-linecap="round"/><path d="M20 21v11" stroke="#d7cdbd" stroke-width="1"/>'),
  cuisiniere: fi('<rect x="8" y="12" width="24" height="23" rx="2" fill="#f4f4f2" stroke="#d6d6d2" stroke-width="1"/><rect x="7" y="10" width="26" height="4" rx="1.5" fill="#3b3b40"/><circle cx="14" cy="9" r="2.5" fill="#1f1f22"/><circle cx="26" cy="9" r="2.5" fill="#1f1f22"/><rect x="11" y="19" width="18" height="11" rx="1.5" fill="#2c2f36"/><rect x="13" y="16" width="14" height="1.5" rx=".7" fill="#9aa9b0"/>'),
  tablerepas: fi('<rect x="6" y="16" width="28" height="4" rx="1.5" fill="#c99a62"/><rect x="9" y="20" width="2.5" height="13" fill="#a87b4d"/><rect x="28.5" y="20" width="2.5" height="13" fill="#a87b4d"/><rect x="1" y="12" width="3" height="21" rx="1" fill="#b98a5a"/><rect x="1" y="24" width="7" height="2.5" fill="#e9aaaa"/><rect x="36" y="12" width="3" height="21" rx="1" fill="#b98a5a"/><rect x="32" y="24" width="7" height="2.5" fill="#e9aaaa"/><ellipse cx="15" cy="15" rx="3.5" ry="1.2" fill="#fff"/><ellipse cx="25" cy="15" rx="3.5" ry="1.2" fill="#fff"/>'),
  lit: fi('<rect x="3" y="8" width="5" height="25" rx="1.5" fill="#a87b4d"/><rect x="3" y="22" width="34" height="8" rx="2" fill="#b98a5a"/><rect x="8" y="17" width="29" height="6" rx="2" fill="#fbf6ee"/><rect x="17" y="15" width="20" height="8" rx="2.5" fill="#9fb8e8"/><rect x="9" y="13" width="8" height="5" rx="2" fill="#ffffff"/><rect x="5" y="30" width="2.5" height="4" fill="#8a5a3c"/><rect x="33" y="30" width="2.5" height="4" fill="#8a5a3c"/>'),
  armoire: fi('<rect x="9" y="3" width="22" height="31" rx="1.5" fill="#c9a57a"/><rect x="8" y="2" width="24" height="3" rx="1" fill="#b38a5c"/><path d="M20 6v26" stroke="#9c7146" stroke-width="1.2"/><rect x="17.5" y="16" width="1.5" height="5" rx=".7" fill="#f0e2c8"/><rect x="21" y="16" width="1.5" height="5" rx=".7" fill="#f0e2c8"/><rect x="10" y="34" width="3" height="3" fill="#9c7146"/><rect x="27" y="34" width="3" height="3" fill="#9c7146"/>'),
  chevet: fi('<rect x="10" y="20" width="20" height="15" rx="1.5" fill="#c99a62"/><path d="M11 27h18" stroke="#9c7146" stroke-width="1"/><rect x="18" y="23" width="4" height="1.5" rx=".7" fill="#f0e2c8"/><rect x="19.2" y="11" width="1.6" height="9" fill="#7a6a5a"/><path d="M15 5h10l2 7H13z" fill="#ffe9b8"/>'),
  commode: fi('<rect x="5" y="12" width="30" height="21" rx="1.5" fill="#e9d5b5"/><rect x="4" y="10" width="32" height="3" rx="1" fill="#c99a62"/><path d="M6 19h28M6 26h28" stroke="#c9b08c" stroke-width="1"/><circle cx="20" cy="16" r="1.2" fill="#a87b4d"/><circle cx="20" cy="22.5" r="1.2" fill="#a87b4d"/><circle cx="20" cy="29.5" r="1.2" fill="#a87b4d"/><rect x="9" y="4" width="5" height="6" rx="1.5" fill="#7fc7d9"/>'),
};
/** Meubles proposés : tout partout. */
const CATALOG_KINDS: Kind[] = ['canape', 'table', 'tapis', 'arbre', 'panier', 'plante', 'biblio', 'lampe', 'radio', 'maison', 'frigo', 'evier', 'cuisiniere', 'tablerepas', 'lit', 'armoire', 'chevet', 'commode'];
/** Construire : applique l'outil (poser ou retirer), paie, enregistre et redessine sans bouger la vue. */
function applyBuild(tool: BuildTool, k: string, del: boolean, gesture: number): boolean {
  if (!garden) return false;
  const h = houseOf(meta), nh: House = { ...h, walls: [...h.walls], doors: [...h.doors], floors: { ...h.floors }, paint: { ...h.paint } };
  let cost = 0;
  if (tool === 'wall') {
    if (del) { if (!nh.walls.includes(k)) return false; nh.walls = nh.walls.filter((e) => e !== k); nh.doors = nh.doors.filter((e) => e !== k); }
    else { if (nh.walls.includes(k)) return false; nh.walls.push(k); cost = WALL_PRICE; }
  } else if (tool === 'door') {
    if (del) { if (!nh.doors.includes(k)) return false; nh.doors = nh.doors.filter((e) => e !== k); }
    else { if (nh.doors.includes(k)) return false; if (!nh.walls.includes(k)) { nh.walls.push(k); cost += WALL_PRICE; } nh.doors.push(k); cost += DOOR_PRICE; }
  } else if (tool === 'floor') { const st = buildStyle.floor; if (nh.floors[k] === st) return false; nh.floors[k] = st; }
  else { const st = buildStyle.paint; if ((nh.paint[k] ?? 'creme') === st) return false; nh.paint[k] = st; }
  if (cost > meta.coins) { toast('Pas assez de Kittycoins'); return false; }
  if (gesture !== lastGesture) { undoStack.push({ house: h, coins: meta.coins }); redoStack = []; lastGesture = gesture; if (undoStack.length > 60) undoStack.shift(); updateGardenPanel(); }
  meta = { ...meta, coins: meta.coins - cost, house: nh };
  void db.setMeta(meta); sfx('place', { gain: 0.5 });
  garden.setHouse(nh, undefined, false, true);
  if (cost) updateHeader();
  void quest([['build', undefined]]);
  return true;
}
/** Annuler / rétablir : on reprend la maison (et les Kittycoins) d'avant le dernier geste. */
function stepHistory(from: { house: House; coins: number }[], to: { house: House; coins: number }[]) {
  const s = from.pop(); if (!s || !garden) return;
  to.push({ house: houseOf(meta), coins: meta.coins });
  meta = { ...meta, house: s.house, coins: s.coins }; void db.setMeta(meta);
  garden.setHouse(s.house, undefined, false, true); lastGesture = -1; updateHeader(); sfx('tap', { gain: 0.5 }); updateGardenPanel();
}
/** Quitter un menu d'édition : tout est déjà enregistré, on revient simplement en arrière. */
const BACK = `<button class="back" id="done" aria-label="Retour">${icon('ArrowLeft', 26, 3.2)}</button>`;
function updateGardenPanel() {
  const p = document.getElementById('gpanel');
  if (!p) return;

  const side = document.getElementById('gside');
  p.classList.toggle('lite', !arranging && !expanding);
  p.classList.toggle('bare', arranging || (expanding && expTool !== 'land'));
  if (side) side.innerHTML = '';
  if (arranging) { // Agencer : onglets d'icônes à droite pour ajouter, boutons-icônes pour pivoter / retirer
    const sel = garden?.selectedFurniture() ?? null;
    if (side) {
      side.innerHTML = CATALOG_KINDS.map((k) => CATALOG.find((c) => c.k === k)!).map((c) => {
        const st = meta.stock?.[c.k] ?? 0, have = c.k === 'frigo' && garden?.hasKind(c.k), can = !have && (st > 0 || meta.coins >= PRICE[c.k]);
        return `<button data-add="${c.k}" class="${can ? '' : 'poor'}" aria-label="${c.label}"><span class="ic">${FURN_ICON[c.k] ?? ''}</span><small class="${st ? 'stk' : ''}">${st ? '×' + st : PRICE[c.k] + coinIcon}</small></button>`;
      }).join('');
      side.querySelectorAll<HTMLButtonElement>('[data-add]').forEach((b) => b.addEventListener('click', () => buyFurniture(b.dataset.add as Kind)));
    }
    const rotI = icon('RotateCw', 26, 2.4), binI = icon('Trash2', 26, 2.4);
    p.innerHTML = `<div class="row arrow backrow">${sel ? `<button class="opt ico sq" id="rot" aria-label="Pivoter">${rotI}</button><button class="opt ico sq bin" id="rm" aria-label="Retirer">${binI}</button><button class="okone" id="keep" aria-label="Valider la place">${icon('Check', 26, 3.4)}</button>` : ''}${BACK}</div>`;
    document.getElementById('keep')?.addEventListener('click', () => { sfx('place', { gain: 0.6 }); garden?.deselectFurniture(); });
    document.getElementById('rot')?.addEventListener('click', () => garden?.rotateSelected());
    document.getElementById('rm')?.addEventListener('click', () => {
      const it = garden?.selectedFurniture(); if (!it || !garden) return;
      if (it.k === 'maison' && Object.keys(meta.stored ?? {}).length) { toast('Sors d’abord les chats de la maison'); return; }
      garden.removeSelected();
      meta = { ...meta, stock: { ...(meta.stock ?? {}), [it.k]: (meta.stock?.[it.k] ?? 0) + 1 } }; void db.setMeta(meta);
      toast('Rangé dans ton stock'); updateGardenPanel();
    });
    document.getElementById('done')!.addEventListener('click', () => { arranging = false; garden?.setLayout(false); updateGardenPanel(); });
    return;
  }

  const n = garden?.selectionCount() ?? 0, rn = garden?.removalCount() ?? 0;
  garden?.setRemoveLimit(totalArea(meta) - CAT_SPACE * outCats().length);      // chaque chat garde ses 4 m²
  const cost = totalCost(bought(meta), n);
  const refund = rn ? totalCost(bought(meta) - rn, rn) : 0;
  if (!expanding) {
    p.innerHTML = `<div class="row" style="justify-content:flex-end">
      <div class="fabs"><button class="fab mint" id="arr" aria-label="Agencer"><svg viewBox="0 0 24 24" width="28" height="28" fill="#fff"><rect x="5" y="4" width="14" height="7" rx="2.5"/><rect x="2" y="9" width="5" height="8" rx="2.2"/><rect x="17" y="9" width="5" height="8" rx="2.2"/><rect x="5.5" y="11" width="13" height="6" rx="1.8"/><rect x="5" y="18" width="2" height="2.5" rx="1"/><rect x="17" y="18" width="2" height="2.5" rx="1"/></svg></button><button class="fab main" id="grow" aria-label="Agrandir"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 15.5 3.5 20.5M3.5 15.5v5h5M15.5 8.5l5-5M15.5 3.5h5v5"/><path d="M5 11V6a1 1 0 0 1 1-1h5M19 13v5a1 1 0 0 1-1 1h-5" opacity=".55"/></svg></button></div></div>${cats.length ? '' : '<div class="pill soft">Capture un chat pour le voir se promener</div>'}`;
    document.getElementById('grow')!.addEventListener('click', () => {
      expanding = true; expTool = 'land'; undoStack = []; redoStack = [];
      garden?.setExpand(true); garden?.setMode('land'); updateGardenPanel();
    });
    document.getElementById('arr')!.addEventListener('click', () => { arranging = true; garden?.setLayout(true); updateGardenPanel(); });
    return;
  }
  const ok = rn > 0 || (n > 0 && cost <= meta.coins);
  const TOOLS: ['land' | BuildTool, string, string][] = [
    ['land', 'Terrain', icon('Maximize2', 24, 2.3)], ['wall', 'Mur', icon('BrickWall', 24, 2.2)], ['door', 'Porte', icon('DoorOpen', 24, 2.2)],
    ['floor', 'Sol', icon('LayoutGrid', 24, 2.2)], ['paint', 'Peinture', icon('PaintRoller', 24, 2.2)],
  ];
  const buildMode = expTool !== 'land';
  const undoI = icon('Undo2', 24, 2.3), redoI = icon('Redo2', 24, 2.3);
  const toolsRow = `<div class="row arrow tools">${TOOLS.map(([t, l, i]) => `<button class="opt ico tl ${expTool === t ? 'on' : ''}" data-tool="${t}" aria-label="${l}">${i}</button>`).join('')}${buildMode ? `<span class="sp"></span><button class="opt ico tl" id="undo" aria-label="Annuler" ${undoStack.length ? '' : 'disabled'}>${undoI}</button><button class="opt ico tl" id="redo" aria-label="Rétablir" ${redoStack.length ? '' : 'disabled'}>${redoI}</button>` : ''}</div>`;
  const bindTools = () => {
    p.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((b) => b.addEventListener('click', () => {
      if (garden?.selectionCount() || garden?.removalCount()) garden.clearSelection();
      expTool = b.dataset.tool as 'land' | BuildTool; garden?.setMode(expTool); updateGardenPanel();
    }));
    document.getElementById('undo')?.addEventListener('click', () => stepHistory(undoStack, redoStack));
    document.getElementById('redo')?.addEventListener('click', () => stepHistory(redoStack, undoStack));
  };
  if (buildMode) {
    p.innerHTML = `${toolsRow}<div class="row arrow backrow">${BACK}</div>`;
    bindTools();
    document.getElementById('done')!.addEventListener('click', () => { expanding = false; expTool = 'land'; garden?.setExpand(false); updateGardenPanel(); });
    if (side && (expTool === 'floor' || expTool === 'paint')) {
      const list: Record<string, { label: string; price: number }> = expTool === 'floor' ? FLOORS : PAINTS, own = ownedStyles(meta), cur = buildStyle[expTool];
      side.innerHTML = Object.entries(list).map(([id, v]) => `<button data-st="${id}" class="${cur === id ? 'on' : ''} ${own.has(id) || meta.coins >= v.price ? '' : 'poor'}" aria-label="${v.label}"><span class="sw" data-sw="${id}" ${expTool === 'paint' ? `style="background:${PAINTS[id].c[1]}"` : ''}></span><small>${own.has(id) ? '' : v.price + coinIcon}</small></button>`).join('');
      side.querySelectorAll<HTMLButtonElement>('[data-st]').forEach((b) => b.addEventListener('click', async () => {
        const id = b.dataset.st!, v = list[id];
        if (!ownedStyles(meta).has(id)) {   // à débloquer : achat, puis sélection
          if (meta.coins < v.price) { toast('Pas assez de Kittycoins.'); return; }
          if (!(await confirmBuy(v.label, v.price))) return;
          meta = { ...meta, coins: meta.coins - v.price, styles: [...(meta.styles ?? []), id] }; void db.setMeta(meta); updateHeader(); sfx('success'); toast(`${v.label} débloqué !`);
        }
        buildStyle[expTool as 'floor' | 'paint'] = id; updateGardenPanel();
      }));
    }
    return;
  }
  p.innerHTML = `${toolsRow}<div class="row growrow"><button class="opt big2" id="cancel">Annuler</button><button class="primary go ${n && !rn && cost > meta.coins ? 'poor' : ''} ${rn ? 'shrink' : ''}" id="ok" ${ok ? '' : 'disabled'}>${rn ? `Réduire · <b>+${refund}</b> ${coinIcon}` : `Agrandir${n ? ` · <b>${cost}</b> ${coinIcon}` : ''}`}</button></div>`;
  bindTools();
  document.getElementById('cancel')!.addEventListener('click', () => { expanding = false; garden?.setExpand(false); updateGardenPanel(); });
  document.getElementById('ok')!.addEventListener('click', async () => {
    if (!garden || !ok) return;
    if (rn) {   // réduire : cases retirées, remboursées au prix où elles ont été payées
      const gone = new Set(garden.removal());
      const h = houseOf(meta), out = (e: string) => e.split('|').some((c) => gone.has(c));
      meta = { ...meta, coins: meta.coins + refund, house: { ...h, land: h.land.filter((k) => !gone.has(k)), walls: h.walls.filter((e) => !out(e)), doors: h.doors.filter((e) => !out(e)) } };
      await db.setMeta(meta);
      expanding = false; garden.setHouse(houseOf(meta)); garden.setExpand(false);   // les meubles sur les cases retirées sont décalés ou rangés au stock
      sfx('place'); updateHeader(); updateGardenPanel();
      return;
    }
    const add = garden.selection();
    const h = houseOf(meta), nh: House = { ...h, land: [...h.land, ...add], floors: { ...h.floors } };
    add.forEach((k) => { nh.floors[k] = 'parquet'; });
    meta = { ...meta, coins: meta.coins - cost, house: nh };
    await db.setMeta(meta);
    expanding = false; garden.setHouse(houseOf(meta)); garden.setExpand(false);
    sfx('success');
    void quest([['grow', undefined, add.length]]);
    updateHeader(); updateGardenPanel(); void awardBadges();
  });
}

const HOUSE_ICON = icon('House', 26, 2.2);

// ---------- collection : une page, 7 cartes (une par couleur) ----------
function renderCollection(host: HTMLElement) {
  const by = new Map<string, Cat[]>();
  cats.forEach((c) => by.set(c.family, [...(by.get(c.family) ?? []), c]));
  const found = FAMILIES.filter((f) => by.has(f.id)).length, pct = Math.round((found / FAMILIES.length) * 100);
  const rot = [-2.2, 1.8, -1.2, 2.4, -1.8, 1.2, -2.6];
  const lock = '<svg class="lk" viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
  host.innerHTML = `
    <section class="collection">
      <h2 class="bigtitle">Mes chats</h2>
      <div class="album-bar"><div class="fill" style="width:${pct}%"></div><b>${pct} %</b></div>
      <div class="dex">${FAMILIES.map((f, i) => {
        const l = by.get(f.id) ?? [];
        const rep = l[l.length - 1];
        const art = rep ? laterImg(rep.hex, rep.eyes, false, traitsOf(rep)) : laterImg(f.hex, '#cccccc', true);
        return `<button class="dcard ${rep ? '' : 'locked'}" data-f="${f.id}" style="--c:${mix(f.hex, '#fff7ec', 0.72)};--r:${rot[i]}deg" ${rep ? '' : 'disabled'}>
          <span class="no">${String(i + 1).padStart(2, '0')}</span>
          ${rep ? `<span class="n">${l.length}</span>` : lock}
          <div class="art">${art}</div>
          <b>${rep ? f.label : '?'}</b>
        </button>`;
      }).join('')}</div>
    </section>`;
  host.querySelectorAll<HTMLButtonElement>('.dcard:not(.locked)').forEach((b) => b.addEventListener('click', () => openFamily(b.dataset.f!)));
}

// ---------- profil : nom du salon, stats, collection / badges, réglages ----------
const badgeCtx = (): Ctx => ({ cats, meta, furniture: (meta.furniture ?? defaultLayout()).length });

/** Débloque les nouveaux badges (+ pièces) et les annonce. */
async function awardBadges() {
  let got: ReturnType<typeof newlyEarned> = [], all: typeof got = [];
  do { got = newlyEarned(badgeCtx()); if (!got.length) break; all = all.concat(got); meta = { ...meta, coins: meta.coins + BADGE_REWARD * got.length, badges: { ...(meta.badges ?? {}), ...Object.fromEntries(got.map((b) => [b.id, Date.now()])) } }; } while (true);
  if (!all.length) return;
  await db.setMeta(meta); updateHeader();
  all.forEach((b, i) => setTimeout(() => toast(`${b.icon} Badge : ${b.name} · +${BADGE_REWARD}`), i * 1400));
  if (tab === 'profile') renderProfile();
}

function renderProfile() {
  const earned = Object.keys(meta.badges ?? {}).length;
  $('#slot').innerHTML = `<div class="pcard">
        <button class="gear" id="gear" aria-label="Réglages">${icon('Settings', 22, 2.2)}</button>
        <div class="pinfo">
          <input id="home" maxlength="24" placeholder="Nom de ton salon" aria-label="Nom de ton salon" value="${esc(meta.home ?? '')}" />
          <div class="pchips"><span><svg class="pi" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20v-8l1-7 4 3.5h4L18 5l1 7v8"/><path d="M5 20h14"/><circle cx="9.5" cy="13.5" r=".9" fill="currentColor"/><circle cx="14.5" cy="13.5" r=".9" fill="currentColor"/></svg><b>${outCats().length}</b>/${capacity(meta)}</span><span><svg class="pi" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11l8-6.5 8 6.5"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/></svg><b>${totalArea(meta)}</b> m²</span><span><svg class="pi" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="5.5"/><path d="M9 14l-2 7 5-2.5 5 2.5-2-7"/></svg><b>${earned}</b></span></div>
        </div>
      </div>`;
  $('#screen').innerHTML = `
    <section class="profile">
      <div class="seg">
        <button data-v="col" aria-label="Collection" class="${pview === 'col' ? 'on' : ''}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 17.5V6a3 3 0 0 1 3-3h10" opacity=".6"/><rect x="7.5" y="6.5" width="14" height="15" rx="3"/><g fill="currentColor" stroke="none"><circle cx="14.5" cy="15.6" r="3.9"/><path d="M10.9 14.4 l.4 -4.6 l3.2 2.6 z M18.1 14.4 l-.4 -4.6 l-3.2 2.6 z"/></g></svg>${new Set(cats.map((c) => c.family)).size}/${FAMILIES.length}</button>
        <button data-v="bad" aria-label="Badges" class="${pview === 'bad' ? 'on' : ''}"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><circle cx="12" cy="9" r="6"/><path d="M8 14l-2 7 6-3 6 3-2-7z"/></svg>${earned}/${BADGES.length}</button>
        <button data-v="qst" aria-label="Quêtes" class="${pview === 'qst' ? 'on' : ''}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="3"/><path d="M9 4.5h6M9 10l1.5 1.5L14 8M9 16h6"/></svg>${doneCount(meta.quests)}/3</button>
      </div>
      <div id="pview"></div>
    </section>`;
  const host = $('#pview');
  if (pview === 'col') renderCollection(host); else if (pview === 'bad') renderBadges(host); else renderQuests(host);
  document.querySelectorAll<HTMLButtonElement>('.seg button').forEach((b) => b.addEventListener('click', () => { pview = b.dataset.v as typeof pview; renderProfile(); }));
  $<HTMLInputElement>('#home').addEventListener('change', async (e) => {
    meta = { ...meta, home: (e.target as HTMLInputElement).value.trim() }; await db.setMeta(meta); void awardBadges();
  });
  $('#gear').addEventListener('click', openSettings);
}

/** Réglages : une fenêtre à part, ouverte par la roue crantée du profil. */
function openSettings() {
  const m = $('#modal');
  m.innerHTML = `<div class="overlay"><div class="sheet settings">
    <h2 class="fh">Réglages</h2>
    <label class="row"><span>Miaulements</span><input type="checkbox" id="snd" ${meta.mute ? '' : 'checked'} /></label>
    <label class="row"><span>Musique</span><input type="checkbox" id="mus" ${meta.noMusic ? '' : 'checked'} /></label>
    <div class="row cheat"><span>Kittycoins</span><span class="cbtns"><button class="opt" data-give="50">+50</button><button class="opt" data-give="500">+500</button><button class="opt" data-give="5000">+5000</button></span></div>
    <label class="row"><span>Analyse du pelage</span><input type="checkbox" id="dbgcoat" ${meta.debugCoat ? 'checked' : ''} /></label>
    <div class="row cheat"><span>Test</span><span class="cbtns"><button class="opt" id="dbgEarn">Chats pleins</button><button class="opt" id="dbgGift">Cadeau</button><button class="opt" id="dbgHungry">Affamés</button></span></div>
    <button class="danger" id="reset">Tout effacer</button>
  </div></div>`;
  const close = () => { m.innerHTML = ''; renderProfile(); };
  m.querySelector('.overlay')!.addEventListener('click', (e) => { if (e.target === e.currentTarget) close(); });
  $<HTMLInputElement>('#mus').addEventListener('change', async (e) => {
    meta = { ...meta, noMusic: !(e.target as HTMLInputElement).checked }; syncRadios(); await db.setMeta(meta);
  });
  $<HTMLInputElement>('#dbgcoat').addEventListener('change', async (e) => { meta = { ...meta, debugCoat: (e.target as HTMLInputElement).checked }; await db.setMeta(meta); });
  $<HTMLInputElement>('#snd').addEventListener('change', async (e) => {
    meta = { ...meta, mute: !(e.target as HTMLInputElement).checked }; setMuted(!!meta.mute); await db.setMeta(meta);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-give]').forEach((b) => b.addEventListener('click', async () => {
    meta = { ...meta, coins: meta.coins + Number(b.dataset.give) }; await db.setMeta(meta); updateHeader(); void awardBadges();
  }));
  // tests : remplir tout de suite les pièces des chats (8 h d'avance) ; faire tomber un cadeau au prochain passage au salon
  $('#dbgEarn').addEventListener('click', async () => {
    const t = Date.now() - EARN_CAP * EARN_MAX;
    meta = { ...meta, earnT: Object.fromEntries(cats.map((c) => [c.id, t])) }; await db.setMeta(meta); toast('Kittycoins prêts dans le salon');
  });
  $('#dbgHungry').addEventListener('click', async () => {
    const t = Date.now() - 2.9 * 3600e3;
    meta = { ...meta, fed: Object.fromEntries(cats.map((c) => [c.id, { f: t, w: t }])), needT: Date.now() }; await db.setMeta(meta); toast('Les chats ont faim');
  });
  $('#dbgGift').addEventListener('click', async () => {
    meta = { ...meta, giftAt: 0 }; await db.setMeta(meta); toast('Un cadeau t’attend dans le salon');
  });
  let armed = false;
  $('#reset').addEventListener('click', async (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    if (!armed) { armed = true; b.textContent = 'Sûr ? Tous les chats et badges seront perdus'; b.classList.add('armed'); return; }
    for (const c of cats) await db.delCat(c.id);
    cats = []; urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear();
    meta = { coins: 100, cells: [], nextNum: 1, families: [] }; syncQuests(); await db.setMeta(meta);
    updateHeader(); close();
  });
}

let bgroup = 'Tous';
const TIER_NAME = ['Bronze', 'Argent', 'Or', 'Holo'];
/** Médaille : jeton arrondi aux couleurs du rang ; verrouillée, un anneau montre la progression. */
const medal = (b: (typeof BADGES)[number], ok: boolean, pct: number, big = false) =>
  `<span class="tok t${b.tier} ${ok ? 'got' : ''} ${big ? 'big' : ''}" ><span class="face">${b.icon}</span>${ok ? `<i class="tick">${icon('Check', 13, 4)}</i>` : pct > 0 ? `<i class="tbar"><i style="width:${pct}%"></i></i>` : ''}</span>`;
/** Succès : en-tête avec anneau de progression, « presque là », filtres par thème, grille de médailles ; un toucher ouvre la fiche. */
function renderBadges(host: HTMLElement) {
  const x = badgeCtx(), have = meta.badges ?? {};
  const rows = BADGES.map((b) => { const [a, goal] = b.p(x), ok = !!have[b.id] || done(b, x); return { b, ok, a, goal, pct: Math.round((100 * a) / goal) }; });
  const got = rows.filter((r) => r.ok).length, pct = Math.round((100 * got) / rows.length);
  const tiers = [0, 1, 2, 3].map((t) => rows.filter((r) => r.ok && r.b.tier === t).length);
  const near = rows.filter((r) => !r.ok && r.a > 0).sort((p, q) => q.pct - p.pct).slice(0, 3);
  const list = rows.filter((r) => bgroup === 'Tous' || r.b.group === bgroup);
  host.innerHTML = `<div class="ach">
    <div class="achhero">
      <div class="achscore"><b>${got}<small> / ${rows.length}</small></b><i class="tbar"><i style="width:${pct}%"></i></i></div>
      <div class="achtiers">${tiers.map((n, t) => `<span class="tier t${t}"><i></i><b>${n}</b>${TIER_NAME[t]}</span>`).join('')}</div>
    </div>
    ${near.length ? `<h3 class="achh">Presque là</h3><div class="achnear">${near.map((r) => `<button class="nearc" data-b="${r.b.id}">${medal(r.b, false, r.pct)}<span><b>${r.b.name}</b><em>${r.a} / ${r.goal}</em><i class="nbar"><i style="width:${r.pct}%"></i></i></span></button>`).join('')}</div>` : ''}
    <div class="achchips">${['Tous', ...GROUPS].map((g) => `<button class="${g === bgroup ? 'on' : ''}" data-g="${g}">${g}<small>${(g === 'Tous' ? rows : rows.filter((r) => r.b.group === g)).filter((r) => r.ok).length}/${g === 'Tous' ? rows.length : rows.filter((r) => r.b.group === g).length}</small></button>`).join('')}</div>
    <div class="achgrid">${list.map((r) => `<button class="achc ${r.ok ? 'got' : ''}" data-b="${r.b.id}">${medal(r.b, r.ok, r.pct)}<b>${r.b.name}</b></button>`).join('')}</div>
  </div>`;
  host.querySelectorAll<HTMLButtonElement>('.achchips button').forEach((c) => c.addEventListener('click', () => { bgroup = c.dataset.g!; sfx('tap', { gain: 0.5 }); renderBadges(host); }));
  host.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((c) => c.addEventListener('click', () => openBadge(c.dataset.b!)));
}
function openBadge(id: string) {
  const x = badgeCtx(), have = meta.badges ?? {}, b = BADGES.find((q) => q.id === id)!;
  const [a, goal] = b.p(x), ok = !!have[b.id] || done(b, x), pct = Math.round((100 * a) / goal);
  const m = $('#modal');
  m.innerHTML = `<div class="overlay"><div class="sheet achsheet t${b.tier}">
    ${medal(b, ok, pct, true)}
    <span class="tierpill t${b.tier}">${TIER_NAME[b.tier]} · ${b.group}</span>
    <h2>${b.name}</h2><p>${b.desc}</p>
    ${ok ? `<div class="achok">${have[b.id] ? `Obtenu le ${new Date(have[b.id]).toLocaleDateString('fr-FR')}` : 'Obtenu'}</div>`
      : `<div class="achprog"><i class="nbar"><i style="width:${pct}%"></i></i><b>${a} / ${goal}</b></div>`}
    <div class="achrew">${coinIcon}<b>+${BADGE_REWARD}</b></div>
  </div></div>`;
  m.querySelector('.overlay')!.addEventListener('click', (e) => { if (e.target === e.currentTarget) m.innerHTML = ''; });
}

function openFamily(fid: string) {
  const f = familyById(fid), list = cats.filter((c) => c.family === fid).reverse();
  const m = $('#modal');
  m.innerHTML = `<div class="overlay"><div class="sheet">
    <h2 class="fh"><i style="background:${f.hex}"></i>${f.label} <small>${list.length}</small></h2>
    <div class="grid">${list.map((c) => `
      <button class="card" data-id="${c.id}" style="--c:${mix(c.hex, '#fff7ec', 0.7)}">
        <span class="no">${pad(c.num)}</span><div class="stage">${laterImg(c.hex, c.eyes, false, traitsOf(c))}</div>
        <b>${esc(c.name)}</b>
      </button>`).join('')}</div>
  </div></div>`;
  const close = () => { m.innerHTML = ''; };
  m.querySelector('.overlay')!.addEventListener('click', (e) => { if (e.target === e.currentTarget) close(); });
  m.querySelectorAll<HTMLButtonElement>('.card').forEach((b) => b.addEventListener('click', () => openDetail(b.dataset.id!, fid)));
}

function openDetail(id: string, backTo?: string) {
  const c = cats.find((x) => x.id === id);
  if (!c) return;
  const m = $('#modal');
  m.innerHTML = `<div class="overlay"><div class="sheet detail">
    <div class="hero" style="--c:${mix(c.hex, '#fff7ec', 0.65)}"><span id="heroimg"></span><button class="snap" type="button" aria-label="Voir la photo"><img src="${photoUrl(c)}" alt="" /><i>${icon('Camera', 16, 2.4)}</i></button><button class="delx" id="del" aria-label="Supprimer ce chat">${trashIcon}</button></div>
    <div class="bigname"><input id="nm" maxlength="20" value="${esc(c.name)}" aria-label="Nom" /><button type="button" class="pen" id="pen" aria-label="Renommer">${icon('Pencil', 20)}</button></div>
    <div class="facts"><span class="fnum">n° ${pad(c.num)}</span><span><i style="background:${c.hex}"></i>${familyById(c.family).label}</span><span>${new Date(c.date).toLocaleDateString('fr-FR')}</span></div>
    <div class="needs">${(['f', 'w'] as NeedKind[]).map((k) => { const v = levelOf(meta, c, k), pc = Math.round(v * 100); return `<div class="nd ${k}${v < 0.15 ? ' low' : ''}" role="meter" aria-label="${k === 'f' ? 'Faim' : 'Soif'}" aria-valuenow="${pc}"><span class="nic">${NEED_ICON[k]}</span><span class="nv">${pc}<small>%</small></span><i><b style="width:${pc}%"></b></i></div>`; }).join('')}</div>
    <div class="where"><div class="wl">Trouvé où ?</div><div class="wopts">${PLACES.map((p) => `<button data-place="${p.id}" class="${c.place === p.id ? 'on' : ''}" aria-pressed="${c.place === p.id}" aria-label="Trouvé : ${p.label}">${p.icon}<span>${p.label}</span></button>`).join('')}</div></div>
    <div class="acts"><button class="share" id="share" aria-label="Partager">${shareIcon}</button><button class="main" id="perso" aria-label="Personnaliser">${icon('Shirt', 26)}</button></div>
  </div></div>`;
  m.querySelector<HTMLButtonElement>('.snap')!.addEventListener('click', () => viewPhoto(photoUrl(c)));
  // le chat en vrai 3D : on le fait tourner au doigt ; image fixe si la 3D n'est pas disponible
  const hero = liveCat(c.hex, c.eyes, traitsOf(c));
  if (hero) $('#heroimg').appendChild(hero.el); else $('#heroimg').innerHTML = catImg(c.hex, c.eyes, 200, false, traitsOf(c));
  const after = () => {
    m.innerHTML = '';
    if (tab === 'garden') garden?.setCats(outCats()), updateGardenPanel();
    else renderScreen();
    if (backTo && cats.some((x) => x.family === backTo)) openFamily(backTo);
  };
  $('#pen').addEventListener('click', () => { const i = $<HTMLInputElement>('#nm'); i.focus(); i.select(); });
  const close = async () => {
    const v = $<HTMLInputElement>('#nm').value.trim();
    if (v && v !== c.name) { c.name = v; await db.putCat(c); void quest([['rename']]); }
    after();
  };
  m.querySelectorAll<HTMLButtonElement>('[data-place]').forEach((b) => b.addEventListener('click', async () => {
    const id = b.dataset.place as Cat['place'];
    c.place = c.place === id ? undefined : id;   // re-toucher le même lieu l'enlève
    m.querySelectorAll<HTMLButtonElement>('[data-place]').forEach((x) => { const on = x.dataset.place === c.place; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
    sfx('tap'); await db.putCat(c); void awardBadges();
  }));
  $('#share').addEventListener('click', async (e) => {
    const b = e.currentTarget as HTMLButtonElement; b.disabled = true;
    const name = $<HTMLInputElement>('#nm').value.trim() || c.name;
    try { if ((await shareCat({ name, num: c.num, hex: c.hex, eyes: c.eyes, family: familyById(c.family).label, date: c.date, photo: c.photo, traits: traitsOf(c), place: placeById(c.place)?.long })) === 'saved') toast('Image enregistrée'); }
    catch { toast('Partage impossible'); }
    b.disabled = false;
  });
  $('#perso').addEventListener('click', async () => { const v = $<HTMLInputElement>('#nm').value.trim(); if (v && v !== c.name) { c.name = v; await db.putCat(c); } openPerso(id); });
  $('#del').addEventListener('click', async (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    if (!(await confirmDelete(c))) return;
    b.disabled = true;
    if (!(await flushFx(c))) { b.disabled = false; return; }   // il a renoncé en route
    cats = cats.filter((x) => x.id !== id);
    const { [id]: _gone, ...earnT } = meta.earnT ?? {};   // plus de minuterie de pièces pour un chat parti
    const { [id]: _fed, ...fed } = meta.fed ?? {};
    const { [id]: _st, ...stored } = meta.stored ?? {};
    meta = { ...meta, flushed: (meta.flushed ?? 0) + 1, earnT, fed, stored }; await db.setMeta(meta);
    await db.delCat(id);
    void awardBadges();
    const u = urls.get(id); if (u) { URL.revokeObjectURL(u); urls.delete(id); }
    after();
  });
  m.querySelector('.overlay')!.addEventListener('click', (e) => { if (e.target === e.currentTarget) close(); });
}

// Suppression : on descend soi-même le chat dans les toilettes, puis couvercle fermé et chasse tirée.
// Renvoie false si on renonce (croix) avant de l'avoir mis dedans.
async function flushFx(cat: Cat): Promise<boolean> {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('animate' in HTMLElement.prototype)) return true;
  const o = document.createElement('div');
  o.className = 'wcfx';
  o.innerHTML = `<div class="wc-cap"><b>${esc(cat.name)}</b><span id="wccap">file aux toilettes…</span></div>
    <div class="wc" id="wc">
      <div class="wc-tank"><i class="wc-btn" id="wcbtn"></i></div>
      <div class="wc-lid" id="wclid"></div>
      <div class="wc-bowl"><div class="wc-water" id="wcwater"></div></div>
      <div class="wc-cat" id="wccat">${catImg(cat.hex, cat.eyes, 110, false, traitsOf(cat), true)}</div>
      <div class="wc-front" id="wcfront"></div>
      <div class="wc-base"></div>
      <div class="wc-say" id="wcsay"></div>
      <div class="wc-hint" id="wchint">${icon('ChevronsDown', 34, 3)}</div>
    </div><div class="wc-swirl" id="wcsw">🌀</div>
    <button class="wc-x" id="wcx" aria-label="Garder">${icon('X', 26, 3.2)}</button>`;
  document.body.appendChild(o);
  const A = (el: Element, k: Keyframe[], d: KeyframeAnimationOptions) => el.animate(k, { fill: 'forwards', ...d }).finished;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const Q = <T extends HTMLElement>(s: string) => o.querySelector<T>(s)!;
  try {
    const wc = Q('#wc'), cat3 = Q('#wccat'), lid = Q('#wclid'), say = Q('#wcsay'), cap = Q('#wccap'), sw = Q('#wcsw');
    const speak = (t: string, ms = 900) => { say.textContent = t; return A(say, [{ opacity: 0, transform: 'translateY(8px) scale(.5)' }, { opacity: 1, transform: 'translateY(0) scale(1.15)', offset: .3 }, { opacity: 1, transform: 'scale(1)', offset: .8 }, { opacity: 0, transform: 'translateY(-8px) scale(1)' }], { duration: ms }); };
    const splash = (n: number, glyph: string, from: number) => {
      for (let i = 0; i < n; i++) {
        const d = document.createElement('span'); d.className = 'wc-drop'; d.textContent = glyph; wc.appendChild(d);
        const a = (Math.PI * (0.15 + 0.7 * Math.random())), r = 50 + Math.random() * 70;
        d.animate([{ transform: 'translate(0,0) scale(.5)', opacity: 1 }, { transform: `translate(${Math.cos(a) * r * (Math.random() < .5 ? -1 : 1)}px, ${-Math.sin(a) * r - from}px) scale(1.1)`, opacity: 1, offset: .55 }, { transform: `translate(${Math.cos(a) * r * 1.2 * (Math.random() < .5 ? -1 : 1)}px, 30px) scale(.8)`, opacity: 0 }], { duration: 750 + Math.random() * 300, easing: 'ease-out', fill: 'forwards' }).finished.then(() => d.remove());
      }
    };
    await A(o, [{ opacity: 0 }, { opacity: 1 }], { duration: 350 });
    await A(wc, [{ transform: 'translateY(60px) scale(.5)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1, offset: .65 }, { transform: 'scale(.97)', offset: .85 }, { transform: 'none', opacity: 1 }], { duration: 650, easing: 'ease-out' });
    await wait(250);
    // 1. le chat est tenu au-dessus, il gigote : c'est à nous de le descendre
    cap.textContent = 'Hé… on va où ?';
    cat3.style.opacity = '1'; cat3.style.transform = `translateY(${WC_TOP}px)`;
    void speak('Miaou ?!', 1100);
    await A(lid, [{ transform: 'rotateX(0)' }, { transform: 'rotateX(-112deg)' }, { transform: 'rotateX(-98deg)' }], { duration: 420, easing: 'cubic-bezier(.3,1.6,.6,1)' });
    lid.style.zIndex = '0';
    const from = await dragDown(o, cat3, (near) => { cap.textContent = near ? 'Oh non… pas les toilettes !' : 'Hé… on va où ?'; });
    if (!from) { await A(o, [{ opacity: 1 }, { opacity: 0 }], { duration: 250 }); o.remove(); return false; }
    Q('#wcx').remove(); lid.style.zIndex = '';
    cap.textContent = 'Oh non… pas les toilettes !';
    await A(cat3, [{ transform: from }, { transform: 'translateY(46px) rotate(720deg)' }], { duration: 520, easing: 'cubic-bezier(.45,0,.85,.5)' });
    // 3. plouf
    await A(wc, [{ transform: 'translateY(0)' }, { transform: 'translateY(8px) scale(1.02,.97)' }, { transform: 'none' }], { duration: 220 });
    splash(14, '💦', 30);
    A(Q('#wcwater'), [{ transform: 'scale(1)' }, { transform: 'scale(1.35,1.6)' }, { transform: 'scale(1)' }], { duration: 450 });
    await speak('PLOUF !', 1000);
    cap.textContent = 'Ça sent bizarre ici…';
    await A(cat3, [{ transform: 'translateY(46px) rotate(720deg)' }, { transform: 'translateY(40px) rotate(716deg)' }, { transform: 'translateY(46px) rotate(724deg)' }, { transform: 'translateY(40px) rotate(716deg)' }, { transform: 'translateY(46px) rotate(720deg)' }], { duration: 900 });
    // 4. couvercle claqué
    await A(lid, [{ transform: 'rotateX(-98deg)' }, { transform: 'rotateX(0)' }, { transform: 'rotateX(-14deg)', offset: .75 }, { transform: 'rotateX(0)' }], { duration: 420, easing: 'ease-in' });
    A(wc, [{ transform: 'none' }, { transform: 'translateY(6px)' }, { transform: 'none' }], { duration: 200 });
    await speak('Bonne nuit !', 800);
    // 5. chasse
    cap.textContent = 'Tire la chasse…';
    await A(Q('#wcbtn'), [{ transform: 'translateY(0)' }, { transform: 'translateY(5px)' }, { transform: 'translateY(0)' }], { duration: 350 });
    const shake = wc.animate([{ transform: 'translateX(0) rotate(0)' }, { transform: 'translateX(-5px) rotate(-1deg)' }, { transform: 'translateX(5px) rotate(1deg)' }, { transform: 'translateX(0) rotate(0)' }], { duration: 120, iterations: 18 });
    lid.animate([{ transform: 'rotateX(0)' }, { transform: 'rotateX(-7deg)' }, { transform: 'rotateX(0)' }], { duration: 200, iterations: 9 });
    A(sw, [{ opacity: 0, transform: 'rotate(0) scale(.3)' }, { opacity: 1, transform: 'rotate(900deg) scale(1.3)', offset: .55 }, { opacity: 1, transform: 'rotate(1500deg) scale(.9)', offset: .85 }, { opacity: 0, transform: 'rotate(1800deg) scale(.1)' }], { duration: 2100 });
    for (let i = 0; i < 3; i++) { splash(6, '🫧', 60); await wait(300); }
    speak('GLOU GLOU GLOU !', 1500);
    await shake.finished;
    // 6. calme plat
    cat3.style.opacity = '0';
    cap.textContent = 'Il est parti. Paix à sa moustache.';
    await wait(900);
    await A(o, [{ opacity: 1 }, { opacity: 0 }], { duration: 450 });
  } catch { /* animation interrompue */ }
  o.remove();
  return true;
}
const WC_TOP = -170, WC_IN = -20;   // hauteur de départ du chat, et hauteur à partir de laquelle il est dans la cuvette
/**
 * Le chat suit le doigt (glisser n'importe où sur l'écran). Lâché trop haut, il remonte.
 * Renvoie sa dernière position quand il est dans la cuvette, ou null si on touche la croix.
 */
function dragDown(o: HTMLElement, cat: HTMLElement, onNear: (near: boolean) => void): Promise<string | null> {
  return new Promise((res) => {
    let y = WC_TOP, x = 0, drag: { id: number; x: number; y: number; cx: number; cy: number } | null = null, raf = 0;
    const hint = o.querySelector<HTMLElement>('#wchint')!;
    const pose = (t: number) => `translate(${x}px, ${y}px) rotate(${Math.sin(t / 60) * (drag ? 13 : 7)}deg)`;
    const tick = (t: number) => {
      if (!drag) { y += (WC_TOP - y) * 0.18; x *= 0.82; }   // lâché : il remonte
      cat.style.transform = pose(t); hint.style.opacity = drag || y > WC_TOP + 8 ? '0' : '1'; onNear(y > (WC_TOP + WC_IN) / 2);
      raf = requestAnimationFrame(tick);
    };
    const end = (v: string | null) => {
      cancelAnimationFrame(raf); hint.style.opacity = '0';
      o.removeEventListener('pointerdown', down); o.removeEventListener('pointermove', move); o.removeEventListener('pointerup', up); o.removeEventListener('pointercancel', up);
      res(v);
    };
    const down = (e: PointerEvent) => {
      if ((e.target as Element).closest('#wcx')) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: x, cy: y };
      try { o.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      sfx('tap', { gain: 0.4 });
    };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      y = Math.max(WC_TOP - 30, Math.min(30, drag.cy + e.clientY - drag.y)); x = Math.max(-60, Math.min(60, drag.cx + (e.clientX - drag.x) * 0.5));
      if (y >= WC_IN && Math.abs(x) < 45) end(pose(performance.now()));
    };
    const up = () => { drag = null; };
    o.addEventListener('pointerdown', down); o.addEventListener('pointermove', move); o.addEventListener('pointerup', up); o.addEventListener('pointercancel', up);
    o.querySelector('#wcx')!.addEventListener('click', () => end(null));
    raf = requestAnimationFrame(tick);
  });
}

// ---------- icônes des quêtes (pas d'emojis : traits arrondis, couleur du texte) ----------
const qsvg = (d: string, extra = '') => `<svg class="qsvg" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"${extra}>${d}</svg>`;
const QI = {
  cap: qsvg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  coat: qsvg('<path d="M5 20c0-5 3-7 1-14M10 20c0-5 3-7 1-14M15 20c0-5 3-7 1-14M20 20c0-5 2-6 0-12"/>'),
  pet: qsvg('<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12M11 11V5a1.5 1.5 0 0 1 3 0v6M14 11V6.5a1.5 1.5 0 0 1 3 0V13M17 10.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-4.6-2.2L5 15.5a1.6 1.6 0 0 1 2.4-2.1L8 14"/>'),
  sleep: qsvg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/><path d="M15 4h4l-4 4h4" stroke-width="1.8"/>'),
  grab: qsvg('<path d="M12 20V7M7 11l5-5 5 5"/><path d="M8 3h8"/>'),
  perch: qsvg('<path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/><path d="M3 12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3z"/><path d="M5 17v2M19 17v2"/>'),
  drop: qsvg('<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18"/><circle cx="14.5" cy="12.5" r="1" fill="currentColor"/>'),
  buy: qsvg('<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
  grow: qsvg('<rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><path d="M17 14v6M14 17h6"/>'),
  move: qsvg('<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>'),
  rename: qsvg('<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>'),
  list: qsvg('<rect x="5" y="4" width="14" height="17" rx="3"/><path d="M9 4.5h6M9 10l1.5 1.5L14 8M9 16h6"/>'),
  check: qsvg('<path d="M5 12.5l4.5 4.5L19 7.5" stroke-width="3"/>'),
  clock: qsvg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  chev: qsvg('<path d="M6 9.5l6 6 6-6" stroke-width="2.8"/>'),
  star: qsvg('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>'),
};
/** Icône d'une quête ; couleur : pastille de la couleur demandée ; corps : la silhouette du sélecteur. */
const questIcon = (q: { t: QType; arg?: string }) => {
  if (q.t === 'fam') return `<span class="qdot" style="background:${familyById(q.arg!).hex}"></span>`;
  if (q.t === 'body') return `<span class="qbody">${bodyIcon(q.arg as Body)}</span>`;
  return QI[q.t as keyof typeof QI] ?? QI.list;
};

/** Messages en file d'attente : ils s'affichent l'un après l'autre au lieu de se superposer. */
let toastAt = 0;
function toast(t: string, icon?: string) {
  const now = Date.now(), start = Math.max(now, toastAt);
  toastAt = start + 2200;
  setTimeout(() => {
    const el = document.createElement('div');
    el.className = 'toast'; if (icon) el.innerHTML = `${icon}<span>${esc(t)}</span>`; else el.textContent = t;
    document.body.appendChild(el);
    setTimeout(() => el.classList.add('out'), 1900);
    setTimeout(() => el.remove(), 2200);
  }, start - now);
}

// ---------- plein écran Android : au retour dans l'app, la barre d'état peut revenir (bande noire) ----------
// On remesure l'écran plusieurs fois après le retour, et si l'app est plus petite qu'à l'ouverture,
// on redemande le plein écran au premier toucher (le navigateur l'exige pendant un geste).
{
  const root = document.documentElement;
  let fullH = window.innerHeight, needFs = false;
  const setH = () => { root.style.setProperty('--app-h', `${window.innerHeight}px`); fullH = Math.max(fullH, window.innerHeight); };
  const fsMode = () => matchMedia('(display-mode: fullscreen)').matches;
  const onResume = () => {
    if (document.visibilityState !== 'visible') return;
    [0, 120, 400, 1000].forEach((t) => setTimeout(() => { setH(); window.dispatchEvent(new Event('resize')); }, t));
    if (fsMode()) needFs = true;
  };
  setH();
  window.addEventListener('resize', setH);
  document.addEventListener('visibilitychange', onResume);
  window.addEventListener('pageshow', onResume);
  window.addEventListener('pointerdown', () => {
    if (!needFs) return;
    needFs = false;
    if (window.innerHeight < fullH - 8 && root.requestFullscreen) root.requestFullscreen({ navigationUI: 'hide' }).catch(() => { /* refusé : tant pis */ });
  }, { capture: true });
}

// ---------- les chats rapportent des pièces, et laissent parfois un cadeau par terre ----------
const EARN_MIN = 15 * 60e3, EARN_MAX = 45 * 60e3, EARN_CAP = 8;   // 1 pièce par chat toutes les 15 à 45 min (au hasard), 8 au plus
const GIFT_MS = 90 * 60e3, GIFT_MAX = 3;               // un cadeau toutes les 1 h 30 environ, 3 par terre au plus
let giftsShownIn: Garden3D | null = null;
const GIFT_VALUE: Record<Gift['k'], number> = { pelote: 6, plume: 4, souris: 8, tresor: 15 };
/** Pièces gagnées par un chat depuis le dernier ramassage ; chaque pièce arrive après un délai tiré entre 15 et 45 min
 *  (tirage stable : dépend du chat, du dernier ramassage et du rang de la pièce). used : temps consommé par ces pièces. */
function coinState(c: Cat): { n: number; used: number } {
  const last = meta.earnT?.[c.id] ?? c.date, el = Date.now() - last;
  let t = 0, n = 0;
  while (n < EARN_CAP) {
    let h = 2166136261; for (const ch of `${c.id}|${last}|${n}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const d = EARN_MIN + ((h >>> 0) / 4294967296) * (EARN_MAX - EARN_MIN);
    if (t + d > el) break;
    t += d; n++;
  }
  return { n, used: t };
}
const pendingCoins = (c: Cat) => coinState(c).n;
const earnings = () => Object.fromEntries(outCats().map((c) => [c.id, pendingCoins(c)]));
// ---------- faim et soif : le frigo ----------
const NEED_ICON: Record<NeedKind, string> = {
  f: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12c2.5-4 5.5-6 9-6 3 0 5.5 2 7 4l2.5-2.5v9L19 14c-1.5 2-4 4-7 4-3.5 0-6.5-2-9-6z"/><path d="M8 11h.01"/><path d="M14 9.5c-1 1.6-1 3.4 0 5"/></svg>',
  w: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/></svg>',
};
/** Niveaux des chats et contenu du frigo, pour le salon 3D. */
function pushNeeds() {
  if (!garden) return;
  const b = bowlsOf(meta);
  garden.setNeeds(levelsOf(meta, outCats())); garden.setBowls({ f: b.food, w: b.water, cf: CAPS[b.lf], cw: CAPS[b.lw] });
}
/** Un chat a mangé ou bu : une portion de moins, et sa jauge repart pleine. */
function onEat(id: string, k: NeedKind) {
  const c = cats.find((x) => x.id === id), now = Date.now(); if (!c) return;
  const b = bowlsOf(meta), prev = meta.fed?.[id] ?? { f: lastFed(meta, c, 'f'), w: lastFed(meta, c, 'w') };
  meta = { ...meta, bowls: { ...(meta.bowls ?? {}), food: b.food - (k === 'f' ? 1 : 0), water: b.water - (k === 'w' ? 1 : 0), lf: b.lf, lw: b.lw }, fed: { ...(meta.fed ?? {}), [id]: { ...prev, [k]: now } } };
  void db.setMeta(meta); pushNeeds(); garden?.setEarnings(earnings());
}
// ---------- maison à chats : les chats rangés disparaissent du salon, n'ont ni faim ni soif et rapportent un peu ----------
const VAULT_MS = 2 * 3600e3;   // une pièce toutes les 2 h par chat rangé (le quart du rythme d'un chat dehors, 30 min en moyenne)
const outCats = () => cats.filter((c) => !meta.stored?.[c.id]);
const vaultOf = (id: string, now = Date.now()) => { const s = meta.stored?.[id]; return s ? Math.min(EARN_CAP, Math.floor((now - s.since) / VAULT_MS)) : 0; };
const vaultPending = () => Object.keys(meta.stored ?? {}).reduce((n, id) => n + vaultOf(id), 0);
const pushVault = () => garden?.setVault(vaultPending());
async function collectVault(x: number, y: number) {
  const now = Date.now(), st = { ...(meta.stored ?? {}) }; let n = 0;
  for (const id of Object.keys(st)) { const k = vaultOf(id, now); if (!k) continue; n += k; st[id] = { ...st[id], since: k >= EARN_CAP ? now : st[id].since + k * VAULT_MS }; }
  if (!n) return;
  meta = { ...meta, coins: meta.coins + n, stored: st };
  await db.setMeta(meta); updateHeader(); floatGain(x, y, n); sfx('coin'); void awardBadges(); pushVault();
}
/** Range des chats dans la maison (into) ou les en sort ; les pièces de la maison sont versées à la sortie. */
async function moveCats(ids: string[], into: boolean) {
  if (!ids.length) return;
  const now = Date.now();
  meta = settle(meta, outCats(), now, false);
  const stored = { ...(meta.stored ?? {}) }, fed = { ...(meta.fed ?? {}) }, earnT = { ...(meta.earnT ?? {}) };
  let coins = meta.coins, paid = 0;
  for (const id of ids) {
    const c = cats.find((x) => x.id === id); if (!c) continue;
    if (into) { if (!stored[id]) stored[id] = { at: now, since: now }; continue; }
    const s = stored[id]; if (!s) continue;
    const dur = now - s.at, k = vaultOf(id, now); coins += k; paid += k;
    const prev = fed[id] ?? { f: lastFed(meta, c, 'f'), w: lastFed(meta, c, 'w') };
    fed[id] = { f: Math.min(now, prev.f + dur), w: Math.min(now, prev.w + dur) };   // ni faim ni soif pendant le séjour
    earnT[id] = (earnT[id] ?? c.date) + dur;
    delete stored[id];
  }
  meta = { ...meta, coins, stored, fed, earnT };
  await db.setMeta(meta);
  garden?.setCats(outCats()); pushNeeds(); garden?.setEarnings(earnings()); pushVault(); updateHeader(); updateGardenPanel();
  if (paid) toast(`+${paid} Kittycoins de la maison`);
}
/** Plus de maison à chats : tous les chats rangés ressortent. */
function syncVault() {
  if (!garden || garden.hasKind('maison') || !Object.keys(meta.stored ?? {}).length) return;
  void moveCats(Object.keys(meta.stored ?? {}), false);
}
const SORTS = [['num', 'N°'], ['name', 'A–Z'], ['date', 'Date'], ['color', 'Couleur']] as const;
type VSort = (typeof SORTS)[number][0];
let vTab: 'out' | 'in' = 'out', vSort: VSort = 'num', vDesc = false, vFam: string | null = null, vQ = '';
/** Toucher la maison à chats : ranger / sortir des chats (recherche, filtre par couleur, tri, sélection multiple).
 *  La fenêtre est construite une seule fois ; ensuite, seules les parties qui changent sont mises à jour (pas de rechargement). */
const CHECK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const SORT_DIR = (desc: boolean) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" style="transform:rotate(${desc ? 180 : 0}deg)"><path d="M12 19V5M6 11l6-6 6 6"/></svg>`;
function openVault() {
  const m = $('#modal'), sel = new Set<string>();
  const list = () => {
    const inside = vTab === 'in', q = vQ.trim().toLowerCase();
    const l = cats.filter((c) => !!meta.stored?.[c.id] === inside && (!vFam || c.family === vFam) && (!q || c.name.toLowerCase().includes(q) || String(c.num).includes(q)));
    const fi = (c: Cat) => FAMILIES.findIndex((f) => f.id === c.family);
    l.sort((a, b) => (vSort === 'name' ? a.name.localeCompare(b.name, 'fr') : vSort === 'date' ? a.date - b.date : vSort === 'color' ? fi(a) - fi(b) || lum(a.hex) - lum(b.hex) : a.num - b.num));
    return vDesc ? l.reverse() : l;
  };
  m.innerHTML = `<div class="overlay"><div class="sheet vault">
    <div class="vtabs"><button data-t="out"></button><button data-t="in"></button></div>
    <div class="vtools"><input id="vq" type="search" placeholder="Nom ou n°" value="${esc(vQ)}" aria-label="Rechercher" />
      <span class="vsort">${SORTS.map(([k, t]) => `<button data-s="${k}">${t}</button>`).join('')}<button id="vdir" aria-label="Sens du tri"></button></span></div>
    <div class="vfam"><button data-f="" aria-label="Toutes les couleurs">Tous</button>${FAMILIES.map((f) => `<button data-f="${f.id}" aria-label="${f.label}"><i style="background:${f.hex}"></i></button>`).join('')}</div>
    <div class="vgrid" id="vgrid"></div>
    <div class="dbar"><button class="opt big2" id="vall"></button><button class="primary" id="vgo"></button></div>
  </div></div>`;
  let shown: Cat[] = [];
  /** Onglets, tri, filtre : juste les classes et les compteurs. */
  const head = () => {
    const nIn = Object.keys(meta.stored ?? {}).length, pend = vaultPending();
    m.querySelector('[data-t="out"]')!.innerHTML = `Dehors <b>${cats.length - nIn}</b>`;
    m.querySelector('[data-t="in"]')!.innerHTML = `Dedans <b>${nIn}</b>${pend ? `<i>+${pend}</i>` : ''}`;
    m.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === vTab));
    m.querySelectorAll<HTMLButtonElement>('[data-s]').forEach((b) => b.classList.toggle('on', b.dataset.s === vSort));
    m.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((b) => b.classList.toggle('on', (b.dataset.f || null) === vFam));
    $('#vdir').innerHTML = SORT_DIR(vDesc);
  };
  /** Liste des chats (modèles 3D) : reconstruite seulement quand la liste elle-même change, en gardant le défilement. */
  const grid = (keepScroll = false) => {
    const g = $('#vgrid'), top = keepScroll ? g.scrollTop : 0;
    shown = list();
    g.innerHTML = shown.length ? shown.map((c) => `<button class="vc ${sel.has(c.id) ? 'on' : ''}" data-c="${c.id}"><span class="vm">${catImg(c.hex, c.eyes, undefined, false, traitsOf(c))}</span><b>${esc(c.name)}</b><small>n° ${pad(c.num)}</small><em>${CHECK}</em></button>`).join('') : '<p class="vempty">Aucun chat</p>';
    g.scrollTop = top;
  };
  /** Boutons du bas : « tout / aucun » et « ranger / sortir ». */
  const bar = () => {
    const room = capacity(meta) - outCats().length, all = shown.length > 0 && shown.every((c) => sel.has(c.id));
    const va = $<HTMLButtonElement>('#vall'), go = $<HTMLButtonElement>('#vgo');
    va.disabled = !shown.length; va.textContent = all ? 'Aucun' : 'Tout';
    go.disabled = !(sel.size && (vTab === 'in' || room > 0));
    go.textContent = `${vTab === 'out' ? 'Ranger' : 'Sortir'}${sel.size ? ` · ${sel.size}` : ''}`;
  };
  const relist = (keepScroll = false) => { head(); grid(keepScroll); bar(); };
  m.querySelector('.overlay')!.addEventListener('click', (e) => { if (e.target === e.currentTarget) m.innerHTML = ''; });
  m.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((b) => b.addEventListener('click', () => { if (vTab === b.dataset.t) return; vTab = b.dataset.t as 'out' | 'in'; sel.clear(); relist(); }));
  m.querySelectorAll<HTMLButtonElement>('[data-s]').forEach((b) => b.addEventListener('click', () => { vSort = b.dataset.s as VSort; relist(); }));
  m.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((b) => b.addEventListener('click', () => { vFam = b.dataset.f || null; relist(); }));
  $('#vdir').addEventListener('click', () => { vDesc = !vDesc; relist(); });
  $<HTMLInputElement>('#vq').addEventListener('input', (e) => { vQ = (e.target as HTMLInputElement).value; grid(); bar(); });
  $('#vgrid').addEventListener('click', (e) => {   // sélectionner un chat : seule sa case change
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-c]'); if (!b) return;
    const id = b.dataset.c!; if (sel.has(id)) sel.delete(id); else sel.add(id);
    b.classList.toggle('on', sel.has(id)); sfx('tap', { gain: 0.4 }); bar();
  });
  $('#vall').addEventListener('click', () => {
    const all = shown.every((c) => sel.has(c.id));
    shown.forEach((c) => (all ? sel.delete(c.id) : sel.add(c.id)));
    m.querySelectorAll<HTMLButtonElement>('[data-c]').forEach((b) => b.classList.toggle('on', sel.has(b.dataset.c!)));
    bar();
  });
  $('#vgo').addEventListener('click', async () => {
    let ids = [...sel];
    const room = capacity(meta) - outCats().length;
    if (vTab === 'in' && ids.length > room) { ids = ids.slice(0, Math.max(0, room)); toast('Maison pleine : pas assez de place dehors'); }
    sel.clear(); await moveCats(ids, vTab === 'out');
    if (document.getElementById('vgrid')) relist(true);
  });
  relist();
}

// ---------- personnaliser un chat : robe, style, yeux, accessoires ----------
const SWATCHES = ['#2b2730', '#6d605b', '#9a9aa0', '#cfc7c0', '#f4f1ea', '#efd6a8', '#e8a860', '#d98a3a', '#b8946a', '#8b5a3c', '#5a3a24', '#a0a8b8', '#e6b4a6', '#c9a0e0'];
const EYE_COLORS = ['#7ccf6a', '#e0b030', '#5db4ff', '#c97a3a', '#8fbf5a', '#b47be0', '#2fb5a8', '#e8564f'];
/** Aperçu d'un accessoire : un petit chat 3D qui le porte, recadré (mis en cache par la miniature). */
const accThumb = (id: string) => { const u = catThumb('#e8c9a0', '#7ccf6a', { traits: { acc: [id] }, crop: true }); return u ? `<img src="${u}" alt="" />` : ''; };
type PTab = 'acc' | 'robe' | 'poil' | 'tete' | 'corps';
let pTab: PTab = 'acc';
function openPerso(id: string) {
  const c = cats.find((x) => x.id === id); if (!c) return;
  const m = $('#modal');
  let pick: number | 'yeux' | null = null;   // couleur en cours de choix (null : la grille montre la rubrique)
  const pel = (): Pelage => c.pelage ?? { colors: [c.hex, '#f4f1ea', '#2b2730'], shares: [1], kind: 'unie' };
  const shown = (p?: Pelage) => (p && p.kind !== 'unie' ? p : undefined);
  const look = () => ({ ...traitsOf(c), pelage: shown(c.pelage) });
  const live = liveCat(c.hex, c.eyes, look());
  const stage = () => live ? '' : catImg(c.hex, c.eyes, undefined, false, look(), false, true);
  const save = async () => { live?.set(c.hex, c.eyes, look()); await db.putCat(c); };   // tout changement se voit aussitôt
  const withPattern = (k: Pattern): Pelage => { const cur = pel(); return { colors: [...cur.colors, '#f4f1ea', '#2b2730'].slice(0, 3), shares: cur.shares, kind: k }; };
  /** Une case : ton chat avec l'option essayée. */
  const tile = (attr: string, label: string, traits: Traits, badge = '') =>
    `<button class="pt" ${attr} aria-label="${label}">${laterImg(c.hex, c.eyes, false, traits, TILE)}${badge}</button>`;
  const picto = (attr: string, label: string, svg: string) => `<button class="pt picto" ${attr} aria-label="${label}">${svg}<span>${label}</span></button>`;
  const TABS: [PTab, string, string][] = [['acc', 'Accessoires', accIcon], ['robe', 'Motif', icon('Palette', 28, 2)], ['poil', 'Poil', coatIcon('long', c.hex)], ['tete', 'Tête', faceIcon('ronde')], ['corps', 'Corps', bodyIcon('moyen')]];
  // La fenêtre est construite une seule fois ; ensuite on ne retouche que ce qui change (sinon elle « saute » à chaque choix).
  m.innerHTML = `<div class="overlay"><div class="sheet perso">
    <div class="pstage"><span id="pimg">${stage()}</span><button class="pok" id="pdone" aria-label="Terminé">${icon('Check', 24, 3.4)}</button></div>
    <input class="pnm" id="pnm" maxlength="20" value="${esc(c.name)}" aria-label="Nom" />
    <div class="pcols"></div>
    <div class="pcats">${TABS.map(([t, l, ic]) => `<button data-pt="${t}">${ic}<span>${l}</span></button>`).join('')}</div>
    <div class="pgrid"></div>
  </div></div>`;
  if (live) $('#pimg').appendChild(live.el);
  const sheet = m.querySelector<HTMLElement>('.sheet')!, cols = sheet.querySelector<HTMLElement>('.pcols')!, grid = sheet.querySelector<HTMLElement>('.pgrid')!;
  const nCol = () => (pel().kind === 'ecaille' ? 3 : pel().kind === 'unie' ? 1 : 2);
  /** Les boutons de couleur : leur nombre dépend du motif. */
  const drawCols = () => {
    const n = nCol(), want = n + 1;
    if (cols.children.length !== want) {
      cols.innerHTML = [...Array.from({ length: n }, (_, i) => [String(i), n === 1 ? 'Robe' : `Robe ${i + 1}`]), ['yeux', 'Yeux']].map(([k, l]) => `<button data-pick="${k}"><i></i>${l}</button>`).join('');
    }
    cols.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      const k = b.dataset.pick!;
      b.querySelector('i')!.style.background = k === 'yeux' ? c.eyes : pel().colors[+k] ?? '#cccccc';
      b.classList.toggle('on', String(pick) === k);
    });
  };
  /** La grille n'est refaite que lorsqu'on change de rubrique ou de couleur à choisir. */
  const drawGrid = () => {
    const owned = new Set(meta.accOwned ?? []);
    let body = '';
    if (pick === 'yeux') body = EYE_COLORS.map((v) => `<button class="sw" data-eye="${v}" style="background:${v}" aria-label="${v}"></button>`).join('');
    else if (pick !== null) body = SWATCHES.map((v) => `<button class="sw" data-sw="${v}" style="background:${v}" aria-label="${v}"></button>`).join('');
    else if (pTab === 'robe') body = PATTERNS.map((k) => tile(`data-pat="${k}"`, PATTERN_LABEL[k], { ...look(), pelage: shown(withPattern(k)) })).join('');
    else if (pTab === 'poil') body = COATS.map(([v, l]) => picto(`data-coat="${v}"`, l, coatIcon(v, c.hex))).join('');
    else if (pTab === 'tete') body = FACES.map(([v, l]) => picto(`data-face="${v}"`, l, faceIcon(v))).join('');
    else if (pTab === 'corps') body = BODIES.map(([v, l]) => picto(`data-body="${v}"`, l, bodyIcon(v))).join('');
    else body = ACCS.map((a) => tile(`data-acc="${a.id}"`, a.label, { ...look(), acc: [a.id] }, owned.has(a.id) ? '' : `<small>${a.price}${coinIcon}</small>`)).join('');
    grid.innerHTML = body; grid.scrollTop = 0;
  };
  /** Ce qui est sélectionné, sans toucher aux images. */
  const mark = () => {
    const p = pel(), worn = new Set(c.acc ?? []), owned = new Set(meta.accOwned ?? []);
    sheet.querySelectorAll<HTMLButtonElement>('[data-pt]').forEach((b) => b.classList.toggle('on', pick === null && b.dataset.pt === pTab));
    grid.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      const d = b.dataset;
      const on = d.sw ? p.colors[pick as number] === d.sw : d.eye ? c.eyes === d.eye : d.pat ? p.kind === d.pat : d.coat ? (c.coat ?? 'court') === d.coat
        : d.face ? (c.face ?? 'ronde') === d.face : d.body ? (c.body ?? 'moyen') === d.body : worn.has(d.acc!);
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
      if (d.acc && owned.has(d.acc)) b.querySelector('small')?.remove();
    });
    drawCols();
  };
  const show = () => { if (typeof pick === 'number' && pick >= nCol()) pick = 0; drawGrid(); mark(); };
  const apply = async () => { mark(); sfx('tap', { gain: 0.5 }); await save(); if (!live) $('#pimg').innerHTML = stage(); };
  $('#pdone').addEventListener('click', () => { m.innerHTML = ''; openDetail(id); });
  $<HTMLInputElement>('#pnm').addEventListener('change', async (ev) => {
    const v = (ev.target as HTMLInputElement).value.trim();
    if (v && v !== c.name) { c.name = v; await db.putCat(c); void quest([['rename']]); }
  });
  sheet.addEventListener('click', async (ev) => {
    const b = (ev.target as HTMLElement).closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.pt) { pTab = d.pt as PTab; pick = null; show(); }
    else if (d.pick) { pick = d.pick === 'yeux' ? 'yeux' : Number(d.pick); show(); }
    else if (d.pat) { c.pelage = withPattern(d.pat as Pattern); await apply(); }
    else if (d.sw) {
      const cur = pel(), colors = [...cur.colors], slot = pick as number; colors[slot] = d.sw;
      c.pelage = { ...cur, colors };
      if (slot === 0) c.hex = d.sw;   // la couleur principale suit (le chat uni n'utilise que celle-là) ; la famille de collection ne change pas
      await apply();
    }
    else if (d.eye) { c.eyes = d.eye; await apply(); }
    else if (d.coat) { c.coat = d.coat as Coat; await apply(); }
    else if (d.face) { c.face = d.face as Face; await apply(); }
    else if (d.body) { c.body = d.body as Body; await apply(); }
    else if (d.acc) {
      const a = accOf(d.acc)!; let own = [...(meta.accOwned ?? [])];
      if (!own.includes(a.id)) {
        if (meta.coins < a.price) { toast('Pas assez de Kittycoins.'); return; }
        if (!(await confirmBuy(a.label, a.price, accThumb(a.id)))) return;
        own.push(a.id); meta = { ...meta, coins: meta.coins - a.price, accOwned: own }; await db.setMeta(meta); updateHeader(); sfx('success');
      }
      const cur = (c.acc ?? []).filter((x) => accOf(x)?.slot !== a.slot || x === a.id);   // un seul accessoire par emplacement
      c.acc = cur.includes(a.id) ? cur.filter((x) => x !== a.id) : [...cur, a.id];
      await apply();
    }
  });
  show();
}

/** Radios : l'état de chaque pièce qui en a une (créé à la pose), les titres possédés, l'interrupteur « Musique » des réglages. */
function syncRadios() {
  const rooms = garden?.radioIds() ?? [], all = { ...(meta.radios ?? {}) };
  let changed = false;
  rooms.forEach((r) => { if (!all[r]) { all[r] = newRadio(); changed = true; } });
  if (changed) { meta = { ...meta, radios: all }; void db.setMeta(meta); }
  const live: Partial<Record<MRoom, RadioState>> = {};
  rooms.forEach((r) => { live[r as MRoom] = all[r]; });
  configure({ radios: live, owned: ['salon', ...(meta.tracks ?? [])], master: !meta.noMusic,
    onChange: (r, s) => { meta = { ...meta, radios: { ...(meta.radios ?? {}), [r]: s } }; void db.setMeta(meta); } });
  if (garden) roomMusic(garden.radioOf(garden.currentRoom()) ?? '');
}
const R_ICON = {
  play: icon('Play', 30, 2, true), pause: icon('Pause', 30, 2, true), next: icon('SkipForward', 26, 2, true), prev: icon('SkipBack', 26, 2, true),
  shuffle: icon('Shuffle', 22, 2.2), repeat: icon('Repeat', 22, 2.2), vol: icon('Volume2', 20, 2.2), lock: icon('Lock', 18, 2.2),
};
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Toucher une radio : le lecteur de sa pièce. Construit une fois, puis mis à jour sur place (pas de rechargement). */
function openRadio(room: MRoom) {
  const m = $('#modal');
  const st = () => meta.radios?.[room] ?? newRadio();
  m.innerHTML = `<div class="overlay"><div class="sheet radio">
    <div class="rtitle"><b id="rti"></b></div>
    <div class="rbar"><span id="rt">0:00</span><input type="range" id="rseek" min="0" max="1000" value="0" aria-label="Position" /><span id="rd">0:00</span></div>
    <div class="rctl"><button class="rmode" id="rsh" aria-label="Aléatoire">${R_ICON.shuffle}</button>
      <button id="rprev" aria-label="Précédent">${R_ICON.prev}</button><button class="rplay" id="rplay"></button><button id="rnext" aria-label="Suivant">${R_ICON.next}</button>
      <button class="rmode" id="rrep" aria-label="Répéter"></button></div>
    <div class="rvol">${R_ICON.vol}<input type="range" id="rvol" min="0" max="100" aria-label="Volume" /></div>
    <div class="rlist">${TRACKS.map((x) => `<button data-tr="${x.id}"><span>${x.title}</span><small></small></button>`).join('')}</div>
  </div></div>`;
  const NOTE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M9 17V6.5l10-2.5V15" fill="none"/><path d="M9 6.5l10-2.5v3L9 9.5z"/><ellipse cx="6.6" cy="17" rx="2.6" ry="2.1" stroke="none"/><ellipse cx="16.6" cy="15" rx="2.6" ry="2.1" stroke="none"/></svg>';
  /** Remet l'affichage à l'état de la radio : titre, boutons, liste ; rien n'est reconstruit. */
  const update = () => {
    const s = st(), owned = new Set(['salon', ...(meta.tracks ?? [])]);
    $('#rti').textContent = trackOf(s.track).title;
    const pl = $('#rplay'); pl.innerHTML = s.on ? R_ICON.pause : R_ICON.play; pl.setAttribute('aria-label', s.on ? 'Pause' : 'Lecture');
    const sh = $('#rsh'); sh.classList.toggle('on', s.shuffle); sh.setAttribute('aria-pressed', String(s.shuffle));
    const rp = $('#rrep'); rp.classList.toggle('on', s.repeat !== 'off'); rp.setAttribute('aria-pressed', String(s.repeat !== 'off')); rp.innerHTML = R_ICON.repeat + (s.repeat === 'one' ? '<i>1</i>' : '');
    const vol = $<HTMLInputElement>('#rvol'); if (document.activeElement !== vol) vol.value = String(Math.round(s.vol * 100));
    m.querySelectorAll<HTMLButtonElement>('[data-tr]').forEach((b) => {
      const x = trackOf(b.dataset.tr!), has = owned.has(x.id);
      b.classList.toggle('on', x.id === s.track); b.classList.toggle('lock', !has);
      b.querySelector('small')!.innerHTML = has ? (x.id === s.track && s.on ? `<em>${NOTE}</em>` : '') : `${R_ICON.lock}${x.price} ${coinIcon}`;
    });
    tick();
  };
  m.querySelector('.overlay')!.addEventListener('click', (e) => { if (e.target === e.currentTarget) close(); });
  $('#rplay').addEventListener('click', () => { radioPatch(room, { on: !st().on }); update(); });
  $('#rnext').addEventListener('click', () => { radioStep(room, 1); update(); });
  $('#rprev').addEventListener('click', () => { const x = radioStatus(room); if (x.t > 4) radioSeek(room, 0); else radioStep(room, -1); update(); });
  $('#rsh').addEventListener('click', () => { radioPatch(room, { shuffle: !st().shuffle }); update(); });
  $('#rrep').addEventListener('click', () => { const r = st().repeat; radioPatch(room, { repeat: r === 'off' ? 'all' : r === 'all' ? 'one' : 'off' }); update(); });
  $<HTMLInputElement>('#rvol').addEventListener('input', (e) => radioPatch(room, { vol: +(e.target as HTMLInputElement).value / 100 }));
  $<HTMLInputElement>('#rseek').addEventListener('input', (e) => { const x = radioStatus(room); if (x.d) radioSeek(room, (+(e.target as HTMLInputElement).value / 1000) * x.d); });
  m.querySelectorAll<HTMLButtonElement>('[data-tr]').forEach((b) => b.addEventListener('click', async () => {
    const x = trackOf(b.dataset.tr!);
    if (!(meta.tracks ?? []).includes(x.id) && x.id !== 'salon') {   // titre à débloquer : achat, puis lecture, sans recharger la fenêtre
      if (meta.coins < x.price) { toast('Pas assez de Kittycoins.'); return; }
      if (!(await confirmBuy(x.title, x.price))) return;
      meta = { ...meta, coins: meta.coins - x.price, tracks: [...(meta.tracks ?? []), x.id] }; await db.setMeta(meta); updateHeader(); syncRadios(); sfx('success');
      b.classList.add('got'); setTimeout(() => b.classList.remove('got'), 600);
    }
    radioPatch(room, { track: x.id, on: true }); update();
  }));
  const tick = () => {
    const x = radioStatus(room), sk = document.getElementById('rseek') as HTMLInputElement | null; if (!sk) return;
    $('#rt').textContent = fmt(x.t); $('#rd').textContent = x.d ? fmt(x.d) : '–:––';
    if (document.activeElement !== sk) sk.value = String(x.d ? Math.round((x.t / x.d) * 1000) : 0);
    if ($('#rti').textContent !== trackOf(st().track).title) update();   // titre suivant joué tout seul
  };
  const off = radioSub(() => { if (document.getElementById('rseek')) tick(); else off(); });
  const close = () => { off(); m.innerHTML = ''; };
  update();
}

/** Toucher le frigo : ce qu'il reste à manger et à boire, remplir (peu de pièces) ou agrandir. Mise à jour sur place. */
function openFridge() {
  const m = $('#modal'), kinds = ['f', 'w'] as const;
  m.innerHTML = `<div class="overlay"><div class="sheet bowl fridge">${kinds.map((k) => `<div class="frow" data-k="${k}">
    <div class="bowl-ico ${k}">${NEED_ICON[k].replace(/width="22" height="22"/, 'width="28" height="28"')}</div>
    <div class="bowl-bar"><i></i><b></b></div>
    <button class="primary fill" aria-label="Remplir"></button><button class="opt up" aria-label="Agrandir"></button></div>`).join('')}
  </div></div>`;
  const state = (k: NeedKind) => { const b = bowlsOf(meta), lvl = k === 'f' ? b.lf : b.lw; return { b, lvl, stock: stockOf(b, k), cap: capOf(b, k), up: lvl < CAPS.length - 1 ? UPGRADE[lvl + 1] : 0 }; };
  const update = () => {
    meta = settle(meta, outCats(), Date.now(), false);
    for (const k of kinds) {
      const row = m.querySelector<HTMLElement>(`.frow[data-k="${k}"]`)!, c = state(k);
      row.querySelector<HTMLElement>('.bowl-bar i')!.style.width = `${(c.stock / c.cap) * 100}%`;
      row.querySelector('.bowl-bar b')!.textContent = `${c.stock}/${c.cap}`;
      const f = row.querySelector<HTMLButtonElement>('.fill')!; f.disabled = c.stock >= c.cap || meta.coins < REFILL; f.innerHTML = `+ ${REFILL} ${coinIcon}`;
      const u = row.querySelector<HTMLButtonElement>('.up')!; u.style.visibility = c.up ? '' : 'hidden'; u.disabled = meta.coins < c.up;
      u.innerHTML = `<span>⌃${CAPS[Math.min(c.lvl + 1, CAPS.length - 1)]}</span><span>${c.up} ${coinIcon}</span>`;
    }
  };
  const buy = async (k: NeedKind, upgrade: boolean) => {
    const c = state(k), lvl = upgrade ? c.lvl + 1 : c.lvl, stock = upgrade ? CAPS[lvl] : c.cap, cost = upgrade ? c.up : REFILL;
    if (meta.coins < cost) return;
    meta = { ...meta, coins: meta.coins - cost, bowls: { ...(meta.bowls ?? {}), food: k === 'f' ? stock : c.b.food, water: k === 'w' ? stock : c.b.water, lf: k === 'f' ? lvl : c.b.lf, lw: k === 'w' ? lvl : c.b.lw } };
    await db.setMeta(meta); updateHeader(); pushNeeds(); garden?.setEarnings(earnings()); sfx('place'); update();
  };
  m.querySelector('.overlay')!.addEventListener('click', (e) => { if (e.target === e.currentTarget) m.innerHTML = ''; });
  for (const k of kinds) {
    const row = m.querySelector(`.frow[data-k="${k}"]`)!;
    row.querySelector('.fill')!.addEventListener('click', () => void buy(k, false));
    row.querySelector('.up')!.addEventListener('click', () => void buy(k, true));
  }
  update();
}

/** Photo en plein écran : toucher, croix ou retour (bouton du téléphone) pour revenir à la fiche. */
function viewPhoto(src: string) {
  const v = document.createElement('div'); v.className = 'photoview';
  v.innerHTML = `<img src="${src}" alt="" /><button class="pvx" aria-label="Fermer"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  document.body.appendChild(v);
  history.pushState({ pv: 1 }, '');
  const close = () => { window.removeEventListener('popstate', onPop); v.remove(); };
  const onPop = () => close();
  window.addEventListener('popstate', onPop);
  v.addEventListener('click', () => { if (history.state?.pv) history.back(); else close(); });
}

/** Toutes les 30 s dans le salon : bulles de pièces à jour, et peut-être un nouveau cadeau. */
function tickEco() {
  if (!garden || tab !== 'garden') return;
  if (giftsShownIn !== garden) { garden.setGifts(meta.gifts ?? []); giftsShownIn = garden; }   // cadeaux déjà par terre
  meta = settle(meta, outCats(), Date.now(), false); void db.setMeta(meta); pushNeeds();
  garden.setEarnings(earnings()); pushVault();
  const gifts = meta.gifts ?? [];
  if (meta.giftAt === undefined) { meta = { ...meta, giftAt: Date.now() - GIFT_MS + 60e3 }; void db.setMeta(meta); }   // premier cadeau peu après la première visite
  if (cats.length && gifts.length < GIFT_MAX && Date.now() - (meta.giftAt ?? 0) > GIFT_MS) spawnGift();
}
function spawnGift() {
  const spot = garden?.giftSpot(); if (!spot) return;
  const common: Gift['k'][] = ['pelote', 'plume', 'souris'];
  const k: Gift['k'] = Math.random() < 0.1 ? 'tresor' : common[Math.floor(Math.random() * common.length)];   // le petit trésor est plus rare
  const g: Gift = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), k, x: spot[0], z: spot[1] };
  meta = { ...meta, gifts: [...(meta.gifts ?? []), g], giftAt: Date.now() }; void db.setMeta(meta);
  garden?.setGifts(meta.gifts!);
}
async function collectCoins(id: string, x: number, y: number) {
  if (id === '__vault') return collectVault(x, y);
  const c = cats.find((k) => k.id === id); if (!c) return;
  const { n, used } = coinState(c); if (n <= 0) return;
  const last = meta.earnT?.[id] ?? c.date, capped = n >= EARN_CAP;
  meta = { ...meta, coins: meta.coins + n, earnT: { ...(meta.earnT ?? {}), [id]: capped ? Date.now() : Math.round(last + used) } };
  await db.setMeta(meta); updateHeader(); floatGain(x, y, n); sfx('coin'); void awardBadges();
}
async function collectGift(id: string, x: number, y: number) {
  const g = meta.gifts?.find((k) => k.id === id); if (!g) return;
  const n = GIFT_VALUE[g.k];
  meta = { ...meta, coins: meta.coins + n, gifts: meta.gifts!.filter((k) => k.id !== id) };
  await db.setMeta(meta); updateHeader(); floatGain(x, y, n); sfx('gift'); void awardBadges();
}
/** « +N » qui s'envole à l'endroit touché. */
function floatGain(x: number, y: number, n: number) {
  const el = document.createElement('div');
  el.className = 'gain'; el.innerHTML = `+${n} ${coinIcon}`; el.style.left = `${x}px`; el.style.top = `${y}px`;
  document.body.appendChild(el); setTimeout(() => el.remove(), 1100);
}

// ---------- quêtes du jour ----------
/** Tire les quêtes du jour si on a changé de jour. */
function syncQuests() {
  const n = ensureToday(meta, cats.length > 0);
  if (n) { meta = { ...meta, quests: n }; void db.setMeta(meta); }
}
/** Fait avancer les quêtes ([type, argument, quantité]) ; récompenses, tampons, badges. */
async function quest(evs: [QType, string?, number?][]) {
  syncQuests();
  let any = false;
  for (const [t, arg, n] of evs) {
    const r = applyEvent(meta.quests!, t, arg, n ?? 1);
    if (!r) continue;
    any = true;
    meta = { ...meta, quests: r.state, coins: meta.coins + r.coins };
    r.done.forEach((q) => toast(`${questText(q)} · +${QUEST_REWARD}`, QI.check));
    if (r.done.length) sfx('success');
  }
  if (!any) return;
  await db.setMeta(meta); updateHeader();
  if (tab === 'capture') updateQuestStrip();
  if (tab === 'profile') renderProfile();
  void awardBadges();
}
/** Une quête façon « quêtes du jour » : icône, intitulé, grosse barre de progression, récompense au bout. */
const questRow = (q: NonNullable<Meta['quests']>['list'][number]) => {
  const ok = q.have >= q.goal, pct = Math.round((100 * q.have) / q.goal);
  return `<li class="quest ${ok ? 'ok' : ''}"><span class="qi">${questIcon(q)}</span>
    <div class="qmid"><b>${questText(q)}</b><div class="qbar"><i style="width:${pct}%"></i><span>${ok ? 'Terminé' : `${q.have} / ${q.goal}`}</span></div></div>
    <span class="qrew">${ok ? QI.check : `+${QUEST_REWARD}${coinIcon}`}</span></li>`;
};
const timeLeft = () => { const ms = untilReset(), h = Math.floor(ms / 3.6e6), m = Math.floor((ms % 3.6e6) / 6e4); return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`; };
/** En-tête du tableau des quêtes : titre, avancement, temps restant. */
const questHead = (q: NonNullable<Meta['quests']>, toggle: boolean) => `<div class="qboardhead">${QI.list}<b>Quêtes du jour</b><span class="qcount">${doneCount(q)}/${q.list.length}</span><span class="qtime">${QI.clock}${timeLeft()}</span>${toggle ? `<span class="qchev ${qOpen ? 'up' : ''}">${QI.chev}</span>` : ''}</div>`;
/** Bandeau des quêtes en haut de l'écran Capturer (repliable). */
function updateQuestStrip() {
  const el = document.getElementById('qstrip'), q = meta.quests;
  if (!el || !q) return;
  el.classList.toggle('open', qOpen);
  el.innerHTML = `<button class="qtoggle" id="qtoggle">${questHead(q, true)}</button>${qOpen ? `<ul class="qboard qdrop">${q.list.map(questRow).join('')}</ul>` : ''}`;
  $('#qtoggle').addEventListener('click', () => { qOpen = !qOpen; updateQuestStrip(); });
  el.querySelectorAll('li').forEach((li) => li.addEventListener('click', () => { pview = 'qst'; go('profile'); }));
}
/** Onglet Quêtes du profil : quêtes du jour, statistiques. */
function renderQuests(host: HTMLElement) {
  const q = meta.quests!;
  host.innerHTML = `<section class="quests">
    <div class="qstrip big">${questHead(q, false)}<ul class="qboard">${q.list.map(questRow).join('')}</ul></div>
    <div class="pchips qstats"><span>${QI.check}<b>${q.total}</b> réussies</span><span>${QI.star}<b>${q.perfect}</b> journée${q.perfect > 1 ? "s" : ""} parfaite${q.perfect > 1 ? "s" : ""}</span></div>
  </section>`;
}
/** De temps en temps, un petit rappel discret d'une quête à faire dans la maison. */
function questNudge() {
  const q = meta.quests?.list.find((x) => !isCapture(x) && x.have < x.goal);
  if (tab !== 'garden' || expanding || arranging || !q || Date.now() - lastNudge < 4 * 60e3) return;
  lastNudge = Date.now();
  const host = document.querySelector('.garden-screen'); if (!host) return;
  const el = document.createElement('button');
  el.className = 'qpop'; el.innerHTML = `${questIcon(q)} <span>${questText(q)}</span> <b>${q.have}/${q.goal}</b>`;
  const bye = () => { el.classList.add('out'); setTimeout(() => el.remove(), 300); };
  el.addEventListener('click', bye);
  host.appendChild(el); setTimeout(bye, 5000);
}

// ---------- fenêtres du bas : on les ferme en les tirant vers le bas (pas de bouton « Fermer ») ----------
/** Vrai si, entre le doigt et la fenêtre, une zone défilante n'est pas tout en haut (on la laisse défiler). */
function scrolledAbove(el: HTMLElement | null, sheet: HTMLElement) {
  for (let n = el; n; n = n.parentElement) {
    if (n.scrollTop > 0 && n.scrollHeight > n.clientHeight + 1) return true;
    if (n === sheet) break;
  }
  return false;
}
function sheetSwipe() {
  let s: { sh: HTMLElement; y0: number; y: number; t: number; v: number; on: boolean } | null = null;
  document.addEventListener('touchstart', (e) => {
    const t = e.target as HTMLElement, sh = t.closest<HTMLElement>('#modal .sheet');
    s = null;
    if (!sh || e.touches.length > 1 || t.closest('input[type=range], input[type=search], input:not([type]), .live3d') || scrolledAbove(t, sh)) return;
    s = { sh, y0: e.touches[0].clientY, y: e.touches[0].clientY, t: performance.now(), v: 0, on: false };
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!s || e.touches.length > 1) return;
    const y = e.touches[0].clientY, dy = y - s.y0, now = performance.now();
    if (!s.on) {
      if (dy < -2) { s = null; return; }                  // vers le haut : défilement normal
      if (dy > 0 && e.cancelable) e.preventDefault();     // vers le bas, déjà tout en haut : c'est nous qui tirons
      if (dy < 6) return;
      s.on = true; s.y0 = y; s.sh.style.transition = 'none';
    }
    if (e.cancelable) e.preventDefault();
    s.v = (y - s.y) / Math.max(1, now - s.t); s.y = y; s.t = now;
    const d = Math.max(0, y - s.y0);
    s.sh.style.transform = `translateY(${d}px)`;
    const o = s.sh.parentElement as HTMLElement | null; if (o) o.style.background = `rgba(60,40,44,${0.5 * Math.max(0, 1 - d / 400)})`;
  }, { passive: false });
  const end = () => {
    const c = s; s = null;
    if (!c?.on) return;
    const d = Math.max(0, c.y - c.y0), o = c.sh.parentElement as HTMLElement;
    if (d > Math.min(130, c.sh.offsetHeight * 0.3) || (c.v > 0.6 && d > 30)) {
      c.sh.style.transition = 'transform .2s ease-in'; c.sh.style.transform = 'translateY(105%)';
      o.style.transition = 'background .2s'; o.style.background = 'rgba(60,40,44,0)';
      // on ferme comme un toucher à côté de la fenêtre : chaque fenêtre garde sa façon de se fermer (enregistrer, etc.)
      setTimeout(() => { o.dispatchEvent(new MouseEvent('click', { bubbles: true })); if (o.isConnected) { c.sh.style.transform = ''; o.style.background = ''; } }, 190);
    } else {
      c.sh.style.transition = 'transform .22s cubic-bezier(.2,1.3,.4,1)'; c.sh.style.transform = ''; o.style.transition = 'background .2s'; o.style.background = '';
    }
  };
  document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
}

// ---------- démarrage ----------
(async () => {
  await db.init();
  [cats, meta] = await Promise.all([db.allCats(), db.getMeta()]);
  // l'ancienne « gamelles » devient une gamelle de croquettes et une d'eau
  const old = (meta.furniture ?? []).filter((p) => (p.k as string) === 'gamelles');
  if (old.length) meta = { ...meta, furniture: (meta.furniture ?? []).flatMap((p) => ((p.k as string) === 'gamelles' ? [{ ...p, k: 'bol' as Kind }, { ...p, k: 'eau' as Kind, id: p.id + 'w', gz: p.gz + 2 }] : [p])) };
  const sg = (meta.stock as Record<string, number> | undefined)?.gamelles;
  if (sg) { const { gamelles: _g, ...rest } = meta.stock as Record<string, number>; meta = { ...meta, stock: { ...rest, bol: (rest.bol ?? 0) + sg, eau: (rest.eau ?? 0) + sg } }; }
  // les deux gamelles sont remplacées par le frigo (les réserves et leur taille sont conservées)
  const isBowl = (k: string) => k === 'bol' || k === 'eau';
  const oldStock = (meta.stock ?? {}) as Record<string, number>, bowl = (meta.furniture ?? []).find((p) => isBowl(p.k));
  if (bowl || oldStock.bol || oldStock.eau) {
    let furniture = meta.furniture?.filter((p) => !isBowl(p.k));
    const { bol: _b, eau: _e, ...stock } = oldStock;
    if (furniture && !furniture.some((p) => p.k === 'frigo')) {
      if (stock.frigo) stock.frigo--;
      furniture = [...furniture, { id: 'frigo0', k: 'frigo', gx: bowl?.gx ?? 18, gz: bowl?.gz ?? 3, rot: 0 }];
    }
    meta = { ...meta, furniture, stock };
  }
  meta = settle(meta, outCats(), Date.now(), true); void db.setMeta(meta);
  setMuted(!!meta.mute);
  syncQuests();
  renderShell();
  sheetSwipe();
  renderScreen();
  setTimeout(warmSalon, 1200);
  if ('serviceWorker' in navigator && import.meta.env.MODE !== 'single' && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  if (!db.isPersistent()) toast('Stockage local indisponible : les chats ne seront pas gardés.');
})();
