// Lecture de la robe d'un chat sur une photo, sans IA : couleurs regroupées (k-means), fond écarté par ses couleurs de bord,
// zone du chat = morceau connexe qui contient le point visé, puis quelques règles simples pour reconnaître le motif.
import { rgbToHex, toBitmap } from './color';

export type Pattern = 'unie' | 'bicolore' | 'tigre' | 'ecaille' | 'taches';
export const PATTERNS: Pattern[] = ['unie', 'bicolore', 'tigre', 'ecaille', 'taches'];
export const PATTERN_LABEL: Record<Pattern, string> = { unie: 'Unie', bicolore: 'Bicolore', tigre: 'Tigrée', ecaille: 'Écaille', taches: 'Tachetée' };
/** Robe enregistrée avec le chat : couleurs (la plus présente d'abord), leurs parts, et le motif. */
export interface Pelage { colors: string[]; shares: number[]; kind: Pattern }
export interface CoatOpts { k: number; tol: number }
export const DEFAULT_OPTS: CoatOpts = { k: 4, tol: 16 };
export interface CoatResult {
  pelage: Pelage; w: number; h: number; mask: Uint8Array; maskShare: number; fallback: boolean;
  scores: { couleurs: number; blanc: number; rayures: number; plaques: number; dominante: number };
  /** photo réduite, avec le contour de la zone retenue et le reste assombri (pour le mode analyse) */
  overlay: HTMLCanvasElement;
}

type Lab = [number, number, number];
const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
function toLab(r: number, g: number, b: number): Lab {
  const R = lin(r), G = lin(g), B = lin(b);
  const x = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, y = 0.2126 * R + 0.7152 * G + 0.0722 * B, z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
const dE = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const ldist = (a: Lab, b: Lab) => dE(a, b);

/** k-means déterministe (centres choisis par éloignement), renvoie centres et affectations. */
function kmeans(pts: Lab[], k: number, iters = 12): { c: Lab[]; lab: Int16Array } {
  const n = pts.length, c: Lab[] = [pts[Math.floor(n / 2)]];
  while (c.length < Math.min(k, n)) {
    let best = -1, bd = -1;
    for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 600))) { const d = Math.min(...c.map((q) => dE(pts[i], q))); if (d > bd) { bd = d; best = i; } }
    c.push(pts[best]);
  }
  const lab = new Int16Array(n);
  for (let it = 0; it < iters; it++) {
    const sum = c.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      let bj = 0, bd = Infinity;
      for (let j = 0; j < c.length; j++) { const d = dE(pts[i], c[j]); if (d < bd) { bd = d; bj = j; } }
      lab[i] = bj; const s = sum[bj]; s[0] += pts[i][0]; s[1] += pts[i][1]; s[2] += pts[i][2]; s[3]++;
    }
    c.forEach((q, j) => { const s = sum[j]; if (s[3]) { q[0] = s[0] / s[3]; q[1] = s[1] / s[3]; q[2] = s[2] / s[3]; } });
  }
  return { c, lab };
}

function components(w: number, h: number, on: (i: number) => boolean): { id: Int32Array; sizes: number[] } {
  const id = new Int32Array(w * h).fill(-1), sizes: number[] = [], st: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (id[s] >= 0 || !on(s)) continue;
    const cid = sizes.length; let size = 0; st.push(s); id[s] = cid;
    while (st.length) {
      const p = st.pop()!; size++; const x = p % w, y = (p / w) | 0;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) if (q >= 0 && id[q] < 0 && on(q)) { id[q] = cid; st.push(q); }
    }
    sizes.push(size);
  }
  return { id, sizes };
}

