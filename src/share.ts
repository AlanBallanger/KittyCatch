// Carte à partager : une image 1080×1350 (format portrait des réseaux / messageries) avec la photo, le chat 3D et sa fiche.
import { catThumb, type Traits } from './cat3d';

export interface ShareInfo { name: string; num: number; hex: string; eyes: string; family: string; date: number; photo: Blob; traits?: Traits; place?: string }

const W = 1080, H = 1350, INK = '#4a3a3d', SOFT = '#8c7a7d', FONT = "ui-rounded,'SF Pro Rounded','Nunito','Segoe UI',system-ui,sans-serif";

function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`;
}
const img = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.roundRect(x, y, w, h, r); }

/** Petit logo (viseur + tête de chat), même dessin que l'en-tête de l'app. */
const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="160" height="160"><path d="M4 12V7a3 3 0 0 1 3-3h5M28 4h5a3 3 0 0 1 3 3v5M36 28v5a3 3 0 0 1-3 3h-5M12 36H7a3 3 0 0 1-3-3v-5" stroke="#4a3a3d" stroke-width="3.2" fill="none" stroke-linecap="round"/><path d="M10 20 L9.5 7.5 L18 13 Z M30 20 L30.5 7.5 L22 13 Z" fill="#f27d55"/><path d="M11.6 17 L11.4 11 L15.6 13.8 Z M28.4 17 L28.6 11 L24.4 13.8 Z" fill="#ffc2b0"/><circle cx="20" cy="22.5" r="10.5" fill="#ff9a76"/><circle cx="16.3" cy="21.5" r="1.8" fill="#4a3a3d"/><circle cx="23.7" cy="21.5" r="1.8" fill="#4a3a3d"/><path d="M18.8 25.2 h2.4 l-1.2 1.5 z" fill="#d9536f"/></svg>';

export async function shareCard(c: ShareInfo): Promise<Blob> {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  // fond crème, teinté de la couleur du chat en haut
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, mix(c.hex, '#fff7ec', 0.55)); bg.addColorStop(0.6, '#fff7ec'); bg.addColorStop(1, '#fff1e0');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);

  // photo façon polaroïd, légèrement penchée
  const ph = await img(URL.createObjectURL(c.photo));
  g.save(); g.translate(W / 2 + 40, 360); g.rotate(0.045);
  const pw = 640, phh = 520;
  g.shadowColor = 'rgba(74,58,61,.22)'; g.shadowBlur = 40; g.shadowOffsetY = 14;
  g.fillStyle = '#fff'; rr(g, -pw / 2 - 26, -phh / 2 - 26, pw + 52, phh + 110, 18); g.fill();
  g.shadowColor = 'transparent';
  const s = Math.max(pw / ph.width, phh / ph.height), sw = pw / s, sh = phh / s;
  g.save(); rr(g, -pw / 2, -phh / 2, pw, phh, 8); g.clip();
  g.drawImage(ph, (ph.width - sw) / 2, (ph.height - sh) / 2, sw, sh, -pw / 2, -phh / 2, pw, phh); g.restore();
  g.restore(); URL.revokeObjectURL(ph.src);

  // gros chat 3D devant, en bas à gauche
  const u = catThumb(c.hex, c.eyes, { traits: c.traits, size: 720 });
  if (u) { const ci = await img(u); g.drawImage(ci, -40, 470, 620, 620); }

  // fiche à droite
  const x = 560;
  g.fillStyle = INK; g.textBaseline = 'alphabetic';
  let fs = 96; g.font = `900 ${fs}px ${FONT}`;
  while (g.measureText(c.name).width > W - x - 60 && fs > 50) { fs -= 4; g.font = `900 ${fs}px ${FONT}`; }
  g.fillText(c.name, x, 800);
  g.fillStyle = c.hex; rr(g, x, 838, 54, 54, 14); g.fill();
  g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke();
  g.fillStyle = INK; g.font = `800 46px ${FONT}`; g.fillText(`Pelage ${c.family}`, x + 74, 882);
  g.fillStyle = SOFT; g.font = `700 40px ${FONT}`;
  g.fillText(`n° ${String(c.num).padStart(3, '0')}`, x, 960);
  g.fillText(new Date(c.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }), x, 1014);
  if (c.place) g.fillText(c.place, x, 1068);

  // pied : logo + nom de l'app
  g.fillStyle = 'rgba(255,255,255,.7)'; rr(g, 60, 1170, W - 120, 120, 60); g.fill();
  const lg = await img('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(LOGO));
  g.drawImage(lg, 96, 1186, 88, 88);
  g.fillStyle = INK; g.font = `900 52px ${FONT}`; g.fillText('KittyCatch', 204, 1248);
  g.fillStyle = SOFT; g.font = `700 34px ${FONT}`; g.textAlign = 'right'; g.fillText('Chat capturé !', W - 100, 1244); g.textAlign = 'left';

  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/png'));
}

/** Ouvre le menu de partage du téléphone ; sinon télécharge l'image. */
export async function shareCat(c: ShareInfo): Promise<'shared' | 'saved' | 'cancel'> {
  const blob = await shareCard(c);
  const file = new File([blob], `${c.name.replace(/[^\p{L}\p{N} _-]/gu, '') || 'chat'} KittyCatch.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: c.name, text: `${c.name}, n° ${String(c.num).padStart(3, '0')} de ma collection KittyCatch` }); return 'shared'; }
    catch (e) { if ((e as Error).name === 'AbortError') return 'cancel'; }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'saved';
}
