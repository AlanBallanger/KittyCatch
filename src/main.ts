import './style.css';
import { catSVG, randomEyes } from './cat';
import { gardenSVG, capacity, upgradeCost, MAX_GARDEN, blockBackdrop } from './garden';
import { FAMILIES, familyById, sampleImage, mix } from './color';
import { suggestName } from './names';
import * as db from './store';
import type { Cat, Meta } from './store';

type Tab = 'capture' | 'garden' | 'collection';
const REWARD_CAT = 20, REWARD_FAMILY = 40;

let tab: Tab = 'capture';
let cats: Cat[] = [];
let meta: Meta;
let filter: string | null = null;
let stream: MediaStream | null = null;
const urls = new Map<string, string>();

const $ = <T extends HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const photoUrl = (c: Cat) => { let u = urls.get(c.id); if (!u) { u = URL.createObjectURL(c.photo); urls.set(c.id, u); } return u; };
const pad = (n: number) => String(n).padStart(3, '0');
const coinIcon = '<svg class="coin" viewBox="0 0 20 20"><circle cx="10" cy="10" r="9" fill="#ffc83d" stroke="#e09a1a" stroke-width="1.5"/><circle cx="10" cy="10" r="5.2" fill="none" stroke="#e09a1a" stroke-width="1.5"/></svg>';

const icons = {
  capture: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.6" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  garden: '<svg viewBox="0 0 24 24"><path d="M12 3l9 5-9 5-9-5z M3 8v4l9 5 9-5V8" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  collection: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13" y="4" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="4" y="13" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="13" y="13" width="7" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  gallery: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="10" r="1.8" fill="currentColor"/><path d="M4 17l5-4 4 3 3-2 4 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  dice: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="9" r="1.5" fill="currentColor"/><circle cx="15" cy="15" r="1.5" fill="currentColor"/><circle cx="15" cy="9" r="1.5" fill="currentColor"/><circle cx="9" cy="15" r="1.5" fill="currentColor"/></svg>',
};

// ---------- cadre ----------
function renderShell() {
  $('#app').innerHTML = `
    <header class="top"><h1>Kitty<span>catch</span></h1><div class="coins" id="coins"></div></header>
    <main id="screen"></main>
    <nav class="tabs">
      ${(['capture', 'garden', 'collection'] as Tab[]).map((t) => `<button data-tab="${t}">${icons[t]}<span>${{ capture: 'Capturer', garden: 'Jardin', collection: 'Collection' }[t]}</span></button>`).join('')}
    </nav>`;
  document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) => b.addEventListener('click', () => go(b.dataset.tab as Tab)));
  updateHeader();
}
function updateHeader() {
  $('#coins').innerHTML = `${coinIcon}<b>${meta.coins}</b>`;
  document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
}
function go(t: Tab) { tab = t; stopCamera(); updateHeader(); renderScreen(); }
function renderScreen() {
  if (tab === 'capture') renderCapture();
  else if (tab === 'garden') renderGarden();
  else renderCollection();
}

// ---------- capture ----------
function stopCamera() { stream?.getTracks().forEach((t) => t.stop()); stream = null; }

function renderCapture() {
  $('#screen').innerHTML = `
    <section class="capture">
      <div class="viewfinder" id="vf">
        <video id="video" autoplay playsinline muted></video>
        <div class="guide"></div>
        <p class="hint">Place le chat au centre</p>
      </div>
      <div class="controls">
        <label class="round" title="Galerie">${icons.gallery}<input id="pick" type="file" accept="image/*" hidden /></label>
        <button class="shutter" id="shutter" aria-label="Prendre la photo"></button>
        <span class="round ghosted"></span>
      </div>
    </section>`;
  $<HTMLInputElement>('#pick').addEventListener('change', (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) newCat(f);
  });
  startCamera();
}

async function startCamera() {
  const vf = $('#vf');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera api');
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    if (tab !== 'capture') { s.getTracks().forEach((t) => t.stop()); return; }
    stream = s;
    const v = $<HTMLVideoElement>('#video');
    v.srcObject = s;
    $('#shutter').addEventListener('click', () => {
      if (!v.videoWidth) return;
      const c = document.createElement('canvas');
      c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext('2d')!.drawImage(v, 0, 0);
      c.toBlob((b) => b && newCat(b), 'image/jpeg', 0.92);
    });
  } catch {
    vf.innerHTML = `<div class="nocam"><div class="nocam-cat">${catSVG('#e8b27a', '#7ccf6a', { size: 110 })}</div><p>Caméra indisponible ici.<br/>Prends une photo avec l’appareil de ton téléphone.</p></div>`;
    const sh = $('#shutter');
    sh.replaceWith(Object.assign(document.createElement('label'), { className: 'shutter', innerHTML: '<input type="file" accept="image/*" capture="environment" hidden />' }));
    $<HTMLInputElement>('.shutter input').addEventListener('change', (e) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (f) newCat(f);
    });
  }
}