/** Analyse d'une photo. seed : point visé (fraction de l'image), au centre par défaut. */
export async function analyzeCoat(blob: Blob, seed = { fx: 0.5, fy: 0.5 }, opts: CoatOpts = DEFAULT_OPTS): Promise<CoatResult> {
  const bmp = await toBitmap(blob), W0 = 'width' in bmp ? bmp.width : 1, H0 = 'height' in bmp ? bmp.height : 1;
  const w = 96, h = Math.max(24, Math.round((96 * H0) / W0)), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true })!; cx.drawImage(bmp, 0, 0, w, h);
  const px = cx.getImageData(0, 0, w, h).data, N = w * h, lab: Lab[] = new Array(N);
  for (let i = 0; i < N; i++) lab[i] = toLab(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);

  // 1. fond : les couleurs qui occupent le pourtour de la photo
  const m = Math.max(2, Math.round(w * 0.1)), border: Lab[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < m || x >= w - m || y < m || y >= h - m) border.push(lab[y * w + x]);
  const bk = kmeans(border, 3), cnt = [0, 0, 0]; bk.lab.forEach((l) => cnt[l]++);
  const bgC = bk.c.filter((_, j) => cnt[j] / border.length > 0.12);
  const isBg = (i: number) => bgC.some((b) => ldist(lab[i], b) < opts.tol);

  // 2. zone du chat : morceau hors-fond qui contient le point visé, refermé et sans trous
  const sx = Math.min(w - 1, Math.max(0, Math.round(seed.fx * w))), sy = Math.min(h - 1, Math.max(0, Math.round(seed.fy * h)));
  const fg = components(w, h, (i) => !isBg(i));
  let pick = -1, bd = Infinity;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (fg.id[i] < 0) continue; const d = Math.hypot(x - sx, y - sy); if (d < bd && d < w * 0.3) { bd = d; pick = fg.id[i]; } }
  let mask = new Uint8Array(N);
  if (pick >= 0) for (let i = 0; i < N; i++) if (fg.id[i] === pick) mask[i] = 1;
  const close = (src: Uint8Array, grow: boolean) => {
    const o = new Uint8Array(N);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let v = grow ? 0 : 1;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; const s = xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : src[yy * w + xx]; if (grow ? s : !s) { v = grow ? 1 : 0; } }
      o[y * w + x] = v;
    }
    return o;
  };
  mask = close(close(close(mask, true), true), false); mask = close(mask, false);
  const out = components(w, h, (i) => !mask[i]);   // trous : morceaux de « non-chat » qui ne touchent pas le bord
  const touches = new Set<number>(); for (let x = 0; x < w; x++) { touches.add(out.id[x]); touches.add(out.id[(h - 1) * w + x]); } for (let y = 0; y < h; y++) { touches.add(out.id[y * w]); touches.add(out.id[y * w + w - 1]); }
  for (let i = 0; i < N; i++) if (!mask[i] && out.id[i] >= 0 && !touches.has(out.id[i])) mask[i] = 1;
  let count = 0; for (let i = 0; i < N; i++) count += mask[i];
  let fallback = false;
  if (count < N * 0.04) {   // rien trouvé : on prend l'ellipse centrale
    fallback = true; mask = new Uint8Array(N); count = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (((x - w / 2) / (w * 0.3)) ** 2 + ((y - h / 2) / (h * 0.3)) ** 2 <= 1) { mask[y * w + x] = 1; count++; }
  }

  // 3. palette : k-means sur le chat, couleurs trop proches fusionnées, parts minuscules absorbées
  const idx: number[] = []; for (let i = 0; i < N; i++) if (mask[i]) idx.push(i);
  const pts = idx.map((i) => lab[i]), km = kmeans(pts, Math.max(1, Math.min(6, opts.k)));
  let cl = km.c.map((c, j) => ({ c, n: 0, j, to: j })); km.lab.forEach((l) => cl[l].n++);
  for (let a = 0; a < cl.length; a++) for (let b = a + 1; b < cl.length; b++) if (cl[a].to === a && cl[b].to === b && dE(cl[a].c, cl[b].c) < 14) { cl[b].to = a; }
  const root = (j: number): number => (cl[j].to === j ? j : root(cl[j].to));
  const total = pts.length, groupN = new Map<number, number>(); cl.forEach((q) => groupN.set(root(q.j), (groupN.get(root(q.j)) ?? 0) + q.n));
  let groups = [...groupN.entries()].filter(([, n]) => n / total >= 0.04).sort((a, b) => b[1] - a[1]);
  if (!groups.length) groups = [[0, total]];
  const gcol: Lab[] = groups.map(([j]) => cl[j].c);
  // affectation finale : couleur de palette la plus proche
  const labelOf = new Int8Array(N).fill(-1);
  idx.forEach((i) => { let bj = 0, bdd = Infinity; gcol.forEach((q, j) => { const d = dE(lab[i], q); if (d < bdd) { bdd = d; bj = j; } }); labelOf[i] = bj; });
  const shares = gcol.map((_, j) => idx.filter((i) => labelOf[i] === j).length / total);
  // couleur affichée : moyenne RVB des pixels de chaque groupe
  const colors = gcol.map((_, j) => { let r = 0, g = 0, b = 0, n = 0; idx.forEach((i) => { if (labelOf[i] === j) { r += px[i * 4]; g += px[i * 4 + 1]; b += px[i * 4 + 2]; n++; } }); return rgbToHex([r / (n || 1), g / (n || 1), b / (n || 1)]); });

  // 4. mesures pour les règles : blanc, rayures (changements de couleur le long des lignes), plaques (morceaux de couleur)
  let white = 0; idx.forEach((i) => { if (lab[i][0] > 78 && Math.hypot(lab[i][1], lab[i][2]) < 14) white++; });
  let trans = 0, rowPx = 0;
  for (let y = 0; y < h; y++) for (let x = 1; x < w; x++) { const a = y * w + x - 1, b = a + 1; if (mask[a] && mask[b]) { rowPx++; if (labelOf[a] !== labelOf[b]) trans++; } }
  const rayures = rowPx ? (trans / rowPx) * 100 : 0;
  let plaques = 0;
  for (let j = 1; j < gcol.length; j++) { const cc = components(w, h, (i) => labelOf[i] === j); plaques += cc.sizes.filter((s) => s > total * 0.01).length; }
  const dominante = shares[0] ?? 1, scores = { couleurs: colors.length, blanc: white / total, rayures, plaques, dominante };

  // 5. règles
  let kind: Pattern;
  if (colors.length === 1 || dominante > 0.86) kind = 'unie';
  else if (rayures > 9 && plaques >= 6 && colors.length <= 3) kind = 'tigre';
  else if (colors.length >= 3 && plaques <= 10) kind = 'ecaille';
  else if (colors.length === 2 && plaques <= 4) kind = 'bicolore';
  else kind = plaques >= 5 ? 'taches' : 'bicolore';

  // aperçu : contour de la zone, reste assombri
  const ov = document.createElement('canvas'); ov.width = w * 3; ov.height = h * 3; const o = ov.getContext('2d')!;
  o.imageSmoothingEnabled = false; o.drawImage(cv, 0, 0, ov.width, ov.height);
  o.fillStyle = 'rgba(20,10,30,.55)'; o.strokeStyle = '#ff4d6d'; o.lineWidth = 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (mask[i]) continue; o.fillRect(x * 3, y * 3, 3, 3);
  }
  o.beginPath();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!mask[i]) continue;
    if (x === 0 || !mask[i - 1]) { o.moveTo(x * 3, y * 3); o.lineTo(x * 3, y * 3 + 3); }
    if (x === w - 1 || !mask[i + 1]) { o.moveTo(x * 3 + 3, y * 3); o.lineTo(x * 3 + 3, y * 3 + 3); }
    if (y === 0 || !mask[i - w]) { o.moveTo(x * 3, y * 3); o.lineTo(x * 3 + 3, y * 3); }
    if (y === h - 1 || !mask[i + w]) { o.moveTo(x * 3, y * 3 + 3); o.lineTo(x * 3 + 3, y * 3 + 3); }
  }
  o.stroke();
  return { pelage: { colors, shares, kind }, w, h, mask, maskShare: count / N, fallback, scores, overlay: ov };
}