// ---------- nouvelle capture ----------
async function newCat(blob: Blob) {
  stopCamera();
  const m = $('#modal');
  m.innerHTML = `<div class="overlay"><div class="sheet"><p class="loading">Analyse du pelage…</p></div></div>`;
  let s;
  try { s = await sampleImage(blob); } catch { m.innerHTML = ''; toast('Image illisible, réessaie.'); renderScreen(); return; }
  let name = suggestName(s.family, cats.map((c) => c.name));
  const eyes = randomEyes();
  const url = URL.createObjectURL(s.thumb);
  const fam = familyById(s.family);
  const fresh = !meta.families.includes(s.family);
  const num = meta.nextNum;
  m.innerHTML = `
    <div class="overlay"><div class="sheet">
      <div class="shot"><img src="${url}" alt="" /><div class="guide"></div></div>
      <div class="found">
        <span class="swatch" style="background:${s.hex}"></span>
        <div><b>Pelage ${fam.label}</b>${fresh ? '<em class="new">Nouvelle couleur !</em>' : ''}<small>n° ${pad(num)}</small></div>
        <div class="mini">${catSVG(s.hex, eyes, { size: 76 })}</div>
      </div>
      <label class="field">Nom
        <span class="inline"><input id="nm" maxlength="20" value="${esc(name)}" /><button class="icon" id="dice" aria-label="Autre nom">${icons.dice}</button></span>
      </label>
      <button class="primary" id="add">Ajouter · +${REWARD_CAT + (fresh ? REWARD_FAMILY : 0)} ${coinIcon}</button>
      <button class="ghost" id="cancel">Annuler</button>
    </div></div>`;
  const input = $<HTMLInputElement>('#nm');
  $('#dice').addEventListener('click', () => { name = suggestName(s.family, cats.map((c) => c.name), input.value); input.value = name; });
  $('#cancel').addEventListener('click', () => { URL.revokeObjectURL(url); m.innerHTML = ''; renderScreen(); });
  $('#add').addEventListener('click', async () => {
    const cat: Cat = { id: crypto.randomUUID?.() ?? String(Date.now() + Math.random()), num, name: input.value.trim() || name, hex: s.hex, family: s.family, eyes, photo: s.thumb, date: Date.now() };
    const gain = REWARD_CAT + (fresh ? REWARD_FAMILY : 0);
    meta = { ...meta, coins: meta.coins + gain, nextNum: num + 1, families: fresh ? [...meta.families, s.family] : meta.families };
    cats.push(cat);
    await db.putCat(cat); await db.setMeta(meta);
    URL.revokeObjectURL(url);
    celebrate(cat, gain, fresh);
  });
}

function celebrate(cat: Cat, gain: number, fresh: boolean) {
  const m = $('#modal');
  const placed = cats.indexOf(cat) < capacity(meta.garden);
  m.innerHTML = `<div class="overlay center" id="cel"><div class="party">
    <div class="pop">${catSVG(cat.hex, cat.eyes, { size: 190 })}</div>
    <h2>${esc(cat.name)} rejoint ta collection !</h2>
    <p class="gain">+${gain} ${coinIcon}${fresh ? ' · nouvelle couleur' : ''}</p>
    <p class="sub">${placed ? 'Il s’installe dans ton jardin.' : 'Plus de place au jardin : agrandis-le !'}</p>
    <small>Touche pour continuer</small></div></div>`;
  updateHeader();
  $('#cel').addEventListener('click', () => { m.innerHTML = ''; go('garden'); });
}

// ---------- jardin ----------
function renderGarden() {
  const n = meta.garden, cap = capacity(n);
  const { svg } = gardenSVG(cats, n);
  const waiting = Math.max(0, cats.length - cap);
  const cost = upgradeCost(n);
  const can = n < MAX_GARDEN && meta.coins >= cost;
  $('#screen').innerHTML = `
    <section class="garden-screen">
      <div class="sky">${cats.length ? svg : `<div class="empty"><div>${catSVG('#e8b27a', '#7ccf6a', { size: 120 })}</div><p>Ton jardin est vide.<br/>Capture un chat pour l’y installer !</p></div>`}</div>
      <div class="panel">
        <div class="stats"><div><b>${n}×${n}</b><small>jardin</small></div><div><b>${Math.min(cats.length, cap)}/${cap}</b><small>places</small></div>${waiting ? `<div><b>${waiting}</b><small>en attente</small></div>` : ''}</div>
        ${n >= MAX_GARDEN ? '<p class="maxed">Jardin au maximum !</p>' : `<button class="primary" id="grow" ${can ? '' : 'disabled'}>Agrandir en ${n + 1}×${n + 1} · ${cost} ${coinIcon}</button>`}
      </div>
    </section>`;
  document.querySelectorAll<SVGElement>('.garden .cat').forEach((el) => el.addEventListener('click', () => openDetail(el.dataset.id!)));
  document.getElementById('grow')?.addEventListener('click', async () => {
    meta = { ...meta, coins: meta.coins - cost, garden: n + 1 };
    await db.setMeta(meta); updateHeader(); renderGarden();
  });
}

// ---------- collection ----------
function renderCollection() {
  const counts = new Map<string, number>();
  cats.forEach((c) => counts.set(c.family, (counts.get(c.family) ?? 0) + 1));
  const list = filter ? cats.filter((c) => c.family === filter) : cats;
  $('#screen').innerHTML = `
    <section class="collection">
      <div class="total"><b>${cats.length}</b> chat${cats.length > 1 ? 's' : ''} · ${counts.size}/${FAMILIES.length} couleurs</div>
      <div class="chips">
        <button class="chip ${filter === null ? 'on' : ''}" data-f="">Tous</button>
        ${FAMILIES.map((f) => { const n = counts.get(f.id) ?? 0; return `<button class="chip ${filter === f.id ? 'on' : ''} ${n ? '' : 'unk'}" data-f="${f.id}"><i style="background:${n ? f.hex : '#d9d2c8'}"></i>${n ? f.label : '???'}<b>${n}</b></button>`; }).join('')}
      </div>
      ${list.length ? `<div class="grid">${[...list].reverse().map((c) => `
        <button class="card" data-id="${c.id}" style="--c:${mix(c.hex, '#fff7ec', 0.7)}">
          <span class="no">${pad(c.num)}</span>
          <div class="stage">${blockBackdrop(c.hex)}${catSVG(c.hex, c.eyes, { delay: -(c.num * 0.9) % 4 })}</div>
          <b>${esc(c.name)}</b><small>${familyById(c.family).label}</small>
        </button>`).join('')}</div>` : `<div class="empty"><div>${catSVG('#cfd3da', '#4fb0d8', { size: 110 })}</div><p>${cats.length ? 'Aucun chat de cette couleur.' : 'Ta collection est vide.<br/>Capture ton premier chat !'}</p></div>`}
    </section>`;
  document.querySelectorAll<HTMLButtonElement>('.chip').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.f || null; renderCollection(); }));
  document.querySelectorAll<HTMLButtonElement>('.card').forEach((b) => b.addEventListener('click', () => openDetail(b.dataset.id!)));
}

function openDetail(id: string) {
  const c = cats.find((x) => x.id === id);
  if (!c) return;
  const m = $('#modal');
  m.innerHTML = `<div class="overlay"><div class="sheet detail">
    <div class="hero" style="--c:${mix(c.hex, '#fff7ec', 0.65)}">${blockBackdrop(c.hex)}${catSVG(c.hex, c.eyes, { size: 170 })}<img class="polaroid" src="${photoUrl(c)}" alt="" /></div>
    <label class="field">Nom<input id="nm" maxlength="20" value="${esc(c.name)}" /></label>
    <div class="facts"><span><i style="background:${c.hex}"></i>${familyById(c.family).label}</span><span>n° ${pad(c.num)}</span><span>${new Date(c.date).toLocaleDateString('fr-FR')}</span></div>
    <button class="primary" id="ok">Fermer</button>
    <button class="danger" id="del">Supprimer ce chat</button>
  </div></div>`;
  const close = async () => {
    const v = $<HTMLInputElement>('#nm').value.trim();
    if (v && v !== c.name) { c.name = v; await db.putCat(c); }
    m.innerHTML = ''; renderScreen();
  };
  $('#ok').addEventListener('click', close);
  let armed = false;
  $('#del').addEventListener('click', async (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    if (!armed) { armed = true; b.textContent = `Oui, supprimer ${c.name}`; b.classList.add('armed'); return; }
    cats = cats.filter((x) => x.id !== id);
    await db.delCat(id);
    const u = urls.get(id); if (u) { URL.revokeObjectURL(u); urls.delete(id); }
    m.innerHTML = ''; renderScreen();
  });
  m.querySelector('.overlay')!.addEventListener('click', (e) => { if (e.target === e.currentTarget) close(); });
}

function toast(t: string) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = t;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

// ---------- démarrage ----------
(async () => {
  await db.init();
  [cats, meta] = await Promise.all([db.allCats(), db.getMeta()]);
  renderShell();
  renderScreen();
  if ('serviceWorker' in navigator && import.meta.env.MODE !== 'single' && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  if (!db.isPersistent()) toast('Stockage local indisponible : les chats ne seront pas gardés.');
})();
